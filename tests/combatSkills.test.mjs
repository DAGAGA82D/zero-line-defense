import assert from 'node:assert/strict'
import { test } from 'node:test'
import { activateStation, advanceRun, chooseBuildBuff, choosePower, createRun, upgradeChoices } from '../src/game/survival.ts'

const idle = { x: 0, y: 0 }

function scenario(...cards) {
  const run = createRun()
  run.spawnIn = run.eliteIn = 100
  for (const id of cards) {
    run.offeredUpgrades = [id]
    run.phase = 'upgrade'
    run.xp = run.goal
    chooseBuildBuff(run, id)
  }
  return run
}

function foe(kind, x) {
  return { kind, x, y: 230, hp: 100, maxHp: 100, speed: 0 }
}

function equipCore(run, id) {
  run.pendingCores = 1
  run.phase = 'power'
  choosePower(run, id)
}

test('every third draft offers a second path and duplicate ranks do not unlock a specialty', () => {
  const run = scenario('primary:damage', 'primary:damage')
  for (const roll of [.01, .99]) {
    const choices = upgradeChoices(run, () => roll)
    assert.equal(new Set(choices).size, 3)
    assert.ok(choices.some(id => id.startsWith('primary:')))
    assert.ok(choices.some(id => !id.startsWith('primary:')))
  }
  assert.equal(scenario('primary:damage', 'primary:range', 'primary:range').specialties.size, 0)
})

test('a second consecutive primary shot pierces and the specialty survives a sector change', () => {
  const run = scenario('primary:damage', 'primary:rate', 'primary:range')
  const first = foe('scout', 480)
  const second = foe('scout', 560)
  run.enemies.push(first, second)
  advanceRun(run, .04, idle)
  assert.equal(second.hp, 100)
  run.attackIn = 0
  advanceRun(run, .04, idle)
  assert.equal(first.hp, 94)
  assert.equal(second.hp, 96)
  run.bossSpawned = run.bossDown = true
  run.elapsed = 45
  advanceRun(run, .04, idle)
  advanceRun(run, 1, idle)
  assert.equal(run.sector, 2)
  assert.ok(run.specialties.has('primary'))
  assert.equal(run.focusTarget, null)
})

test('only the central barrage round returns once, toward the current position', () => {
  const run = scenario('barrage:count', 'barrage:speed', 'barrage:damage')
  run.enemies.push(foe('scout', 510))
  advanceRun(run, .04, idle)
  run.enemies = []
  run.player.y += 50
  for (let i = 0; i < 8; i++) advanceRun(run, .04, idle)
  assert.equal(run.rounds.length, 1)
  assert.ok(run.rounds[0].dx < 0 && run.rounds[0].dy > 0)
  for (let i = 0; i < 10; i++) advanceRun(run, .04, idle)
  assert.equal(run.rounds.length, 0)
})

test('an isolated target takes the first arc once, even with a return arc synergy', () => {
  const run = scenario('arc:lead', 'arc:jumps', 'arc:reach', 'primary:range')
  const target = foe('boss', 510)
  run.enemies.push(target)
  advanceRun(run, .04, idle)
  assert.equal(target.hp, 93)
})

test('aftershock waits at the original position and freezes during a draft', () => {
  const run = scenario('nova:radius', 'nova:damage', 'nova:cooldown')
  run.attackIn = 10
  const target = foe('scout', 450)
  run.enemies.push(target)
  advanceRun(run, .04, idle)
  assert.equal(target.hp, 92)
  run.phase = 'upgrade'
  advanceRun(run, 1, idle)
  assert.equal(target.hp, 92)
  run.phase = 'playing'
  run.player.x = 180
  for (let i = 0; i < 16; i++) advanceRun(run, .04, idle)
  assert.equal(target.hp, 86.8)
  assert.equal(run.aftershock, null)
})

test('shield break cancels a pending strike and applies EMP', () => {
  const run = scenario('shield:capacity', 'shield:speed', 'shield:armor')
  run.attackIn = 10
  const caster = foe('elite', 555)
  run.enemies.push(caster, foe('scout', 400))
  run.shield = .1
  advanceRun(run, .04, idle)
  assert.ok(!run.cues.has('warning'))
  assert.equal(caster.skill, undefined)
  assert.equal(run.empUntil, 1.24)
})

test('full squad salvage repairs only the weakest vehicle and respects cooldown', () => {
  const run = scenario('summon:hull', 'summon:cadence', 'summon:reach')
  const kill = () => {
    run.enemies = [{ ...foe('scout', 480), hp: .1 }]
    run.attackIn = 0
    advanceRun(run, .01, idle)
  }
  for (let i = 0; i < 6; i++) kill()
  assert.ok(!run.cues.has('summon'))
  const unit = run.summons.units[0]
  unit.hp = unit.maxHp / 2
  kill()
  kill()
  assert.equal(run.summons.units.length, 6)
  assert.equal(unit.hp, unit.maxHp * .75)
})

for (const [kind, x, damage] of [['runner', 530, 10], ['heavy', 460, 14], ['elite', 580, 9]]) {
  test(kind + ' warns, locks position, hits once and can be dodged', () => {
    for (const dodge of [false, true]) {
      const run = scenario()
      run.attackIn = 10
      const enemy = foe(kind, x)
      run.enemies.push(enemy)
      advanceRun(run, .04, idle)
      assert.deepEqual([...run.cues], [])
      const fireTime = enemy.skill.firesAt
      const direction = dodge ? { x: 0, y: 1 } : idle
      while (run.elapsed < fireTime) {
        assert.equal(run.player.hp, 100)
        advanceRun(run, .04, direction)
      }
      assert.deepEqual([...run.cues], dodge ? [] : ['hit'])
      run.cues.clear()
      advanceRun(run, .04, idle)
      assert.equal(run.cues.size, 0)
      assert.equal(run.player.hp, dodge ? 100 : 100 - damage)
    }
  })
}

test('one warning at a time, EMP interruption and no delayed damage after a kill', () => {
  const run = scenario()
  const emp = run.stations.find(station => station.kind === 'emp')
  Object.assign(emp, { x: 400, y: 230 })
  run.attackIn = 10
  run.enemies.push(foe('runner', 530), foe('elite', 580))
  advanceRun(run, .04, idle)
  assert.equal(run.enemies.filter(enemy => enemy.skill).length, 1)
  activateStation(run, emp)
  assert.ok(run.enemies.every(enemy => !enemy.skill))
  const next = scenario()
  next.enemies.push({ ...foe('elite', 490), hp: 2 })
  for (let i = 0; i < 35; i++) advanceRun(next, .04, idle)
  assert.equal(next.kills, 1)
  assert.equal(next.player.hp, 100)
})

test('primary follow-ups wait for combat time, switch after a kill and never multiply the shot counter', () => {
  const run = scenario('primary:rate')
  const front = { ...foe('scout', 445), hp: 3 }
  const side = { ...foe('scout', 400), y: 300 }
  const behind = foe('scout', 580)
  run.enemies.push(front, side, behind)
  advanceRun(run, .04, idle)
  assert.equal(front.hp, 2)
  run.phase = 'upgrade'
  advanceRun(run, 2, idle)
  assert.equal(front.hp, 2)
  run.phase = 'playing'
  for (let i = 0; i < 5; i++) advanceRun(run, .04, idle)
  assert.equal(front.hp, 0)
  assert.equal(behind.hp, 98)
  assert.equal(side.hp, 98)
  assert.equal(run.shots, 1)
  advanceRun(run, .2, idle)
  assert.equal(side.hp, 98)
})

test('primary follow-ups never hit a target that moved out of range', () => {
  const run = scenario('primary:rate')
  const enemy = foe('scout', 450)
  run.enemies.push(enemy)
  advanceRun(run, .04, idle)
  enemy.x = 620
  advanceRun(run, .2, idle)
  assert.equal(enemy.hp, 99)
})

test('a shortened attack interval does not erase the previous pair of follow-ups', () => {
  const run = scenario('primary:rate')
  const target = foe('scout', 480)
  run.enemies.push(target)
  advanceRun(run, .04, idle)
  run.attackIn = 0
  advanceRun(run, .04, idle)
  assert.equal(target.hp, 98)
  for (let i = 0; i < 6; i++) advanceRun(run, .04, idle)
  assert.equal(target.hp, 90)
  assert.equal(run.shots, 2)
})

test('primary core boosts the follow-up and repairs only for a direct follow-up kill', () => {
  const run = scenario('primary:rate')
  equipCore(run, 'primary')
  run.player.hp = 80
  run.enemies.push({ ...foe('scout', 450), hp: 4 }, { ...foe('scout', 570), hp: 3 })
  advanceRun(run, .04, idle)
  advanceRun(run, .09, idle)
  assert.equal(run.kills, 2)
  assert.equal(run.player.hp, 80.4)
})

test('high-rank primary recovery caps at 1.5 per direct kill and never overheals', () => {
  const run = scenario('primary:rate')
  for (let i = 0; i < 5; i++) equipCore(run, 'primary')
  run.player.hp = 98
  run.enemies.push({ ...foe('scout', 450), hp: 6 }, { ...foe('scout', 400), y: 290, hp: 6 })
  advanceRun(run, .04, idle)
  advanceRun(run, .09, idle)
  assert.equal(run.player.hp, 99.5)
  advanceRun(run, .09, idle)
  assert.equal(run.player.hp, 100)
})

test('barrage main pierces one extra target and its core splits fire across two other directions', () => {
  const run = scenario('barrage:damage')
  equipCore(run, 'barrage')
  run.enemies.push(foe('scout', 450), foe('scout', 300), { ...foe('scout', 400), y: 340 })
  advanceRun(run, .04, idle)
  assert.equal(run.rounds[0].pierce, 1)
  assert.equal(run.rounds.filter(round => round.dx < -.99).length, 1)
  assert.equal(run.rounds.filter(round => round.dy > .99).length, 1)
  assert.equal(run.rounds.filter(round => round.conductive || round.returnable).length, 0)
})

test('barrage core boosts player rounds and repairs only for direct hits, not allied rounds or fragments', () => {
  const run = scenario('barrage:damage')
  equipCore(run, 'barrage')
  run.player.hp = 80
  run.enemies.push({ ...foe('scout', 480), hp: 4 })
  advanceRun(run, .04, idle)
  assert.ok(Math.abs(run.rounds[0].damage - 3.27) < 1e-6)
  for (let i = 0; i < 5; i++) advanceRun(run, .04, idle)
  assert.equal(run.player.hp, 80.4)
  for (const flag of ['fragment', 'inherited']) {
    run.enemies.push({ ...foe('scout', 450), hp: 1 })
    run.rounds = [{ x: 440, y: 230, dx: 1, dy: 0, damage: 3, reach: 60, pierce: 0, hits: [], [flag]: true }]
    advanceRun(run, .04, idle)
  }
  assert.equal(run.kills, 3)
  assert.equal(run.player.hp, 80.4)
})

test('arc main reaches one more distinct enemy without re-hitting the first target', () => {
  const run = scenario('arc:reach')
  const line = [460, 550, 640, 730, 820].map(x => foe('scout', x))
  run.enemies.push(...line)
  advanceRun(run, .04, idle)
  assert.deepEqual(line.map(e => e.hp), [99, 96, 96, 96, 100])
})

test('nova main covers a wider circle and each shot advances the next pulse', () => {
  const run = scenario('nova:damage')
  const edge = foe('scout', 520)
  run.enemies.push(edge)
  advanceRun(run, .04, idle)
  assert.equal(edge.hp, 91)
  assert.ok(run.novaIn <= 2.5)
  const cooldown = run.novaIn
  edge.x = 475
  run.attackIn = 0
  advanceRun(run, .04, idle)
  assert.ok(Math.abs(run.novaIn - (cooldown - .04 - .35)) < 1e-6)
})

test('shield main pulses every other shot, scaling with remaining shield and losing one beam when broken', () => {
  const run = scenario('shield:capacity')
  const line = [450, 470, 490].map(x => foe('scout', x))
  run.enemies.push(...line)
  advanceRun(run, .04, idle)
  assert.deepEqual(line.map(e => e.hp), [94.1, 95.1, 100])
  run.attackIn = 0
  advanceRun(run, .04, idle)
  assert.deepEqual(line.map(e => e.hp), [93.1, 95.1, 100])
  run.shield = 0
  run.attackIn = 0
  advanceRun(run, .04, idle)
  assert.deepEqual(line.map(e => e.hp), [89.1, 95.1, 100])
  assert.equal(run.shield, 0)
})

test('summon main gets no extra main perks from the other five paths', () => {
  const run = scenario('summon:damage', 'primary:rate', 'arc:reach', 'barrage:damage', 'nova:damage', 'shield:capacity')
  const line = [520, 600, 680, 760].map(x => foe('scout', x))
  run.enemies.push(...line)
  advanceRun(run, .04, idle)
  assert.equal(run.build, 'summon')
  assert.equal(run.rounds[0].pierce, 0)
  assert.equal(run.wave, null)
  assert.equal(run.beam.arcs.length, 2)
  assert.equal(line[0].hp, 97)
  assert.equal(line[3].hp, 100)
  assert.equal(run.shield, 38)
  equipCore(run, 'primary')
  equipCore(run, 'barrage')
  run.player.hp = 80
  run.enemies = [{ ...foe('scout', 450), hp: 1 }]
  run.rounds = [{ x: 440, y: 230, dx: 1, dy: 0, damage: 3, reach: 60, pierce: 0, hits: [] }]
  advanceRun(run, .04, idle)
  assert.equal(run.player.hp, 80)
})

test('boss attacks retain their visual windup and fire silently when dodged', async () => {
  const { bossAttackTypes, createBossFight } = await import('../src/game/bossAttacks.ts')
  for (const kind of Object.keys(bossAttackTypes)) {
    const run = scenario()
    run.attackIn = 10
    run.bossSpawned = true
    run.enemies.push(foe('boss', 100))
    run.bossFight = createBossFight()
    run.bossFight.strikes.push({ kind, x: 100, y: 230, angle: Math.PI,
      firesAt: .06, hit: false, spots: [{ x: 100, y: 230 }] })
    advanceRun(run, .04, idle)
    assert.equal(run.bossFight.strikes.length, 1)
    advanceRun(run, .04, idle)
    assert.deepEqual([...run.cues], [], kind)
  }
})
