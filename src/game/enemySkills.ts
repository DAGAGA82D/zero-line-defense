import type { Enemy, Point, Run } from './survival.ts'
import { crossesCover } from './world.ts'

export const enemySkills = {
  runner: { name: '裂爪突進', delay: .75, radius: 18, damage: 10, tint: '#ffb057' },
  heavy: { name: '震地', delay: .95, radius: 84, damage: 14, tint: '#ff735f' },
  elite: { name: '定點落雷', delay: 1.1, radius: 52, damage: 9, tint: '#ff729f' },
} as const

export type EnemySkill = {
  kind: keyof typeof enemySkills
  from: Point
  to: Point
  firesAt: number
  resolved: boolean
}

export function prepareEnemySkill(run: Run, enemy: Enemy, gap: number) {
  const { kind } = enemy
  if (kind === 'scout' || kind === 'boss' || gap > 225 || run.elapsed < (enemy.skillReadyAt ?? 0)) return
  const from = { x: enemy.x, y: enemy.y }
  let to = { x: run.player.x, y: run.player.y }
  if (kind === 'runner') {
    if (gap < 80 || gap > 180) return
    const scale = 210 / gap
    to = { x: from.x + (to.x - from.x) * scale, y: from.y + (to.y - from.y) * scale }
    if (crossesCover(run.world.covers, from, to, 14)) return
  }
  if (kind === 'heavy') {
    if (gap > 72) return
    to = from
  }

  const firesAt = run.elapsed + enemySkills[kind].delay
  enemy.skill = { kind, from, to, firesAt, resolved: false }
  enemy.skillReadyAt = firesAt + 4
  // Keep a gap between warnings even when hundreds of enemies are in range.
  run.nextSkillAt = firesAt + Math.max(.55, 1.8 - run.sector * .14)
  run.cues.add('warning')
}

export function resolveEnemySkill(run: Run, enemy: Enemy, skill: EnemySkill) {
  const { kind, from, to, firesAt } = skill
  if (run.elapsed < firesAt) return 0
  if (skill.resolved) {
    if (run.elapsed >= firesAt + .42) enemy.skill = undefined
    return 0
  }
  skill.resolved = true
  const { radius, damage } = enemySkills[kind]
  let gap = Math.hypot(run.player.x - to.x, run.player.y - to.y)
  if (kind === 'runner') {
    enemy.x = to.x
    enemy.y = to.y
    const dx = to.x - from.x
    const dy = to.y - from.y
    const x = run.player.x - from.x
    const y = run.player.y - from.y
    const along = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy)))
    gap = Math.hypot(x - along * dx, y - along * dy)
  }
  run.cues.add(kind === 'heavy' ? 'bomb' : 'arc')
  return gap <= radius ? damage + run.sector - 1 : 0
}
