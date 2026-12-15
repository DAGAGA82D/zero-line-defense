import type { Point, StageId } from './survival.ts'

export const bossAttackTypes = {
  spread: { name: '扇形彈幕', tint: '#ffad78', cooldown: 3.15, delay: .65, damage: 12, count: 5, speed: 236 },
  ring: { name: '環形脈衝', tint: '#81edff', cooldown: 4.45, delay: .8, damage: 10, count: 16, speed: 174 },
  laser: { name: '封鎖雷射', tint: '#ff86cc', cooldown: 5.5, delay: 1.05, damage: 25 },
} as const

export type BossAttack = keyof typeof bossAttackTypes
export type BossProfile = { health: number; attacks: readonly BossAttack[]; pace: number }

const spread = ['spread'] as const
const crossfire = ['spread', 'ring'] as const
const lockdown = ['spread', 'ring', 'laser'] as const

export const bossProfiles: Record<StageId, BossProfile> = {
  service: { health: 48, attacks: spread, pace: 1.2 },
  cooling: { health: 78, attacks: spread, pace: 1.12 },
  reactor: { health: 128, attacks: spread, pace: 1 },
  relayDeck: { health: 171, attacks: crossfire, pace: 1 },
  storage: { health: 225, attacks: crossfire, pace: .95 },
  turbine: { health: 290, attacks: crossfire, pace: .91 },
  battery: { health: 345, attacks: lockdown, pace: .91 },
  switchyard: { health: 410, attacks: lockdown, pace: .86 },
  control: { health: 480, attacks: lockdown, pace: .81 },
  command: { health: 560, attacks: lockdown, pace: .76 },
}

export const laserReach = 940
export const laserWidth = 28
const laserDuration = .85
const projectileRadius = 4.5

type Strike = Point & { kind: BossAttack; angle: number; firesAt: number; hit: boolean; sounded?: boolean }
type Projectile = Point & { kind: 'spread' | 'ring'; dx: number; dy: number; life: number }

export function createBossFight() {
  return {
    elapsed: 0,
    next: { spread: 1.05, ring: 1.8, laser: 2.5 },
    strikes: [] as Strike[],
    projectiles: [] as Projectile[],
  }
}

export type BossFight = ReturnType<typeof createBossFight>

export function projectileAngle(kind: 'spread' | 'ring', center: number, index: number) {
  return kind === 'ring' ? center + index * Math.PI * 2 / bossAttackTypes.ring.count : center + (index - 2) * .235
}

export function advanceBossFight(fight: BossFight, profile: BossProfile, origin: Point, player: Point, dt: number,
  reflect?: (shot: Projectile, damage: number) => boolean, onAttack?: (kind: BossAttack) => void,
  obstructed?: (from: Point, to: Point, radius: number) => boolean) {
  fight.elapsed += dt
  for (const kind of profile.attacks) {
    if (fight.elapsed < fight.next[kind]) continue
    const spec = bossAttackTypes[kind]
    const angle = Math.atan2(player.y - origin.y, player.x - origin.x)
    fight.strikes.push({ x: origin.x, y: origin.y, kind, angle, firesAt: fight.elapsed + spec.delay, hit: false })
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
      if (!strike.sounded) {
        onAttack?.(strike.kind)
        strike.sounded = true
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

    onAttack?.(strike.kind)
    const { count, speed } = bossAttackTypes[strike.kind]
    for (let shot = 0; shot < count; shot++) {
      const angle = projectileAngle(strike.kind, strike.angle, shot)
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      fight.projectiles.push({ x: strike.x + cos * 24, y: strike.y + sin * 24, kind: strike.kind,
        dx: cos * speed, dy: sin * speed, life: 4.5 })
    }
    fight.strikes.splice(index, 1)
  }

  for (let index = fight.projectiles.length - 1; index >= 0; index--) {
    const shot = fight.projectiles[index]!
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
