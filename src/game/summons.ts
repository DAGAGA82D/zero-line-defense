import type { Enemy, Point } from './survival.ts'

export const summonLimit = 6
export const commanderHealth = 100
export const commanderRespawn = 20
export const allyHitDuration = .34
const attackInterval = 2
const orbitRadius = 74

export const vehicleTypes = {
  tank: { name: '戰車', tint: '#d5b4ff', health: 54, damage: 22, radius: 17, speed: 134 },
  bomber: { name: '轟炸機', tint: '#ffc687', health: 29, damage: 16, radius: 13, speed: 151 },
  armored: { name: '裝甲車', tint: '#94f1dc', health: 42, damage: 12, radius: 15, speed: 175 },
} as const

export const commanderTypes = {
  siege: { name: '攻城型指揮機', tint: '#ffc178', damage: 18, range: 72, speed: 94, interval: 1.45, splash: 72 },
  rail: { name: '遠狙型指揮機', tint: '#a4e9ff', damage: 24, range: 168, speed: 91, interval: 1.8, splash: 0 },
  pulse: { name: '脈衝型指揮機', tint: '#ceb1ff', damage: 12, range: 104, speed: 122, interval: .95, splash: 43 },
} as const

type CommanderId = keyof typeof commanderTypes
export type VehicleKind = keyof typeof vehicleTypes
type AllyBody = Point & { hp: number; maxHp: number; attackIn: number; hitIn: number }
type Minion = AllyBody & { kind: VehicleKind; heading: number }
type Commander = AllyBody & { kind: 'boss'; variant: CommanderId }
export type Ally = Minion | Commander

export function createSummons() {
  return { units: [] as Minion[], boss: null as Commander | null, respawnIn: 0, coverIn: 0, orbit: 0,
    marked: null as Enemy | null, lastHit: null as { kind: Ally['kind']; time: number } | null }
}

type SummonState = ReturnType<typeof createSummons>
// leash: the player's attack range. Allies never leave it and only engage enemies inside it.
type Training = { damage: number; blastRadius: number; speed: number; reach: number; repair: number; cadence: number; leash: number }
type Actions = {
  move: (from: Point, to: Point, distance: number) => void
  hit: (ally: Ally, target: Enemy, damage: number) => void
  shoot: (ally: Ally, target: Enemy | undefined, range: number) => void
  commanderVolley: (ally: Commander, target: Enemy) => void
  bomb: (target: Enemy, radius: number, damage: number) => void
  enemyRadius: (enemy: Enemy) => number
}

export function activeAllies(summons: SummonState): Ally[] {
  const boss = summons.boss
  return boss && boss.hp > 0 ? [...summons.units, boss] : summons.units.slice()
}

const vehicleKinds = Object.keys(vehicleTypes) as VehicleKind[]

export function convertDefeat(summons: SummonState, origin: Point, bonusHealth: number, random = Math.random) {
  if (summons.units.length >= summonLimit - Number(!!summons.boss)) return
  const kind = vehicleKinds[Math.floor(random() * vehicleKinds.length)]!
  const maxHp = vehicleTypes[kind].health + bonusHealth
  summons.units.push({ x: origin.x, y: origin.y, kind, hp: maxHp, maxHp, heading: 0, attackIn: attackInterval, hitIn: 0 })
}

export function summonCommander(summons: SummonState, player: Point, random = Math.random) {
  if (summons.boss) return
  const variants = Object.keys(commanderTypes) as CommanderId[]
  const variant = variants[Math.floor(random() * variants.length)]!
  if (summons.units.length >= summonLimit) summons.units.shift()
  summons.boss = { x: player.x, y: player.y, hp: commanderHealth, maxHp: commanderHealth,
    kind: 'boss', variant, attackIn: .25, hitIn: 0 }
}

export function moveSquadToPlayer(summons: SummonState, player: Point) {
  summons.marked = null
  summons.lastHit = null
  const allies = activeAllies(summons)
  allies.forEach((ally, index) => {
    const angle = index * Math.PI * 2 / allies.length
    ally.x = player.x + Math.cos(angle) * 36
    ally.y = player.y + Math.sin(angle) * 36
    ally.hitIn = 0
  })
}

export function allyRadius(ally: Ally) {
  return ally.kind === 'boss' ? 25 : vehicleTypes[ally.kind].radius
}

export function damageAlly(summons: SummonState, ally: Ally, damage: number, armor: number) {
  if (summons.coverIn > 0 || ally.hp <= 0 || damage <= 0) return
  if (ally.hitIn <= 0) {
    ally.hitIn = allyHitDuration
    summons.lastHit = { kind: ally.kind, time: .55 }
  }
  const impact = ally.kind === 'boss' ? damage : damage * (1 - armor)
  const remaining = ally.hp - impact
  ally.hp = remaining > 1e-9 ? remaining : 0
  if (ally.hp > 0) return
  if (ally.kind === 'boss') summons.respawnIn = commanderRespawn
  else summons.units.splice(summons.units.indexOf(ally), 1)
}

type Zone = Point & { radius: number }

const inZone = (enemy: Enemy, zone?: Zone) => !zone || Math.hypot(enemy.x - zone.x, enemy.y - zone.y) <= zone.radius

function selectEnemy(summons: SummonState, enemies: Enemy[], origin: Point, range: number, zone?: Zone) {
  const marked = summons.marked
  if (marked && marked.hp > 0 && inZone(marked, zone) && Math.hypot(origin.x - marked.x, origin.y - marked.y) < range) return marked
  let nearest: Enemy | undefined
  for (const enemy of enemies) {
    const gap = Math.hypot(enemy.x - origin.x, enemy.y - origin.y)
    if (enemy.hp > 0 && gap < range && inZone(enemy, zone)) {
      range = gap
      nearest = enemy
    }
  }
  return nearest
}

function keepInZone(ally: Ally, zone: Zone) {
  const x = ally.x - zone.x
  const y = ally.y - zone.y
  const gap = Math.hypot(x, y)
  if (gap <= zone.radius) return
  ally.x = zone.x + x / gap * zone.radius
  ally.y = zone.y + y / gap * zone.radius
}

function moveVehicle(unit: Minion, destination: Point, stop: number, speed: number, dt: number, move: Actions['move']) {
  const x = destination.x - unit.x
  const y = destination.y - unit.y
  const gap = Math.hypot(x, y)
  if (gap <= stop || dt <= 0) return
  unit.heading = Math.atan2(y, x)
  move(unit, destination, Math.min(gap - stop, speed * dt))
}

function tickInterval(ally: AllyBody, dt: number, interval: number) {
  ally.attackIn -= dt
  if (ally.attackIn > 1e-9) return false
  ally.attackIn += interval * (1 + Math.floor(Math.max(0, -ally.attackIn) / interval))
  return true
}

function vehicleDamage(unit: Minion, training: Training) {
  return vehicleTypes[unit.kind].damage + training.damage
}

function advanceVehicle(summons: SummonState, unit: Minion, player: Point, enemies: Enemy[], orbitOffset: number,
  dt: number, training: Training, actions: Actions) {
  const { kind } = unit
  const speed = vehicleTypes[kind].speed + training.speed
  const zone = { x: player.x, y: player.y, radius: training.leash }
  if (kind === 'armored') {
    const angle = summons.orbit + orbitOffset
    const orbit = Math.min(orbitRadius, training.leash * .6)
    moveVehicle(unit, { x: player.x + Math.cos(angle) * orbit, y: player.y + Math.sin(angle) * orbit }, 0, speed, dt, actions.move)
  } else {
    const target = selectEnemy(summons, enemies, unit, 230, zone)
    const stop = !target ? 48 : kind === 'tank' ? allyRadius(unit) + actions.enemyRadius(target) - 2 : 76
    moveVehicle(unit, target ?? player, stop, speed, dt, actions.move)
  }
  keepInZone(unit, zone)

  if (kind !== 'bomber') {
    for (const enemy of enemies.slice()) {
      const gap = Math.hypot(enemy.x - unit.x, enemy.y - unit.y)
      if (gap <= allyRadius(unit) + actions.enemyRadius(enemy)) actions.hit(unit, enemy, vehicleDamage(unit, training) * dt)
    }
  }
  if (kind === 'tank') return
  const interval = attackInterval * (1 - training.cadence)
  unit.attackIn = Math.min(unit.attackIn, interval)
  if (!tickInterval(unit, dt, interval)) return
  const range = (kind === 'bomber' ? 115 : 175) + training.reach
  const target = selectEnemy(summons, enemies, unit, range)
  if (kind === 'armored') actions.shoot(unit, target, range)
  else if (target) actions.bomb(target, 44 + training.blastRadius, vehicleDamage(unit, training))
}

function advanceCommander(summons: SummonState, boss: Commander, player: Point, enemies: Enemy[], dt: number, training: Training, actions: Actions) {
  const spec = commanderTypes[boss.variant]
  const zone = { x: player.x, y: player.y, radius: training.leash }
  const target = selectEnemy(summons, enemies, boss, 260, zone)
  const destination = target ?? player
  const stop = target ? spec.range * .8 : 48
  const approach = Math.hypot(destination.x - boss.x, destination.y - boss.y)
  if (approach > stop) actions.move(boss, destination, Math.min(approach - stop, spec.speed * dt))
  keepInZone(boss, zone)
  const gap = Math.hypot(destination.x - boss.x, destination.y - boss.y)
  const cadence = training.cadence
  const interval = spec.interval * (1 - cadence)
  boss.attackIn = Math.max(0, Math.min(boss.attackIn, interval) - dt)
  if (!target || gap > spec.range || boss.attackIn > 0) return
  boss.attackIn = interval
  actions.commanderVolley(boss, target)
  actions.hit(boss, target, spec.damage)
  for (const neighbor of enemies.slice()) {
    if (neighbor !== target && Math.hypot(neighbor.x - target.x, neighbor.y - target.y) < spec.splash) actions.hit(boss, neighbor, spec.damage * .4)
  }
}

export function advanceSummons(summons: SummonState, player: Point, enemies: Enemy[], dt: number, training: Training, actions: Actions) {
  summons.coverIn = Math.max(0, summons.coverIn - dt)
  if (summons.lastHit && (summons.lastHit.time -= dt) <= 0) summons.lastHit = null
  summons.orbit += .85 * dt
  const boss = summons.boss
  let bossDt = dt
  if (boss && boss.hp <= 0) {
    const waiting = Math.min(dt, summons.respawnIn)
    summons.respawnIn -= waiting
    bossDt -= waiting
    if (summons.respawnIn === 0) Object.assign(boss, { x: player.x, y: player.y, hp: commanderHealth, attackIn: .25, hitIn: 0 })
  }

  const squad = summons.units.slice()
  const armored = squad.filter(unit => unit.kind === 'armored')
  for (const unit of squad) {
    unit.hitIn = Math.max(0, unit.hitIn - dt)
    unit.hp = Math.min(unit.maxHp, unit.hp + training.repair * dt)
    const orbitOffset = unit.kind === 'armored' ? armored.indexOf(unit) * Math.PI * 2 / armored.length : 0
    advanceVehicle(summons, unit, player, enemies, orbitOffset, dt, training, actions)
  }
  if (boss && boss.hp > 0) {
    boss.hitIn = Math.max(0, boss.hitIn - bossDt)
    advanceCommander(summons, boss, player, enemies, bossDt, training, actions)
  }
}
