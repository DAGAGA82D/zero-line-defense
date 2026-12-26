import assert from 'node:assert/strict'
import { test } from 'node:test'
import { advanceRun, choosePower, chooseUpgrade, createRun, evolution, sectorPressure, stages, pulseLane, upgradeChoices } from '../src/game/survival.ts'

const idle = { x: 0, y: 0 }

test('diagonal movement has the same speed as movement along one axis', () => {
  const straight = createRun()
  const diagonal = createRun()
  advanceRun(straight, 0.04, { x: 1, y: 0 })
  advanceRun(diagonal, 0.04, { x: 1, y: 1 })
  const straightDistance = straight.player.x - 400
  const diagonalDistance = Math.hypot(diagonal.player.x - 400, diagonal.player.y - 230)
  assert.ok(straightDistance > 0)
  assert.ok(Math.abs(straightDistance - diagonalDistance) < 0.0001)
})

test('automatic fire targets the nearest enemy and defeats it into an energy cell', () => {
  const run = createRun()
  run.spawnIn = 10
  run.enemies.push(
    { x: 510, y: 230, hp: 1, kind: 'scout', speed: 0 },
    { x: 480, y: 230, hp: 1, kind: 'scout', speed: 0 },
  )
  advanceRun(run, 0.04, idle)
  assert.equal(run.kills, 1)
  assert.deepEqual(run.cells, [{ x: 480, y: 230 }])
  assert.equal(run.enemies[0].x, 510)
})

test('collecting enough energy pauses until a single upgrade is chosen', () => {
  const run = createRun()
  run.xp = 2
  run.cells.push({ x: 402, y: 230 })
  advanceRun(run, 0.04, idle)
  assert.equal(run.phase, 'upgrade')
  const before = run.elapsed
  advanceRun(run, 0.04, idle)
  assert.equal(run.elapsed, before)
  chooseUpgrade(run, 'power')
  chooseUpgrade(run, 'power')
  assert.equal(run.phase, 'playing')
  assert.equal(run.level, 2)
  assert.equal(run.player.damage, 2)
})

test('zero integrity ends the run and surviving a stage automatically starts the next one', () => {
  const destroyed = createRun()
  destroyed.player.hp = 0.1
  destroyed.attackIn = 1
  destroyed.enemies.push({ ...destroyed.player, kind: 'heavy' })
  advanceRun(destroyed, 0.04, idle)
  assert.equal(destroyed.phase, 'lost')
  const survivor = createRun()
  survivor.bossSpawned = survivor.bossDown = true
  survivor.elapsed = 45 - 0.03
  advanceRun(survivor, 0.04, idle)
  assert.equal(survivor.phase, 'playing')
  assert.equal(survivor.loadingRemaining, 1)
  const clearedPlayer = { ...survivor.player }
  advanceRun(survivor, .99, { x: 1, y: 0 })
  assert.equal(survivor.sector, 1)
  assert.deepEqual(survivor.player, clearedPlayer)
  advanceRun(survivor, .01, idle)
  assert.equal(survivor.sector, 2)
  assert.equal(survivor.entryRemaining, 3)
  const startingPoint = { ...survivor.player }
  advanceRun(survivor, 2.5, { x: 1, y: 0 })
  assert.equal(survivor.entryRemaining, .5)
  assert.deepEqual(survivor.player, startingPoint)
  assert.equal(survivor.elapsed, 0)
  assert.equal(survivor.enemies.length, 0)
  advanceRun(survivor, .55, { x: 1, y: 0 })
  assert.equal(survivor.entryRemaining, 0)
  assert.ok(survivor.player.x > startingPoint.x)
})


test('switching unit changes starting health, speed and weapon characteristics', () => {
  const agile = createRun('service', 'spark')
  const armored = createRun('service', 'forge')
  assert.ok(agile.player.speed > armored.player.speed)
  assert.ok(armored.player.hp > agile.player.hp)
  assert.ok(armored.player.damage > agile.player.damage)
})

test('cooling station discharges a marked lane that damages only players inside it', () => {
  const inside = createRun('cooling', 'relay')
  const outside = createRun('cooling', 'relay')
  inside.elapsed = outside.elapsed = 9
  inside.player.x = 242
  outside.player.x = 300
  advanceRun(inside, 0.04, idle)
  advanceRun(outside, 0.04, idle)
  assert.ok(inside.player.hp < 100)
  assert.equal(outside.player.hp, 100)
})

test('lane warnings follow combat time and match damage on both sides of the world origin', () => {
  for (const x of [242, -558, 1042]) {
    const run = createRun('cooling')
    run.spawnIn = run.eliteIn = 100
    run.player.x = x
    run.elapsed = 5.98
    assert.equal(pulseLane(run), null)
    advanceRun(run, .04, idle)
    const warning = pulseLane(run)
    assert.equal(warning.active, false)
    assert.equal(warning.inside, true)
    assert.equal(warning.x + warning.width / 2, x)
    assert.ok(run.cues.has('charge'))
    assert.equal(run.player.hp, 100)
    run.phase = 'upgrade'
    advanceRun(run, 3, idle)
    assert.deepEqual(pulseLane(run), warning)
    run.phase = 'playing'
    run.elapsed = 7.98
    advanceRun(run, .04, idle)
    assert.equal(pulseLane(run).active, true)
    assert.ok(run.cues.has('discharge'))
    assert.ok(run.player.hp < 100)
    const hp = run.player.hp
    run.player.x = x + 26
    advanceRun(run, .04, idle)
    assert.equal(pulseLane(run).inside, false)
    assert.equal(run.player.hp, hp)
    run.elapsed = 10
    assert.equal(pulseLane(run), null)
  }
})

test('lane stays in view across world boundaries and sounds once per phase', () => {
  const run = createRun('cooling')
  run.spawnIn = run.eliteIn = 100
  run.player.x = -1
  run.elapsed = 5.99
  advanceRun(run, .01, idle)
  assert.ok(run.cues.has('charge'))
  const lane = pulseLane(run)
  assert.equal(lane.x, 216)
  run.cues.clear()
  run.player.x = 1
  advanceRun(run, .02, idle)
  assert.equal(pulseLane(run).x, lane.x)
  assert.equal(pulseLane(run).screenX, lane.screenX - 2)
  assert.ok(!run.cues.has('charge'))
  run.elapsed = 7.99
  advanceRun(run, .01, idle)
  assert.ok(run.cues.has('discharge'))
  run.cues.clear()
  advanceRun(run, .02, idle)
  assert.ok(!run.cues.has('discharge'))
})

test('reactor timer alone cannot clear the stage while its commander is still active', () => {
  const run = createRun('reactor', 'relay')
  run.elapsed = 74.99
  advanceRun(run, 0.04, idle)
  assert.equal(run.phase, 'playing')
  const boss = run.enemies.find(enemy => enemy.kind === 'boss')
  assert.ok(boss)
  boss.x = run.player.x + 80
  boss.y = run.player.y
  boss.hp = 1
  run.enemies = [boss]
  run.attackIn = 0
  advanceRun(run, 0.04, idle)
  assert.equal(run.cleared, 3)
  advanceRun(run, 1, idle)
  assert.equal(run.sector, 4)
  assert.equal(run.phase, 'playing')
})

test('intersecting enemies produces timed damage feedback and it clears after getting away', () => {
  const run = createRun()
  run.spawnIn = run.attackIn = 10
  run.enemies.push({ x: 400, y: 230, hp: 4, speed: 0, kind: 'heavy' })
  advanceRun(run, 0.04, idle)
  assert.ok(run.player.hp < 100)
  assert.ok(run.hit.amount > 0 && run.hit.time > 0)
  run.enemies.length = 0
  for (let i = 0; i < 16; i++) advanceRun(run, 0.04, idle)
  assert.equal(run.hit, null)
})

test('an elite enters the field independently of regular spawns and drops a special core', () => {
  const run = createRun()
  run.spawnIn = 100
  run.eliteIn = 0
  advanceRun(run, 0.04, idle)
  const elite = run.enemies.find(enemy => enemy.kind === 'elite')
  assert.ok(elite)
  elite.x = 400
  elite.y = 152
  elite.hp = 1
  advanceRun(run, 0.04, idle)
  assert.equal(run.powerDrops.length, 1)
  assert.equal(run.cells.length, 0)
})

test('core pickups award permanent ability ranks and drive the visible evolution tiers', () => {
  const run = createRun()
  run.spawnIn = 100
  for (const tier of [1, 2, 3, 3]) {
    run.powerDrops.push({ x: 403, y: 230 })
    advanceRun(run, 0.04, idle)
    assert.equal(run.phase, 'power')
    choosePower(run, 'nova')
    assert.equal(evolution(run.cores), tier)
  }
  assert.equal(run.cores, 4)
  assert.equal(run.powers.nova, 4)
  const next = createRun('cooling', 'relay', run)
  assert.equal(next.cores, 4)
  assert.equal(next.powers.nova, 4)
  assert.equal(next.elapsed, 0)
})

test('chain lightning can defeat multiple enemies from a single shot', () => {
  const run = createRun()
  run.spawnIn = 100
  run.powers.arc = 1
  run.enemies.push(
    { x: 488, y: 230, hp: 1, kind: 'scout', speed: 0 },
    { x: 538, y: 230, hp: 3, kind: 'heavy', speed: 0 },
    { x: 600, y: 230, hp: 1, kind: 'scout', speed: 0 },
  )
  advanceRun(run, 0.04, idle)
  assert.equal(run.kills, 3)
  assert.equal(run.beam.arcs.length, 2)
})

test('shield takes a hit without removing health and the blast defeats nearby enemies', () => {
  const run = createRun()
  run.spawnIn = run.attackIn = 100
  run.powers.shield = 1
  run.shield = 26
  run.enemies.push({ x: 400, y: 230, hp: 4, kind: 'heavy', speed: 0 })
  advanceRun(run, 0.04, idle)
  assert.equal(run.player.hp, 100)
  assert.ok(run.shield < 26)
  assert.ok(run.hit.blocked)
  run.powers.nova = 1
  advanceRun(run, 0.04, idle)
  assert.equal(run.kills, 1)
  assert.ok(run.wave)
})

test('the next sector requires a clear and carries damage, upgrades, abilities and score', () => {
  const run = createRun()
  advanceRun(run, .04, idle)
  assert.equal(run.sector, 1)
  run.player.hp = 41
  run.player.damage = 4
  run.powers.arc = 2
  run.cores = 2
  run.kills = 17
  run.xp = 1
  run.bossSpawned = run.bossDown = true
  run.elapsed = 45
  advanceRun(run, 0.04, idle)
  assert.equal(run.cleared, 1)
  advanceRun(run, 1, idle)
  assert.equal(run.sector, 2)
  assert.equal(run.stage, 'cooling')
  assert.equal(run.player.hp, 41)
  assert.equal(run.player.damage, 4)
  assert.equal(run.powers.arc, 2)
  assert.equal(run.kills, 17)
  assert.equal(run.xp, 1)
  advanceRun(run, 3, idle)
  run.player.hp = 0
  advanceRun(run, 0.04, idle)
  assert.equal(run.phase, 'lost')
  assert.equal(run.cleared, 1)
  assert.equal(run.sector, 2)
})

test('clearing the reactor opens a harder new sector instead of ending the challenge', () => {
  const run = createRun('reactor')
  run.sector = 3
  run.cleared = 2
  run.elapsed = 75
  run.bossSpawned = run.bossDown = true
  const initial = sectorPressure(1)
  advanceRun(run, 0.04, idle)
  advanceRun(run, 1, idle)
  assert.equal(run.sector, 4)
  assert.notEqual(run.stage, 'service')
  assert.equal(run.cleared, 3)
  assert.ok(sectorPressure(run.sector).health > initial.health)
  assert.ok(sectorPressure(run.sector).cadence < initial.cadence)
})

test('a campaign automatically traverses ten distinct maps and stops after the final commander', () => {
  const run = createRun()
  const maps = new Set()
  const stationLayouts = new Set()
  for (let expected = 1; expected <= 10; expected++) {
    assert.equal(run.sector, expected)
    assert.equal(run.phase, 'playing')
    maps.add(run.stage)
    stationLayouts.add(JSON.stringify(run.stations.map(({ x, y }) => [x, y])))
    advanceRun(run, 3, idle)
    run.elapsed = stages[run.stage].duration
    advanceRun(run, .01, idle)
    assert.ok(run.enemies.some(enemy => enemy.kind === 'boss'))
    assert.equal(run.phase, 'playing')
    assert.equal(run.cleared, expected - 1)
    run.bossSpawned = run.bossDown = true
    advanceRun(run, .01, idle)
    assert.equal(run.cleared, expected)
    if (expected < 10) advanceRun(run, 1, idle)
    else assert.equal(run.loadingRemaining, 0)
  }
  assert.equal(maps.size, 10)
  assert.equal(stationLayouts.size, 10)
  assert.equal(run.phase, 'won')
  advanceRun(run, 1, idle)
  assert.equal(run.sector, 10)
  assert.equal(run.cleared, 10)
})

test('bosses gain armor and open with their own stage\'s attack mix', async () => {
  const { bossProfiles } = await import('../src/game/bossAttacks.ts')
  for (const [stage, armor] of [
    ['service', 48], ['cooling', 78], ['reactor', 128], ['relayDeck', 171], ['storage', 225],
    ['turbine', 290], ['battery', 345], ['switchyard', 410], ['control', 480], ['command', 560],
  ]) {
    const run = createRun(stage)
    run.elapsed = stages[stage].bossAt
    run.spawnIn = run.eliteIn = run.attackIn = 100
    advanceRun(run, .01, idle)
    const boss = run.enemies.find(enemy => enemy.kind === 'boss')
    assert.ok(boss)
    assert.equal(boss.maxHp, armor)
    boss.speed = 0
    run.player.x = 467
    const seen = new Set()
    for (let frame = 0; frame < 100 && run.phase === 'playing'; frame++) {
      run.player.hp = run.player.maxHp
      advanceRun(run, .04, idle)
      for (const strike of run.bossFight.strikes) seen.add(strike.kind)
    }
    assert.deepEqual([...seen].sort(), [...bossProfiles[stage].attacks].sort(), stage)
  }
})

test('a warned spread launches projectiles that deal damage to the player', () => {
  const run = createRun('reactor')
  run.elapsed = 41
  run.spawnIn = run.eliteIn = run.attackIn = 100
  Object.assign(run.player, { x: 493, y: 18 })
  advanceRun(run, 0, idle)
  Object.assign(run.enemies[0], { x: run.player.x - 93, y: run.player.y, speed: 0 })
  for (let frame = 0; frame < 37; frame++) advanceRun(run, .04, idle)
  assert.equal(run.player.hp, 100)
  assert.ok(run.bossFight.strikes.some(strike => strike.kind === 'spread'))
  for (let frame = 0; frame < 30; frame++) advanceRun(run, .04, idle)
  assert.ok(run.player.hp < 100)
})

test('the boss stays after the survival timer but ordinary and elite waves stop', () => {
  const run = createRun()
  run.elapsed = 45
  run.spawnIn = run.eliteIn = 0
  advanceRun(run, .04, idle)
  assert.equal(run.phase, 'playing')
  assert.deepEqual(run.enemies.map(enemy => enemy.kind), ['boss'])
  assert.equal(run.cleared, 0)
  assert.equal(run.sector, 1)
  const boss = run.enemies[0]
  Object.assign(boss, { x: run.player.x + 70, y: run.player.y, hp: .1, speed: 0 })
  run.attackIn = 0
  advanceRun(run, .04, idle)
  advanceRun(run, 1, idle)
  assert.equal(run.sector, 2)
  assert.equal(run.cleared, 1)
})

test('later sectors strengthen waves without increasing the first three sectors', () => {
  assert.equal(sectorPressure(3).cadence, .79)
  assert.ok(sectorPressure(8).health > 5)
  assert.ok(sectorPressure(10).cadence < .43)
})

test('a laser locks its line during the warning and only damages crossing it once', async () => {
  const { advanceBossFight, bossProfiles, createBossFight } = await import('../src/game/bossAttacks.ts')
  const fight = createBossFight()
  for (const kind in fight.next) if (kind !== 'laser') fight.next[kind] = Infinity
  const boss = { x: 100, y: 100 }
  const inside = { x: 320, y: 100 }
  const outside = { x: 320, y: 155 }
  const fire = (player, dt) => advanceBossFight(fight, bossProfiles.command, boss, player, dt)
  assert.equal(fire(inside, 2.5), 0)
  assert.equal(fire(outside, 1.06), 0)
  assert.equal(fire(inside, .04), 25)
  assert.equal(fire(inside, .04), 0)
})

test('higher barrage levels fire more traveling rounds and those rounds damage enemies', () => {
  const run = createRun()
  run.spawnIn = 100
  run.powers.barrage = 2
  run.enemies.push({ x: 500, y: 230, hp: 20, kind: 'heavy', speed: 0 })
  advanceRun(run, 0.04, idle)
  assert.equal(run.rounds.length, 3)
  assert.equal(run.enemies[0].hp, 19)
  for (let i = 0; i < 7; i++) advanceRun(run, 0.04, idle)
  assert.ok(run.enemies[0].hp < 19)
})

test('ordinary upgrade choices are distinct and support different weapon stats', () => {
  const run = createRun()
  assert.equal(upgradeChoices(run).length, 6)
  assert.equal(new Set(upgradeChoices(run)).size, 6)
  run.phase = 'upgrade'
  run.xp = 3
  const first = run.player.interval
  chooseUpgrade(run, 'rate')
  assert.ok(run.player.interval < first)
})

test('the first buff draft offers every path and the chosen buff locks the main path', async () => {
  const { builds, buildBuffs, chooseBuildBuff } = await import('../src/game/survival.ts')
  const run = createRun()
  assert.equal(run.build, null)
  run.xp = run.goal
  advanceRun(run, .04, idle)
  const paths = run.offeredUpgrades.map(id => id.split(':')[0])
  assert.deepEqual(paths, Object.keys(builds))
  assert.ok(Object.values(buildBuffs).every(pool => Object.keys(pool).length === 10))
  const first = run.offeredUpgrades.find(id => id.startsWith('barrage:'))
  chooseBuildBuff(run, first)
  assert.equal(run.build, 'barrage')
  assert.equal(run.phase, 'playing')
  assert.equal(run.xp, 0)
  assert.equal(run.level, 2)
  const favoriteOutcome = upgradeChoices(run, () => .01)
  assert.ok(favoriteOutcome.filter(id => id !== 'magnet').every(id => id.startsWith('barrage:') && id !== first))
  const offPathOutcome = upgradeChoices(run, () => .99)
  assert.ok(offPathOutcome.every(id => !id.startsWith('barrage:')))
  const secondary = 'arc:damage'
  run.phase = 'upgrade'
  run.xp = run.goal
  run.offeredUpgrades = [secondary]
  chooseBuildBuff(run, secondary)
  assert.equal(run.build, 'barrage')
})

test('collecting the last distinct piece completes a set without blocking rank upgrades', async () => {
  const { completedBuilds, chooseBuildBuff, buildBuffs, buildProgress } = await import('../src/game/survival.ts')
  const run = createRun()
  const shieldBuffs = Object.keys(buildBuffs.shield).map(key => 'shield:' + key)
  for (const id of shieldBuffs.slice(0, 9)) {
    run.phase = 'upgrade'
    run.xp = run.goal
    run.offeredUpgrades = [id]
    chooseBuildBuff(run, id)
  }
  assert.equal(buildProgress(run, 'shield'), 9)
  assert.deepEqual(completedBuilds(run), [])
  assert.ok(upgradeChoices(run, () => .01).includes(shieldBuffs[9]))
  run.phase = 'upgrade'
  run.xp = run.goal
  run.offeredUpgrades = [shieldBuffs[9]]
  chooseBuildBuff(run, shieldBuffs[9])
  assert.equal(buildProgress(run, 'shield'), 10)
  assert.deepEqual(completedBuilds(run), ['shield'])
  assert.ok(upgradeChoices(run, () => .01).every(id => id === 'magnet' || id.startsWith('shield:')))
})

test('repeated specialized buffs increase their effect and rank without counting as new set pieces', async () => {
  const { buildProgress, chooseBuildBuff } = await import('../src/game/survival.ts')
  const run = createRun()
  const card = 'primary:damage'
  for (let count = 0; count < 3; count++) {
    run.phase = 'upgrade'
    run.xp = run.goal
    run.offeredUpgrades = [card]
    chooseBuildBuff(run, card)
    if (count === 0) assert.ok(upgradeChoices(run, () => .72).includes(card))
  }
  assert.equal(run.buildRanks[card], 3)
  assert.equal(buildProgress(run, 'primary'), 1)
  assert.ok(!upgradeChoices(run, () => .01).includes(card))
  run.phase = 'upgrade'
  run.offeredUpgrades = [card]
  const level = run.level
  chooseBuildBuff(run, card)
  assert.equal(run.level, level)
  assert.equal(run.buildRanks[card], 3)
  run.phase = 'playing'
  run.spawnIn = 100
  const target = { x: 480, y: 230, hp: 20, maxHp: 20, speed: 0, kind: 'heavy' }
  run.enemies.push(target)
  advanceRun(run, .04, idle)
  assert.equal(target.hp, 16)
  run.bossSpawned = run.bossDown = true
  run.elapsed = 45
  advanceRun(run, .04, idle)
  advanceRun(run, 1, idle)
  assert.equal(run.sector, 2)
  assert.equal(run.buildRanks[card], 3)
})

test('a direct kill with primary and barrage releases three fragments from the defeated enemy', async () => {
  const { activeSynergies, chooseBuildBuff } = await import('../src/game/survival.ts')
  const run = createRun()
  const pick = id => {
    run.phase = 'upgrade'
    run.xp = run.goal
    run.offeredUpgrades = [id]
    chooseBuildBuff(run, id)
  }
  pick('barrage:damage')
  assert.deepEqual(activeSynergies(run), [])
  pick('primary:range')
  assert.deepEqual(activeSynergies(run), ['fireControl'])
  run.spawnIn = 100
  run.enemies.push({ x: 480, y: 230, hp: 1, maxHp: 1, speed: 0, kind: 'heavy' })
  advanceRun(run, .04, idle)
  assert.ok(Math.abs(run.rounds[0].damage - 2.06) < .0001)
  const fragments = run.rounds.filter(round => round.fragment)
  assert.equal(fragments.length, 3)
  assert.ok(fragments.every(round => round.x === 480 && round.y === 230))
})

test('primary and nova create a hit-centered explosion with 70% linear damage falloff', async () => {
  const { activeSynergies, chooseBuildBuff } = await import('../src/game/survival.ts')
  const run = createRun()
  for (const id of ['primary:damage', 'nova:cooldown']) {
    run.phase = 'upgrade'
    run.xp = run.goal
    run.offeredUpgrades = [id]
    chooseBuildBuff(run, id)
  }
  assert.deepEqual(activeSynergies(run), ['impactBlast'])
  run.spawnIn = run.novaIn = 100
  const [direct, center, half, edge, outside] = [480, 480, 516, 552, 553].map(x => ({
    x, y: 230, hp: 20, maxHp: 20, speed: 0, kind: 'heavy',
  }))
  run.enemies.push(direct, center, half, edge, outside)
  advanceRun(run, .04, idle)
  assert.deepEqual([direct, center, half, edge, outside].map(enemy => enemy.hp), [18, 18.6, 19.3, 20, 20])
  assert.ok(run.synergyEffects.some(effect => effect.kind === 'burst' && effect.x === direct.x && effect.radius === 72))
})

test('the center barrage round discharges into another enemy when it arrives', async () => {
  const { chooseBuildBuff } = await import('../src/game/survival.ts')
  const run = createRun()
  for (const id of ['barrage:damage', 'arc:reach']) {
    run.phase = 'upgrade'
    run.xp = run.goal
    run.offeredUpgrades = [id]
    chooseBuildBuff(run, id)
  }
  run.spawnIn = 100
  const direct = { x: 485, y: 230, hp: 20, maxHp: 20, speed: 0, kind: 'heavy' }
  const neighbor = { ...direct, x: 490, y: 282 }
  run.enemies.push(direct, neighbor)
  advanceRun(run, .04, idle)
  const healthAfterPrimaryArc = neighbor.hp
  run.attackIn = 100
  for (let frame = 0; frame < 8; frame++) advanceRun(run, .04, idle)
  assert.ok(Math.abs(healthAfterPrimaryArc - neighbor.hp - 1.236) < .0001)
  assert.ok(run.synergyEffects.some(effect => effect.kind === 'link' && effect.to.y === neighbor.y))
})

test('nova consumes an arc charge to damage an enemy beyond the original blast', async () => {
  const { chooseBuildBuff } = await import('../src/game/survival.ts')
  const run = createRun()
  for (const id of ['arc:reach', 'nova:cooldown']) {
    run.phase = 'upgrade'
    run.xp = run.goal
    run.offeredUpgrades = [id]
    chooseBuildBuff(run, id)
  }
  run.spawnIn = 100
  const [direct, charged, outside] = [430, 460, 515].map(x => ({ x, y: 230, hp: 20, maxHp: 20, speed: 0, kind: 'heavy' }))
  run.enemies.push(direct, charged, outside)
  advanceRun(run, .04, idle)
  assert.equal(charged.chargedUntil, 0)
  assert.equal(outside.hp, 15.578125)
  assert.ok(run.synergyEffects.some(effect => effect.kind === 'burst' && effect.x === 460))
})

test('nova with shield clears nearby boss projectiles even without a nearby enemy', async () => {
  const { chooseBuildBuff } = await import('../src/game/survival.ts')
  const run = createRun('reactor')
  for (const id of ['nova:cooldown', 'shield:capacity']) {
    run.phase = 'upgrade'
    run.xp = run.goal
    run.offeredUpgrades = [id]
    chooseBuildBuff(run, id)
  }
  run.elapsed = 40
  run.player.x = 460
  run.spawnIn = run.eliteIn = run.attackIn = 100
  advanceRun(run, .01, idle)
  const projectile = { x: 475, y: 230, kind: 'spread', dx: -236, dy: 0, life: 1 }
  run.bossFight.projectiles.push(projectile, { ...projectile, x: 605 })
  const shieldBefore = run.shield
  advanceRun(run, .04, idle)
  assert.equal(run.shield, shieldBefore)
  assert.equal(run.bossFight.projectiles.length, 1)
  assert.ok(run.synergyEffects.some(effect => effect.kind === 'intercept'))
})

test('a shield break arms one shot that hits enemies behind the primary target', async () => {
  const { chooseBuildBuff } = await import('../src/game/survival.ts')
  const run = createRun()
  for (const id of ['primary:damage', 'shield:capacity']) {
    run.phase = 'upgrade'
    run.xp = run.goal
    run.offeredUpgrades = [id]
    chooseBuildBuff(run, id)
  }
  run.shield = .1
  run.spawnIn = run.attackIn = 100
  run.enemies.push({ x: 410, y: 230, hp: 20, maxHp: 20, speed: 0, kind: 'heavy' })
  advanceRun(run, .04, idle)
  assert.equal(run.counterReady, true)
  const [front, behind, aside] = [[480, 230], [535, 230], [535, 265]].map(([x, y]) => ({ x, y, hp: 20, maxHp: 20, speed: 0, kind: 'heavy' }))
  run.enemies = [front, behind, aside]
  run.attackIn = 0
  advanceRun(run, .04, idle)
  assert.deepEqual([front.hp, behind.hp, aside.hp], [18, 18, 20])
  assert.equal(run.counterReady, false)
})

test('the six flow paths have exactly one battle mechanic for every pair', async () => {
  const { builds, synergies } = await import('../src/game/builds.ts')
  const paths = Object.keys(builds)
  const expected = paths.flatMap((path, index) => paths.slice(index + 1).map(partner => [path, partner].sort().join('+')))
  const pairs = Object.values(synergies).map(({ paths }) => [...paths].sort().join('+'))
  assert.equal(pairs.length, 15)
  assert.deepEqual(pairs.sort(), expected.sort())
})

async function equipPair(run, first, second) {
  const { chooseBuildBuff } = await import('../src/game/survival.ts')
  for (const id of [first, second]) {
    run.phase = 'upgrade'
    run.xp = run.goal
    run.offeredUpgrades = [id]
    chooseBuildBuff(run, id)
  }
  run.spawnIn = run.eliteIn = 100
}

test('summoner can field up to six vehicles and its boss takes one slot', async () => {
  const run = createRun()
  await equipPair(run, 'summon:damage', 'summon:reach')
  for (let index = 0; index < 12; index++) {
    run.attackIn = 0
    run.enemies = [{ x: 470, y: 230, hp: .5, maxHp: 4, speed: 0, kind: 'runner' }]
    advanceRun(run, .04, idle)
  }
  assert.equal(run.kills, 12)
  assert.equal(run.summons.units.length, 6)
  assert.ok(run.summons.units.every(unit => ['tank', 'bomber', 'armored'].includes(unit.kind)))
  await equipPair(run, 'summon:commander', 'summon:hull')
  assert.equal(run.summons.units.length, 5)
  assert.equal(run.summons.boss.hp, 100)
  assert.equal(run.summons.boss.maxHp, 100)
  assert.ok(!upgradeChoices(run, () => .72).includes('summon:commander'))
})

const vehicleFoe = (x, y) => ({ x, y, hp: 100, maxHp: 100, kind: 'heavy', speed: 0 })

test('a defeat can summon any of the three vehicle types regardless of enemy type', async () => {
  const { createSummons, convertDefeat } = await import('../src/game/summons.ts')
  const squad = createSummons()
  for (const roll of [.1, .5, .9]) convertDefeat(squad, vehicleFoe(460, 230), 0, () => roll)
  assert.deepEqual(squad.units.map(unit => unit.kind), ['tank', 'bomber', 'armored'])
})

test('a tank damages enemies only by contact, takes contact damage and fires no shots', async () => {
  const { convertDefeat } = await import('../src/game/summons.ts')
  const run = createRun()
  run.spawnIn = run.eliteIn = run.attackIn = 100
  convertDefeat(run.summons, vehicleFoe(470, 230), 0, () => .1)
  const tank = run.summons.units[0]
  const nearby = vehicleFoe(470, 230)
  const distant = vehicleFoe(620, 230)
  run.enemies.push(nearby, distant)
  advanceRun(run, .1, idle)
  assert.ok(nearby.hp < 100)
  assert.equal(distant.hp, 100)
  assert.ok(tank.hp < tank.maxHp)
  assert.ok(tank.hitIn > 0)
  assert.equal(run.summons.lastHit.kind, 'tank')
  assert.equal(run.rounds.length, 0)
  run.enemies = []
  advanceRun(run, .6, idle)
  assert.equal(tank.hitIn, 0)
  assert.equal(run.summons.lastHit, null)
})

test('a bomber damages a small group at two-second intervals', async () => {
  const { convertDefeat } = await import('../src/game/summons.ts')
  const run = createRun()
  run.spawnIn = run.eliteIn = run.attackIn = 100
  convertDefeat(run.summons, vehicleFoe(420, 230), 0, () => .5)
  const [target, neighbor, distant] = [520, 540, 650].map(x => vehicleFoe(x, 230))
  run.enemies.push(target, neighbor, distant)
  advanceRun(run, 1.95, idle)
  assert.deepEqual([target.hp, neighbor.hp, distant.hp], [100, 100, 100])
  advanceRun(run, .06, idle)
  assert.ok(target.hp < neighbor.hp && neighbor.hp < 100)
  assert.equal(distant.hp, 100)
  const firstBombHp = target.hp
  advanceRun(run, 1.95, idle)
  assert.equal(target.hp, firstBombHp)
  advanceRun(run, .06, idle)
  assert.ok(target.hp < firstBombHp)
})

test('an armored vehicle orbits the player and shoots for the player’s normal damage every two seconds', async () => {
  const { convertDefeat } = await import('../src/game/summons.ts')
  const run = createRun()
  await equipPair(run, 'primary:damage', 'summon:reach')
  run.attackIn = 100
  convertDefeat(run.summons, vehicleFoe(470, 230), 0, () => .9)
  const car = run.summons.units[0]
  run.enemies.push(vehicleFoe(475, 230))
  advanceRun(run, 1.95, idle)
  assert.notEqual(car.y, 230)
  assert.ok(Math.abs(Math.hypot(car.x - run.player.x, car.y - run.player.y) - 74) < 2)
  assert.equal(run.rounds.length, 0)
  advanceRun(run, .06, idle)
  assert.equal(run.rounds.length, 1)
  assert.equal(run.rounds[0].damage, 2)
})

test('vehicles and commander stay inside the player attack range and ignore enemies beyond it', async () => {
  const { convertDefeat, summonCommander } = await import('../src/game/summons.ts')
  const { shotRange } = await import('../src/game/survival.ts')
  const run = createRun()
  run.spawnIn = run.eliteIn = run.attackIn = 100
  for (const roll of [.1, .5, .9]) convertDefeat(run.summons, vehicleFoe(run.player.x, run.player.y), 0, () => roll)
  summonCommander(run.summons, run.player, () => .1)
  const far = vehicleFoe(run.player.x + shotRange(run) + 90, run.player.y)
  run.enemies.push(far)
  const leash = () => Math.max(...[...run.summons.units, run.summons.boss]
    .map(ally => Math.hypot(ally.x - run.player.x, ally.y - run.player.y)))
  for (let step = 0; step < 60; step++) {
    advanceRun(run, .05, idle)
    assert.ok(leash() <= shotRange(run) + 1e-6)
  }
  run.summons.units[0].x = run.player.x + 500
  run.enemies = []
  advanceRun(run, .01, idle)
  assert.ok(leash() <= shotRange(run) + 1e-6)
})

test('vehicles and commander keep their current health over time without contact', async () => {
  const { convertDefeat, summonCommander } = await import('../src/game/summons.ts')
  const run = createRun()
  run.bossSpawned = true
  run.spawnIn = run.eliteIn = run.attackIn = 100
  for (const roll of [.1, .5, .9]) convertDefeat(run.summons, vehicleFoe(460, 230), 0, () => roll)
  summonCommander(run.summons, run.player, () => 0)
  const allies = [...run.summons.units, run.summons.boss]
  for (const ally of allies) ally.hp -= 5
  for (let i = 0; i < 1200; i++) advanceRun(run, .05, idle)
  assert.ok(allies.every(ally => ally.hp === ally.maxHp - 5))
  assert.equal(run.summons.units.length, 3)
  assert.equal(run.summons.respawnIn, 0)
})

test('an allied boss has exactly 100 HP and respawns twenty combat seconds after an enemy defeats it', async () => {
  const run = createRun()
  await equipPair(run, 'summon:commander', 'summon:hull')
  const boss = run.summons.boss
  assert.ok(boss)
  assert.equal(boss.hp, 100)
  assert.equal(boss.maxHp, 100)
  const identity = boss.variant
  run.attackIn = 100
  boss.x = run.player.x + 80
  boss.y = run.player.y
  boss.hp = .1
  run.enemies = [{ x: boss.x, y: boss.y, hp: 50, maxHp: 50, speed: 0, kind: 'heavy' }]
  advanceRun(run, .04, idle)
  assert.equal(boss.hp, 0)
  assert.equal(run.summons.respawnIn, 20)
  run.enemies = []
  advanceRun(run, 19.95, idle)
  assert.equal(boss.hp, 0)
  advanceRun(run, .06, idle)
  assert.equal(run.summons.boss.hp, 100)
  assert.equal(run.summons.boss.variant, identity)
})

test('primary and arc send the final jump back to the original target', async () => {
  const run = createRun()
  await equipPair(run, 'primary:range', 'arc:reach')
  const [direct, first, last] = [450, 485, 520].map(x => ({ x, y: 230, hp: 20, maxHp: 20, speed: 0, kind: 'heavy' }))
  run.enemies.push(direct, first, last)
  advanceRun(run, .04, idle)
  assert.deepEqual([direct.hp, first.hp, last.hp], [17, 16, 16])
  assert.ok(run.synergyEffects.some(effect => effect.kind === 'link' && effect.x === last.x && effect.to.x === direct.x))
})

test('barrage and nova launch four separate shards only when a nova fires', async () => {
  const run = createRun()
  await equipPair(run, 'barrage:damage', 'nova:cooldown')
  run.attackIn = 100
  advanceRun(run, .04, idle)
  assert.equal(run.rounds.length, 0)
  run.enemies.push({ x: 470, y: 230, hp: 20, maxHp: 20, speed: 0, kind: 'heavy' })
  advanceRun(run, .04, idle)
  const shards = run.rounds.filter(round => round.fragment)
  assert.equal(shards.length, 4)
  assert.ok(shards.some(round => round.dx > .9) && shards.some(round => round.dx < -.9))
  assert.ok(shards.some(round => round.dy > .9) && shards.some(round => round.dy < -.9))
})

test('barrage and shield reflect one boss projectile while the cooldown blocks a second reflection', async () => {
  const run = createRun('reactor')
  await equipPair(run, 'barrage:damage', 'shield:capacity')
  run.player.x = 460
  run.elapsed = 40
  run.attackIn = 100
  advanceRun(run, .01, idle)
  const shot = { x: 475, y: 230, dx: -236, dy: 0, life: 1, kind: 'spread' }
  const armor = run.shield
  run.bossFight.projectiles.push({ ...shot })
  advanceRun(run, .04, idle)
  assert.equal(run.bossFight.projectiles.length, 0)
  assert.equal(run.shield, armor)
  assert.equal(run.rounds.length, 1)
  assert.ok(run.rounds[0].dx > .9)
  run.bossFight.projectiles.push({ ...shot })
  advanceRun(run, .04, idle)
  assert.ok(run.shield < armor)
  assert.equal(run.rounds.length, 1)
})

test('arc and shield retaliate only when the shield absorbs damage and the pulse is ready', async () => {
  const run = createRun()
  await equipPair(run, 'arc:reach', 'shield:capacity')
  run.attackIn = 100
  const [contact, near, outside] = [420, 455, 520].map(x => ({ x, y: 230, hp: 20, maxHp: 20, speed: 0, kind: 'heavy' }))
  run.enemies.push(contact, near, outside)
  advanceRun(run, .04, idle)
  assert.deepEqual([contact.hp, near.hp, outside.hp], [14, 14, 20])
  advanceRun(run, .04, idle)
  assert.deepEqual([contact.hp, near.hp, outside.hp], [14, 14, 20])
})

test('the skill tree spends earned points, enforces prerequisites and cannot buy a node twice', async () => {
  const { createResearch, buyResearch, rewardClear } = await import('../src/game/research.ts')
  let research = createResearch()
  assert.equal(buyResearch(research, 'rapidCoils'), null)
  for (let i = 0; i < 3; i++) research = rewardClear(research)
  const first = buyResearch(research, 'barrel')
  assert.ok(first)
  assert.equal(first.points, 2)
  assert.equal(buyResearch(first, 'barrel'), null)
  const second = buyResearch(first, 'rapidCoils')
  assert.ok(second)
  assert.equal(second.points, 0)
  assert.deepEqual(second.unlocked, ['barrel', 'rapidCoils'])
  assert.equal(buyResearch(second, 'rangefinder'), null)
})

test('purchased research applies once to a new run and survives a sector transition unchanged', async () => {
  const { researchBonuses } = await import('../src/game/research.ts')
  const data = { points: 0, unlocked: ['barrel', 'frame', 'treads', 'collector', 'recovery'] }
  const run = createRun('service', 'relay', undefined, researchBonuses(data))
  assert.equal(run.player.damage, 1.4)
  assert.equal(run.player.maxHp, 112)
  assert.equal(run.player.hp, 112)
  assert.equal(run.xp, 1)
  run.player.hp = 72
  run.bossSpawned = run.bossDown = true
  run.elapsed = 45
  advanceRun(run, .04, idle)
  advanceRun(run, 1, idle)
  assert.equal(run.sector, 2)
  assert.equal(run.player.damage, 1.4)
  assert.equal(run.player.maxHp, 112)
  assert.equal(run.player.hp, 72)
})

test('saved skill tree data survives JSON storage and ignores invalid state', async () => {
  const { readResearch } = await import('../src/game/research.ts')
  assert.deepEqual(readResearch('broken'), { points: 0, unlocked: [] })
  assert.deepEqual(readResearch(JSON.stringify({ points: 2, unlocked: ['rangefinder', 'frame', 'unknown', 'frame'] })), {
    points: 2, unlocked: ['frame'],
  })
  assert.deepEqual(readResearch(JSON.stringify({ points: 1, unlocked: ['rapidCoils', 'barrel'] })), {
    points: 1, unlocked: ['barrel', 'rapidCoils'],
  })
})

test('regular waves start with two enemies and add more later without spawning elites early', () => {
  for (const [sector, expected] of [[1, 2], [4, 4], [7, 8], [10, 14]]) {
    const run = createRun()
    run.sector = sector
    run.attackIn = 10
    advanceRun(run, .04, idle)
    assert.equal(run.enemies.length, expected)
    assert.ok(run.enemies.every(enemy => enemy.kind === 'scout'))
    assert.ok(run.enemies.every(enemy => enemy.maxHp >= 2))
  }
})

test('late waves fill the arena from all edges while reserving space for the boss', () => {
  const run = createRun('command')
  run.attackIn = 100
  run.player.hp = run.player.maxHp = 100000
  for (let frame = 0; frame < 500; frame++) advanceRun(run, .04, idle)
  assert.ok(run.enemies.length >= 230)
  assert.ok(run.enemies.length <= 259)
  const xs = run.enemies.map(enemy => enemy.x)
  const ys = run.enemies.map(enemy => enemy.y)
  assert.ok(Math.max(...xs) - Math.min(...xs) > 390)
  assert.ok(Math.max(...ys) - Math.min(...ys) > 260)
  run.elapsed = 35
  advanceRun(run, .04, idle)
  assert.ok(run.enemies.some(enemy => enemy.kind === 'boss'))
  assert.ok(run.enemies.length <= 260)
})

test('surviving enemies flash and publish a hit cue, with a cooldown for repeated contact', () => {
  for (const kind of ['heavy', 'boss']) {
    const run = createRun()
    run.spawnIn = 100
    const target = { x: 480, y: 230, hp: 9, maxHp: 9, speed: 0, kind }
    run.enemies.push(target)
    advanceRun(run, .04, idle)
    assert.equal(target.hp, 8)
    assert.ok(target.hitUntil > run.elapsed)
    assert.deepEqual([...run.cues], ['shot', 'enemyHit'])

    run.cues.clear()
    run.attackIn = 0
    advanceRun(run, .04, idle)
    assert.equal(target.hp, 7)
    assert.deepEqual([...run.cues], ['shot'])

    run.attackIn = 100
    advanceRun(run, .3, idle)
    assert.ok(target.hitUntil <= run.elapsed)
    run.cues.clear()
    run.attackIn = 0
    advanceRun(run, .04, idle)
    assert.deepEqual([...run.cues], ['shot', 'enemyHit'])
  }
})

test('only a boss defeat adds a sound to the killing shot', () => {
  for (const kind of ['scout', 'runner', 'heavy', 'elite', 'boss']) {
    const run = createRun()
    run.spawnIn = 100
    run.enemies.push({ x: 480, y: 230, hp: .5, maxHp: 1, speed: 0, kind })
    advanceRun(run, .04, idle)
    assert.equal(run.kills, 1, kind)
    assert.deepEqual([...run.cues], kind === 'boss' ? ['shot', 'bossDefeat'] : ['shot'], kind)
  }
})

test('base automatic fire excludes a target 150 units away and hits once it enters the shorter radius', () => {
  const run = createRun()
  run.spawnIn = 100
  const target = { x: 550, y: 230, hp: 1, maxHp: 1, kind: 'scout', speed: 0 }
  run.enemies.push(target)
  advanceRun(run, .04, idle)
  assert.equal(run.kills, 0)
  assert.equal(run.beam, null)
  target.x = 532
  advanceRun(run, .04, idle)
  assert.equal(run.kills, 1)
})

test('upgrade cost grows beyond twelve and preserves energy left over after a choice', () => {
  const run = createRun()
  const seen = [run.goal]
  for (let i = 0; i < 8; i++) {
    run.phase = 'upgrade'
    run.xp = run.goal + 1
    chooseUpgrade(run, 'power')
    assert.equal(run.xp, 1)
    seen.push(run.goal)
  }
  assert.deepEqual(seen, [3, 5, 7, 9, 12, 15, 18, 21, 25])
})

test('repair stations require proximity, preserve an unused charge at full health, and work once per sector', async () => {
  const { activateStation } = await import('../src/game/survival.ts')
  const run = createRun()
  assert.equal(activateStation(run), null)
  const repair = run.stations.find(station => station.kind === 'repair')
  Object.assign(run.player, { x: repair.x, y: repair.y })
  assert.equal(activateStation(run), null)
  assert.equal(repair.used, false)
  run.player.hp = 50
  assert.equal(activateStation(run)?.kind, 'repair')
  assert.equal(run.player.hp, 75)
  assert.equal(activateStation(run), null)
  run.bossSpawned = run.bossDown = true
  run.elapsed = 45
  advanceRun(run, .04, idle)
  advanceRun(run, 1, idle)
  assert.equal(run.sector, 2)
  assert.ok(run.stations.every(station => !station.used))
  assert.equal(run.player.hp, 75)
})

test('the magnet station unlocks XP attraction without adding XP and EMP suppresses contact damage', async () => {
  const { activateStation, stationBlock } = await import('../src/game/survival.ts')
  const run = createRun()
  const supply = run.stations.find(station => station.kind === 'supply')
  Object.assign(run.player, { x: supply.x, y: supply.y })
  run.elapsed = 41
  assert.equal(activateStation(run)?.kind, 'supply')
  assert.equal(run.magnetUntil, 56)
  assert.equal(run.xp, 0)

  run.elapsed = 45
  run.bossSpawned = run.bossDown = true
  advanceRun(run, .04, idle)
  advanceRun(run, 1, idle)
  assert.equal(run.sector, 2)
  assert.ok(run.magnetUntil > 10 && run.magnetUntil < 11)
  const nextStation = run.stations.find(station => station.kind === 'supply')
  Object.assign(run.player, { x: nextStation.x, y: nextStation.y })
  assert.equal(stationBlock(run, nextStation), 'owned')
  assert.equal(activateStation(run, nextStation), null)

  const empRun = createRun()
  const emp = empRun.stations.find(station => station.kind === 'emp')
  Object.assign(empRun.player, { x: emp.x, y: emp.y })
  empRun.attackIn = empRun.spawnIn = 10
  const enemy = { x: emp.x + 10, y: emp.y, hp: 4, maxHp: 4, speed: 50, kind: 'heavy' }
  empRun.enemies.push(enemy)
  assert.equal(activateStation(empRun)?.kind, 'emp')
  advanceRun(empRun, .04, idle)
  assert.equal(enemy.x, emp.x + 10)
  assert.equal(empRun.player.hp, 100)
})

test('tapping a distant station cannot accidentally activate the station next to the player', async () => {
  const { activateStation, stationAt, stationBlock } = await import('../src/game/survival.ts')
  const run = createRun()
  const supply = run.stations.find(station => station.kind === 'supply')
  const emp = run.stations.find(station => station.kind === 'emp')
  Object.assign(run.player, { x: supply.x, y: supply.y })
  assert.equal(stationAt(run, { x: emp.x, y: emp.y + 25 }), emp)
  assert.equal(stationBlock(run, emp), 'far')
  assert.equal(activateStation(run, emp), null)
  assert.equal(run.xp, 0)
  assert.equal(activateStation(run, supply), supply)
  assert.equal(stationBlock(run, supply), 'used')
})

test('pressing E again beside a spent EMP identifies that station without recharging it', async () => {
  const { activateStation, nearbyStation, stationBlock } = await import('../src/game/survival.ts')
  const run = createRun()
  const emp = run.stations.find(station => station.kind === 'emp')
  Object.assign(run.player, { x: emp.x, y: emp.y - 40 })

  assert.equal(activateStation(run), emp)
  const firstExpiry = run.empUntil
  run.elapsed = 1
  const target = nearbyStation(run)
  assert.equal(target, emp)
  assert.equal(stationBlock(run, target), 'used')
  assert.equal(activateStation(run), null)
  assert.equal(run.empUntil, firstExpiry)
})

test('core picks stay separate from ordinary buffs and carry into the next stage', async () => {
  const { powers } = await import('../src/game/survival.ts')
  assert.deepEqual(Object.keys(powers), ['primary', 'barrage', 'arc', 'nova', 'shield', 'summon'])
  const run = createRun()
  run.phase = 'power'
  run.pendingCores = 2
  choosePower(run, 'primary')
  choosePower(run, 'barrage')
  assert.equal(run.coreRanks.primary, 1)
  assert.equal(run.coreRanks.barrage, 1)
  assert.equal(run.coreRanks.shield, 0)
  assert.deepEqual(createRun('cooling', 'relay', run).coreRanks, run.coreRanks)
})

test('the primary core reaches an enemy behind the normal target on every third shot', () => {
  const run = createRun()
  run.spawnIn = 100
  run.phase = 'power'
  run.pendingCores = 1
  choosePower(run, 'primary')
  const first = { x: 480, y: 230, kind: 'heavy', speed: 0, hp: 100, maxHp: 100 }
  const behind = { ...first, x: 600 }
  run.enemies.push(first, behind)
  for (let shot = 1; shot <= 3; shot++) {
    run.attackIn = 0
    advanceRun(run, .04, idle)
    assert.equal(behind.hp < 100, shot === 3)
  }
})

test('choosing a buff briefly stops time and smoothly returns to normal speed', async () => {
  const { advanceBuffResume, buffResumeDuration } = await import('../src/game/buffResume.ts').catch(() => ({}))
  assert.equal(typeof advanceBuffResume, 'function')
  const freeze = advanceBuffResume(buffResumeDuration, .12)
  assert.equal(freeze.combatDelta, 0)
  const ramp = advanceBuffResume(freeze.remaining, .25)
  assert.ok(ramp.combatDelta > 0 && ramp.combatDelta < .25)
  const normal = advanceBuffResume(ramp.remaining, 1)
  assert.equal(normal.remaining, 0)
  assert.ok(normal.combatDelta < 1)
  assert.equal(advanceBuffResume(normal.remaining, .04).combatDelta, .04)
})

test('the four other cores change how their effects reach enemies and projectiles', () => {
  const equip = power => {
    const run = createRun()
    run.spawnIn = run.eliteIn = 100
    run.phase = 'power'
    run.pendingCores = 1
    choosePower(run, power)
    return run
  }
  const enemy = (x, y = 230) => ({ x, y, hp: 100, maxHp: 100, kind: 'heavy', speed: 0 })

  const barrage = equip('barrage')
  barrage.shots = 2
  barrage.enemies.push(enemy(480))
  advanceRun(barrage, .04, idle)
  assert.equal(barrage.rounds.filter(round => round.fragment && round.pierce === 2).length, 8)

  const arc = equip('arc')
  const lead = enemy(480)
  const distant = enemy(625)
  arc.enemies.push(lead, distant)
  advanceRun(arc, .04, idle)
  assert.ok(distant.hp < 100, 'the arc reaches beyond the base jump distance')
  assert.ok(lead.hp < 99, 'the arc returns to the first target')

  const nova = equip('nova')
  nova.attackIn = 100
  const outside = enemy(535)
  nova.enemies.push(enemy(480), outside)
  advanceRun(nova, .04, idle)
  assert.ok(outside.hp < 100, 'the echo reaches outside the original wave')

  const shield = equip('shield')
  shield.attackIn = 100
  shield.shield = .05
  const contact = enemy(402)
  shield.enemies.push(contact)
  advanceRun(shield, .04, idle)
  assert.equal(shield.shield, 0)
  assert.equal(shield.shieldRechargeIn, 2.5)
  assert.ok(contact.hp < 100, 'the shield releases a damaging burst when broken')
})

test('walking east can cross multiple former arena boundaries and still spawn enemies nearby', () => {
  const run = createRun()
  run.player.hp = run.player.maxHp = 100000
  run.elapsed = 18
  run.attackIn = 100
  for (let frame = 0; frame < 330; frame++) advanceRun(run, .04, { x: 1, y: 0 })
  assert.ok(run.player.x > 1600)
  assert.ok(run.enemies.some(enemy => enemy.kind !== 'boss' && enemy.x > 1400))
})

test('summon core deploys a commander and allows vehicle conversion independently of regular buffs', () => {
  const run = createRun()
  run.spawnIn = 100
  run.phase = 'power'
  run.pendingCores = 1
  choosePower(run, 'summon')
  assert.equal(run.coreRanks.summon, 1)
  assert.equal(run.summons.boss?.hp, 100)
  run.enemies.push({ x: 480, y: 230, hp: .5, maxHp: 1, speed: 0, kind: 'scout' })
  advanceRun(run, .04, idle)
  assert.equal(run.summons.units.length, 1)
  run.summons.boss.attackIn = 0
  run.enemies.push({ x: 455, y: 230, hp: 100, maxHp: 100, speed: 0, kind: 'heavy' })
  advanceRun(run, .04, idle)
  assert.equal(run.rounds.filter(round => round.pierce === 1).length, 8)
})

test('map chunks reproduce terrain without restoring collected supplies', async () => {
  const { cameraOrigin, consumePickup, createWorld, refreshWorld } = await import('../src/game/world.ts')
  const world = createWorld(42)
  // Pickups are rare, so walk the map until one is in view.
  let explored
  for (let step = 1; step < 200 && !world.pickups.length; step++) {
    explored = cameraOrigin({ x: 2000 + step * 1600, y: -800 })
    refreshWorld(world, explored)
  }
  const covers = world.covers.slice()
  assert.ok(covers.length > 0)
  const pickup = world.pickups[0]
  assert.ok(pickup)
  consumePickup(world, pickup.id)
  refreshWorld(world, cameraOrigin({ x: 400, y: 230 }))
  refreshWorld(world, explored)
  assert.deepEqual(world.covers, covers)
  assert.ok(!world.pickups.some(other => other.id === pickup.id))
})

test('field buffs are rare and come as repair, magnet or EMP', async () => {
  const { createWorld, refreshWorld, pickupKinds } = await import('../src/game/world.ts')
  const world = createWorld(7)
  const seen = new Map()
  let chunks = 0
  // Each refresh loads a 5x5 block of chunks; space views far apart so blocks never overlap.
  for (let step = 0; step < 80; step++) {
    refreshWorld(world, { x: step * 4000, y: 9000 })
    chunks += 25
    for (const pickup of world.pickups) seen.set(pickup.id, pickup.kind)
  }
  const rate = seen.size / chunks
  assert.ok(rate > .04 && rate < .13, `pickup rate ${rate}`)
  assert.deepEqual([...new Set(seen.values())].sort(), [...pickupKinds].sort())
})

test('walking over a field buff repairs, starts the magnet or fires an EMP', () => {
  const run = createRun()
  run.spawnIn = run.eliteIn = run.attackIn = 100
  const at = kind => ({ id: kind, kind, x: run.player.x, y: run.player.y })
  run.player.hp = 50
  run.world.pickups = [at('repair')]
  advanceRun(run, .01, idle)
  assert.ok(run.player.hp > 50)
  assert.ok(run.world.collected.has('repair'))

  run.world.pickups = [at('magnet')]
  advanceRun(run, .01, idle)
  assert.ok(run.magnetUntil > run.elapsed + 14)
  assert.ok(run.cues.has('supply'))

  run.world.pickups = [at('emp')]
  advanceRun(run, .01, idle)
  assert.ok(run.empUntil > run.elapsed + 2.9)
  assert.ok(run.cues.has('emp'))
})

test('cover stops movement into it and intercepts a boss projectile before impact', async () => {
  const { createBossFight } = await import('../src/game/bossAttacks.ts')
  const run = createRun()
  run.spawnIn = run.eliteIn = run.attackIn = 100
  run.bossSpawned = true
  run.bossFight = createBossFight()
  run.enemies.push({ x: 330, y: 230, hp: 48, maxHp: 48, speed: 0, kind: 'boss' })
  run.world.covers = [{ x: 370, y: 217, width: 12, height: 26 }]
  run.bossFight.projectiles.push({ x: 350, y: 230, dx: 236, dy: 0, life: 1, kind: 'spread' })
  advanceRun(run, .18, { x: -1, y: 0 })
  assert.equal(run.player.x, 400)
  assert.equal(run.player.hp, run.player.maxHp)
  assert.equal(run.bossFight.projectiles.length, 0)
})

test('summon cadence advances the next armored volley and shared fire control chains to a second enemy', async () => {
  const { convertDefeat } = await import('../src/game/summons.ts')
  const run = createRun()
  run.spawnIn = run.eliteIn = run.attackIn = 100
  run.buildRanks['summon:cadence'] = 3
  run.buildRanks['summon:inheritance'] = 1
  run.powers.arc = 1
  convertDefeat(run.summons, run.player, 0, () => .9)
  const first = { x: 552, y: 230, hp: 100, maxHp: 100, speed: 0, kind: 'heavy' }
  const second = { ...first, x: 612, y: 252 }
  run.enemies.push(first, second)
  advanceRun(run, 1, idle)
  assert.ok(run.rounds.some(round => round.inherited), 'a shortened cycle fires before the normal two seconds')
  for (let frame = 0; frame < 15; frame++) advanceRun(run, .04, idle)
  assert.ok(second.hp < 100, 'the ally projectile chains past its first target')
})

test('magnet stays out of the draft and pulls XP from anywhere on the map while active', async () => {
  const { activateStation } = await import('../src/game/survival.ts')
  const run = createRun()
  run.build = 'primary'
  run.spawnIn = run.attackIn = 100
  assert.ok(!upgradeChoices(run, () => .99).includes('magnet'))
  const station = run.stations.find(station => station.kind === 'supply')
  Object.assign(run.player, { x: station.x, y: station.y })
  assert.equal(activateStation(run), station)
  Object.assign(run.player, { x: 400, y: 230 })

  const near = { x: 500, y: 230 }
  const far = { x: 1300, y: 230 }
  const core = { x: 1300, y: 260 }
  run.cells.push(near, far)
  run.powerDrops.push(core)
  advanceRun(run, .04, idle)
  assert.ok(near.x < 500)
  assert.ok(far.x < 1300)
  assert.equal(core.x, 1300)
  run.elapsed = 15
  const stoppedAt = far.x
  advanceRun(run, .04, idle)
  assert.equal(far.x, stoppedAt)
})

test('the camera follows early enough to keep more terrain visible beyond the moving unit', async () => {
  const { arena, cameraOrigin } = await import('../src/game/world.ts')
  assert.deepEqual(cameraOrigin({ x: 400, y: 230 }), { x: 0, y: 0 })
  const east = { x: 700, y: 400 }
  const view = cameraOrigin(east)
  assert.ok(view.x + arena.width - east.x >= 300)
  assert.ok(view.y + arena.height - east.y >= 170)
  const northWest = { x: -40, y: -40 }
  const otherView = cameraOrigin(northWest)
  assert.ok(northWest.x - otherView.x >= 300)
  assert.ok(northWest.y - otherView.y >= 170)
})

test('boss patterns change from stage to stage and every pattern appears somewhere', async () => {
  const { bossAttackTypes, bossProfiles } = await import('../src/game/bossAttacks.ts')
  const profiles = Object.values(bossProfiles)
  assert.deepEqual(bossProfiles.service.attacks, ['spread'])
  assert.ok(profiles.at(-1).attacks.length > profiles[0].attacks.length)
  for (const kind of Object.keys(bossAttackTypes)) {
    assert.ok(profiles.some(profile => profile.attacks.includes(kind)), kind)
  }
  assert.equal(new Set(profiles.map(profile => profile.attacks.join())).size, profiles.length, 'no two stages share a mix')
})

test('mortar shells land on three craters across the unit and hit once', async () => {
  const { advanceBossFight, bossAttackTypes, createBossFight, mortarSpots } = await import('../src/game/bossAttacks.ts')
  const profile = { health: 1, attacks: ['mortar'], pace: 1 }
  const boss = { x: 100, y: 230 }
  const spots = mortarSpots(boss, { x: 400, y: 230 })
  assert.equal(spots.length, 3)
  assert.deepEqual(spots.map(spot => Math.round(spot.x)), [400, 400, 400])
  assert.deepEqual(spots.map(spot => Math.round(spot.y)), [110, 230, 350])
  const fight = createBossFight()
  advanceBossFight(fight, profile, boss, { x: 400, y: 230 }, fight.next.mortar)
  const { delay, damage } = bossAttackTypes.mortar
  // The unit moved from the middle crater to the gap between two craters: safe.
  assert.equal(advanceBossFight(fight, profile, boss, { x: 400, y: 290 }, delay + .01), 0)

  const again = createBossFight()
  advanceBossFight(again, profile, boss, { x: 400, y: 230 }, again.next.mortar)
  assert.equal(advanceBossFight(again, profile, boss, { x: 400, y: 230 + bossAttackTypes.mortar.spacing }, delay + .01), damage)
  assert.equal(advanceBossFight(again, profile, boss, { x: 400, y: 230 }, .05), 0)
})

test('homing missiles turn towards the unit and cover stops them', async () => {
  const { advanceBossFight, bossAttackTypes, createBossFight } = await import('../src/game/bossAttacks.ts')
  const profile = { health: 1, attacks: ['homing'], pace: 1 }
  const boss = { x: 100, y: 230 }
  const fight = createBossFight()
  advanceBossFight(fight, profile, boss, { x: 400, y: 230 }, fight.next.homing)
  advanceBossFight(fight, profile, boss, { x: 400, y: 230 }, bossAttackTypes.homing.delay)
  assert.equal(fight.projectiles.length, bossAttackTypes.homing.count)
  const target = { x: 300, y: 420 }
  const bearing = shot => Math.abs(Math.atan2(target.y - shot.y, target.x - shot.x) - Math.atan2(shot.dy, shot.dx))
  const before = bearing(fight.projectiles[1])
  advanceBossFight(fight, profile, boss, target, .3)
  assert.ok(bearing(fight.projectiles[1]) < before, 'the middle missile steers towards the unit')
  advanceBossFight(fight, profile, boss, target, .05, undefined, () => true)
  assert.equal(fight.projectiles.length, 0)
})

test('the spiral keeps firing rotating arms for its whole duration', async () => {
  const { advanceBossFight, bossAttackTypes, createBossFight } = await import('../src/game/bossAttacks.ts')
  const profile = { health: 1, attacks: ['spiral'], pace: 1 }
  const { arms, delay, duration, interval } = bossAttackTypes.spiral
  const fight = createBossFight()
  const boss = { x: 100, y: 230 }
  const far = { x: 5000, y: 5000 }
  advanceBossFight(fight, profile, boss, far, fight.next.spiral)
  advanceBossFight(fight, profile, boss, far, delay)
  assert.equal(fight.projectiles.length, arms)
  const first = Math.atan2(fight.projectiles[0].dy, fight.projectiles[0].dx)
  for (let t = 0; t < duration + .1; t += .02) advanceBossFight(fight, profile, boss, far, .02)
  assert.equal(fight.projectiles.length, arms * (Math.floor(duration / interval + 1e-9) + 1))
  assert.equal(fight.strikes.length, 0)
  const last = fight.projectiles.at(-1)
  assert.notEqual(Math.round(Math.atan2(last.dy, last.dx) * 100), Math.round(first * 100))
})

test('later sectors give scouts, heavies and elites a second attack', async () => {
  const { prepareEnemySkill, resolveEnemySkill, quakeArms, skillUnlocks } = await import('../src/game/enemySkills.ts')
  const always = () => 0
  const ready = stage => {
    const run = createRun(stage)
    run.world.covers = []
    return run
  }

  // Scouts only take aim from their unlock sector, and the shot follows the aim line.
  const early = ready('cooling')
  const scout = { x: 250, y: 230, hp: 2, kind: 'scout', speed: 0 }
  prepareEnemySkill(early, scout, 150, always)
  assert.equal(scout.skill, undefined)
  const aimed = ready('reactor')
  assert.equal(aimed.sector, skillUnlocks.snipe)
  prepareEnemySkill(aimed, scout, 150, always)
  assert.equal(scout.skill?.kind, 'snipe')
  aimed.elapsed = scout.skill.firesAt
  assert.ok(resolveEnemySkill(aimed, scout, scout.skill) > 0)

  // Heavies alternate their slam with a cross quake; the diagonal stays clear.
  const run = ready('storage')
  assert.equal(run.sector, skillUnlocks.quake)
  const heavy = { x: 300, y: 230, hp: 6, kind: 'heavy', speed: 0, casts: 1 }
  prepareEnemySkill(run, heavy, 100)
  assert.equal(heavy.skill?.kind, 'quake')
  assert.equal(quakeArms(heavy.skill).length, 4)
  run.elapsed = heavy.skill.firesAt
  run.player.x = 370
  run.player.y = 300
  assert.equal(resolveEnemySkill(run, heavy, heavy.skill), 0)
  const second = { ...heavy, skill: undefined, skillReadyAt: 0, casts: 1 }
  run.player.x = 400
  run.player.y = 230
  prepareEnemySkill(run, second, 100)
  run.elapsed = second.skill.firesAt
  assert.ok(resolveEnemySkill(run, second, second.skill) > 0)

  // Elites alternate with a ring of three bolts; the middle is safe.
  const stormy = ready('relayDeck')
  const elite = { x: 250, y: 230, hp: 5, kind: 'elite', speed: 0, casts: 1 }
  prepareEnemySkill(stormy, elite, 150)
  assert.equal(elite.skill?.kind, 'storm')
  stormy.elapsed = elite.skill.firesAt
  assert.equal(resolveEnemySkill(stormy, elite, elite.skill), 0)
  const missed = { ...elite, skill: undefined, skillReadyAt: 0, casts: 1 }
  prepareEnemySkill(stormy, missed, 150)
  const [spot] = missed.skill.spots
  stormy.player.x = spot.x
  stormy.player.y = spot.y
  stormy.elapsed = missed.skill.firesAt
  assert.ok(resolveEnemySkill(stormy, missed, missed.skill) > 0)
})
