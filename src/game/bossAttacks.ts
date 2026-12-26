import type { Point, StageId } from './survival.ts'

export const bossAttackTypes = {
  spread: { name: '扇形彈幕', tint: '#ffad78', cooldown: 3.15, delay: .65, damage: 12, count: 5, speed: 236 },
  ring: { name: '環形脈衝', tint: '#81edff', cooldown: 4.45, delay: .8, damage: 10, count: 16, speed: 174 },
  laser: { name: '封鎖雷射', tint: '#ff86cc', cooldown: 5.5, delay: 1.05, damage: 25 },
  // Rotating arms of slow rounds; the gaps between arms are the way through.
  spiral: { name: '螺旋彈幕', tint: '#ffd36b', cooldown: 6.4, delay: .75, damage: 8, arms: 3, duration: 1.6, interval: .14, turn: 2.2, speed: 142 },
  // Slow missiles that curve towards the unit; cover or a sharp turn shakes them off.
  homing: { name: '追蹤飛彈', tint: '#9dff8a', cooldown: 5.9, delay: .6, damage: 11, count: 3, speed: 118, turn: 1.7, life: 4.2 },
  // Three marked craters across the unit's position, all landing at once.
  mortar: { name: '迫擊落點', tint: '#ff7a6a', cooldown: 5.2, delay: 1.2, damage: 14, radius: 40, spacing: 120 },
} as const satisfies Record<string, { name: string; tint: string; cooldown: number; delay: number; damage: number; [extra: string]: unknown }>

export type BossAttack = keyof typeof bossAttackTypes
export type BossProfile = { health: number; attacks: readonly BossAttack[]; pace: number }

// Each stage gets its own mix, so later bosses don't just repeat the first one faster.
export const bossProfiles: Record<StageId, BossProfile> = {
  service: { health: 48, attacks: ['spread'], pace: 1.2 },
  cooling: { health: 78, attacks: ['spread', 'mortar'], pace: 1.12 },
  reactor: { health: 128, attacks: ['spread', 'homing'], pace: 1 },
  relayDeck: { health: 171, attacks: ['spread', 'ring'], pace: 1 },
  storage: { health: 225, attacks: ['ring', 'mortar', 'homing'], pace: .95 },
  turbine: { health: 290, attacks: ['spread', 'spiral'], pace: .91 },
  battery: { health: 345, attacks: ['spread', 'ring', 'laser'], pace: .91 },
  switchyard: { health: 410, attacks: ['spiral', 'laser', 'homing'], pace: .86 },
  control: { health: 480, attacks: ['ring', 'spiral', 'mortar', 'laser'], pace: .81 },
  command: { health: 560, attacks: ['spread', 'spiral', 'homing', 'mortar', 'laser'], pace: .76 },
}

export const laserReach = 940
export const laserWidth = 28
const laserDuration = .85
const blastDuration = .35
const projectileRadius = 4.5

type Strike = Point & { kind: BossAttack; angle: number; firesAt: number; hit: boolean; emitted?: number; spots?: Point[] }
export type ProjectileKind = 'spread' | 'ring' | 'spiral' | 'homing'
type Projectile = Point & { kind: ProjectileKind; dx: number; dy: number; life: number }

export function createBossFight() {
  return {
    elapsed: 0,
    next: { spread: 1.05, ring: 1.8, laser: 2.5, spiral: 2.2, homing: 1.6, mortar: 2.8 } as Record<BossAttack, number>,
    strikes: [] as Strike[],
    projectiles: [] as Projectile[],
  }
}

export type BossFight = ReturnType<typeof createBossFight>

export function projectileAngle(kind: 'spread' | 'ring', center: number, index: number) {
  return kind === 'ring' ? center + index * Math.PI * 2 / bossAttackTypes.ring.count : center + (index - 2) * .235
}

export function homingAngle(center: number, index: number) {
  return center + (index - (bossAttackTypes.homing.count - 1) / 2) * .55
}

export function spiralAngle(strike: { angle: number }, volley: number, arm: number) {
  const { arms, interval, turn } = bossAttackTypes.spiral
  return strike.angle + volley * interval * turn + arm * Math.PI * 2 / arms
}

// Three craters: one on the unit, two either side across the boss's line of fire.
export function mortarSpots(origin: Point, player: Point): Point[] {
  const angle = Math.atan2(player.y - origin.y, player.x - origin.x) + Math.PI / 2
  const { spacing } = bossAttackTypes.mortar
  return [-1, 0, 1].map(side => ({ x: player.x + Math.cos(angle) * spacing * side, y: player.y + Math.sin(angle) * spacing * side }))
}

function launch(fight: BossFight, from: Point, kind: ProjectileKind, angle: number, speed: number, life = 4.5) {
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  fight.projectiles.push({ x: from.x + cos * 24, y: from.y + sin * 24, kind, dx: cos * speed, dy: sin * speed, life })
}

export function advanceBossFight(fight: BossFight, profile: BossProfile, origin: Point, player: Point, dt: number,
  reflect?: (shot: Projectile, damage: number) => boolean,
  obstructed?: (from: Point, to: Point, radius: number) => boolean) {
  fight.elapsed += dt
  for (const kind of profile.attacks) {
    if (fight.elapsed < fight.next[kind]) continue
    const spec = bossAttackTypes[kind]
    const angle = Math.atan2(player.y - origin.y, player.x - origin.x)
    fight.strikes.push({ x: origin.x, y: origin.y, kind, angle, firesAt: fight.elapsed + spec.delay, hit: false,
      spots: kind === 'mortar' ? mortarSpots(origin, player) : undefined })
    fight.next[kind] += spec.cooldown * profile.pace
  }

  let damage = 0
  for (let index = fight.strikes.length - 1; index >= 0; index--) {
    const strike = fight.strikes[index]!
    const age = fight.elapsed - strike.firesAt
    if (age < 0) continue

    if (strike.kind === 'laser') {
      if (age >= laserDuration) {
        fight.strikes.splice(index, 1)
        continue
      }
      const dx = player.x - strike.x
      const dy = player.y - strike.y
      const cos = Math.cos(strike.angle)
      const sin = Math.sin(strike.angle)
      const distance = dx * cos + dy * sin
      const offset = Math.abs(dx * sin - dy * cos)
      if (!strike.hit && distance >= 0 && distance <= laserReach && offset <= laserWidth / 2 + 8) {
        damage += bossAttackTypes.laser.damage
        strike.hit = true
      }
      continue
    }

    if (strike.kind === 'mortar') {
      if (!strike.hit) {
        strike.hit = true
        const { radius } = bossAttackTypes.mortar
        if (strike.spots!.some(spot => Math.hypot(player.x - spot.x, player.y - spot.y) <= radius + 8)) {
          damage += bossAttackTypes.mortar.damage
        }
      }
      if (age >= blastDuration) fight.strikes.splice(index, 1)
      continue
    }

    if (strike.kind === 'spiral') {
      // The spiral keeps turning from the boss's current position for its whole duration.
      const { arms, duration, interval, speed } = bossAttackTypes.spiral
      while ((strike.emitted ?? 0) * interval <= Math.min(age, duration)) {
        const volley = strike.emitted ?? 0
        for (let arm = 0; arm < arms; arm++) launch(fight, origin, 'spiral', spiralAngle(strike, volley, arm), speed)
        strike.emitted = volley + 1
      }
      if (age >= duration) fight.strikes.splice(index, 1)
      continue
    }

    if (strike.kind === 'homing') {
      const { count, speed, life } = bossAttackTypes.homing
      for (let shot = 0; shot < count; shot++) launch(fight, strike, 'homing', homingAngle(strike.angle, shot), speed, life)
      fight.strikes.splice(index, 1)
      continue
    }

    const { count, speed } = bossAttackTypes[strike.kind]
    for (let shot = 0; shot < count; shot++) launch(fight, strike, strike.kind, projectileAngle(strike.kind, strike.angle, shot), speed)
    fight.strikes.splice(index, 1)
  }

  for (let index = fight.projectiles.length - 1; index >= 0; index--) {
    const shot = fight.projectiles[index]!
    if (shot.kind === 'homing') {
      // Turn towards the unit at a limited rate, keeping the missile's speed.
      const { speed, turn } = bossAttackTypes.homing
      const heading = Math.atan2(shot.dy, shot.dx)
      const wanted = Math.atan2(player.y - shot.y, player.x - shot.x)
      const delta = Math.atan2(Math.sin(wanted - heading), Math.cos(wanted - heading))
      const next = heading + Math.max(-turn * dt, Math.min(turn * dt, delta))
      shot.dx = Math.cos(next) * speed
      shot.dy = Math.sin(next) * speed
    }
    const next = { x: shot.x + shot.dx * dt, y: shot.y + shot.dy * dt }
    if (obstructed?.(shot, next, projectileRadius)) {
      fight.projectiles.splice(index, 1)
      continue
    }
    Object.assign(shot, next)
    shot.life -= dt
    if (Math.hypot(shot.x - player.x, shot.y - player.y) <= projectileRadius + 10) {
      const impact = bossAttackTypes[shot.kind].damage
      if (!reflect?.(shot, impact)) damage += impact
      fight.projectiles.splice(index, 1)
    } else if (shot.life <= 0) {
      fight.projectiles.splice(index, 1)
    }
  }
  return damage
}
