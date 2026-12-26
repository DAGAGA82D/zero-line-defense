import type { Enemy, Point, Run } from './survival.ts'
import { crossesCover } from './world.ts'

export const enemySkills = {
  runner: { name: '裂爪突進', delay: .75, radius: 18, damage: 10, tint: '#ffb057' },
  heavy: { name: '震地', delay: .95, radius: 84, damage: 14, tint: '#ff735f' },
  elite: { name: '定點落雷', delay: 1.1, radius: 52, damage: 9, tint: '#ff729f' },
  // Later-stage alternates: scouts take aim, heavies crack the floor in a cross, elites ring the unit with bolts.
  snipe: { name: '瞄準射擊', delay: .85, radius: 9, damage: 7, tint: '#ff8ea1', reach: 260 },
  quake: { name: '十字裂地', delay: 1.05, radius: 14, damage: 13, tint: '#ff9a4a', reach: 150 },
  storm: { name: '落雷陣', delay: 1.25, radius: 34, damage: 9, tint: '#ff5fb4', spacing: 64 },
} as const

// The sector from which each alternate joins the enemy's moves.
export const skillUnlocks = { snipe: 3, storm: 4, quake: 5 } as const

export type EnemySkillKind = keyof typeof enemySkills

export type EnemySkill = {
  kind: EnemySkillKind
  from: Point
  to: Point
  angle: number
  firesAt: number
  resolved: boolean
  spots?: Point[]
}

// Three bolts around the unit: the middle of the triangle stays safe.
export function stormSpots(center: Point, angle: number): Point[] {
  const { spacing } = enemySkills.storm
  return [0, 1, 2].map(index => {
    const turn = angle + index * Math.PI * 2 / 3
    return { x: center.x + Math.cos(turn) * spacing, y: center.y + Math.sin(turn) * spacing }
  })
}

function plan(run: Run, enemy: Enemy, gap: number, random: () => number): Omit<EnemySkill, 'firesAt' | 'resolved'> | null {
  const from = { x: enemy.x, y: enemy.y }
  const player = { x: run.player.x, y: run.player.y }
  const angle = Math.atan2(player.y - from.y, player.x - from.x)
  const alternate = (enemy.casts ?? 0) % 2 === 1
  const ahead = (reach: number) => ({ x: from.x + Math.cos(angle) * reach, y: from.y + Math.sin(angle) * reach })

  if (enemy.kind === 'scout') {
    // Scouts are numerous, so only some of them take the shot.
    if (run.sector < skillUnlocks.snipe || gap < 100 || gap > 220) return null
    // Roll once per scout, even when it leaves and re-enters aiming range.
    enemy.canSnipe ??= random() < .35
    if (!enemy.canSnipe) return null
    if (crossesCover(run.world.covers, from, player, 6)) return null
    return { kind: 'snipe', from, to: ahead(enemySkills.snipe.reach), angle }
  }
  if (enemy.kind === 'runner') {
    if (gap < 80 || gap > 180) return null
    const to = ahead(210)
    if (crossesCover(run.world.covers, from, to, 14)) return null
    return { kind: 'runner', from, to, angle }
  }
  if (enemy.kind === 'heavy') {
    if (alternate && run.sector >= skillUnlocks.quake && gap <= 130) return { kind: 'quake', from, to: from, angle }
    return gap <= 72 ? { kind: 'heavy', from, to: from, angle } : null
  }
  if (enemy.kind === 'elite') {
    if (alternate && run.sector >= skillUnlocks.storm) return { kind: 'storm', from, to: player, angle, spots: stormSpots(player, angle) }
    return { kind: 'elite', from, to: player, angle }
  }
  return null
}

export function prepareEnemySkill(run: Run, enemy: Enemy, gap: number, random = Math.random) {
  if (enemy.kind === 'boss' || gap > 225 || run.elapsed < (enemy.skillReadyAt ?? 0)) return
  const skill = plan(run, enemy, gap, random)
  if (!skill) return

  const firesAt = run.elapsed + enemySkills[skill.kind].delay
  enemy.skill = { ...skill, firesAt, resolved: false }
  enemy.skillReadyAt = firesAt + 4
  enemy.casts = (enemy.casts ?? 0) + 1
  // Keep a gap between warnings even when hundreds of enemies are in range.
  run.nextSkillAt = firesAt + Math.max(.55, 1.8 - run.sector * .14)
}

// Distance from a point to the segment from → to, in the segment's frame.
function laneGap(point: Point, from: Point, to: Point) {
  const dx = to.x - from.x
  const dy = to.y - from.y
  const x = point.x - from.x
  const y = point.y - from.y
  const along = Math.max(0, Math.min(1, (x * dx + y * dy) / (dx * dx + dy * dy)))
  return Math.hypot(x - along * dx, y - along * dy)
}

export function quakeArms(skill: Pick<EnemySkill, 'from' | 'angle'>) {
  const { reach } = enemySkills.quake
  return [0, 1, 2, 3].map(index => {
    const turn = skill.angle + index * Math.PI / 2
    return { x: skill.from.x + Math.cos(turn) * reach, y: skill.from.y + Math.sin(turn) * reach }
  })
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
  const player = run.player
  let gap: number
  if (kind === 'runner') {
    enemy.x = to.x
    enemy.y = to.y
    gap = laneGap(player, from, to)
  } else if (kind === 'snipe') {
    gap = laneGap(player, from, to)
  } else if (kind === 'quake') {
    gap = Math.min(...quakeArms(skill).map(end => laneGap(player, from, end)))
  } else if (kind === 'storm') {
    gap = Math.min(...skill.spots!.map(spot => Math.hypot(player.x - spot.x, player.y - spot.y)))
  } else {
    gap = Math.hypot(player.x - to.x, player.y - to.y)
  }
  return gap <= radius ? damage + run.sector - 1 : 0
}
