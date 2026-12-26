import assert from 'node:assert/strict'
import { test } from 'node:test'
import { advanceFrame, advanceRun, createRun } from '../src/game/survival.ts'
import { prepareEnemySkill } from '../src/game/enemySkills.ts'

const idle = { x: 0, y: 0 }
const scout = (x, y = 230) => ({ x, y, kind: 'scout', speed: 0, hp: 100, maxHp: 100 })

function quietRun(stage) {
  const run = createRun(stage)
  run.spawnIn = run.eliteIn = run.attackIn = 999
  return run
}

function shoot(run, pierce = 1) {
  run.rounds.push({ x: 414, y: 230, dx: 1, dy: 0, damage: 10, pierce, hits: [], reach: 180 })
  run.buildRanks['barrage:speed'] = 3
}

test('a fast round processes all contacts in flight order with and without the spatial grid', () => {
  for (const count of [1, 10]) {
    const run = quietRun()
    const targets = [scout(420), scout(435), scout(450)]
    run.enemies.push(...targets.slice().reverse(), ...Array.from({ length: 160 }, (_, i) => scout(600 + i, 60)))
    shoot(run)
    for (let i = 1; i < count; i++) run.rounds.push({ ...run.rounds[0], x: -200, hits: [] })
    advanceRun(run, .05, idle)
    assert.deepEqual(targets.map(t => t.hp), [90, 90, 100])
  }
})

test('splash kills do not consume an extra piercing hit or duplicate a reward', () => {
  const run = quietRun()
  const last = scout(452)
  run.enemies.push(scout(420), { ...scout(435), hp: .5 }, last)
  run.buildRanks['barrage:splash'] = 1
  shoot(run)
  advanceRun(run, .05, idle)
  assert.equal(run.kills, 1)
  assert.equal(last.hp, 89.2)
})

test('scouts retain their initial snipe eligibility even after leaving range', () => {
  const run = quietRun('reactor')
  const enemy = scout(550)
  let rolls = 0
  for (const gap of [230, 150, 99, 180, 150]) {
    prepareEnemySkill(run, enemy, gap, () => ++rolls === 1 ? .8 : 0)
  }
  assert.equal(rolls, 1)
  assert.equal(enemy.skill, undefined)
})

test('crowd damage and positions agree across slow, fast and uneven display frames', () => {
  function simulate(frames) {
    const run = quietRun()
    run.enemies = Array.from({ length: 28 }, (_, i) => ({
      ...scout(390 + i % 7 * 3, 225 + Math.floor(i / 7) * 3), speed: 68,
    }))
    for (const dt of frames) advanceFrame(run, dt, idle)
    assert.ok(run.player.hp < 100 && run.player.hp > 0)
    return [run.player.hp, run.enemies.map(e => [e.x, e.y])]
  }
  const reference = simulate(Array(60).fill(1 / 60))
  for (const fps of [10, 20, 30, 90, 120, 144]) {
    assert.deepEqual(simulate(Array(fps).fill(1 / fps)), reference)
  }
  assert.deepEqual(simulate(Array(20).fill([.012, .038]).flat()), reference)
})

test('attack cooldown carries fractions but never accumulates shots without a target', () => {
  for (const fps of [20, 30, 60, 120]) {
    const run = quietRun()
    run.attackIn = 0
    for (let i = 0; i < 2 * fps; i++) advanceRun(run, 1 / fps, idle)
    run.enemies.push(scout(500))
    for (let i = 0; i < 18 * fps; i++) advanceRun(run, 1 / fps, idle)
    assert.equal(run.shots, 27)
  }
})

test('a long frame stops at a draft or a sector boundary without spending the new countdown', () => {
  const run = quietRun()
  run.xp = run.goal
  advanceFrame(run, .2, idle)
  assert.equal(run.phase, 'upgrade')
  assert.equal(run.elapsed, 1 / 60)
  assert.equal(run.frameRemainder, 0)
  const next = quietRun()
  next.elapsed = 45
  next.bossSpawned = next.bossDown = true
  advanceFrame(next, .2, idle)
  assert.equal(next.sector, 1)
  assert.equal(next.loadingRemaining, 1)
  assert.equal(next.frameRemainder, 0)
  for (let i = 0; i < 60; i++) advanceFrame(next, 1 / 60, idle)
  assert.equal(next.sector, 2)
  assert.equal(next.entryRemaining, 3)
  assert.equal(next.frameRemainder, 0)
})

test('high refresh displays only repaint after a simulation step', () => {
  for (const fps of [20, 60, 90, 120, 144]) {
    const run = quietRun()
    let paints = 0
    for (let i = 0; i < fps; i++) {
      if (advanceFrame(run, 1 / fps, idle)) paints++
    }
    assert.equal(paints, Math.min(fps, 60))
    assert.ok(Math.abs(run.elapsed - 1) < 1e-9)
    run.phase = 'upgrade'
    assert.equal(advanceFrame(run, 1 / fps, idle), false)
  }
})

test('rounded 60 Hz timestamps paint evenly without borrowing time indefinitely', () => {
  const run = quietRun()
  for (let i = 1; i <= 600; i++) {
    const ms = Math.round(i * 1000 / 60) - Math.round((i - 1) * 1000 / 60)
    assert.equal(advanceFrame(run, ms / 1000, idle), true)
  }
  assert.ok(Math.abs(run.elapsed - 10) < 1e-9)
  for (let i = 0; i < 250; i++) advanceFrame(run, .016, idle)
  assert.ok(Math.abs(run.elapsed - 14) < 1e-9)
})
