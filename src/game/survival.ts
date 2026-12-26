import { prepareEnemySkill, resolveEnemySkill, type EnemySkill } from './enemySkills.ts'
import { specialtyThreshold, buffDefinition, buildBuffs, builds, isBuildBuff, synergies, type BuildBuffId, type BuildId, type SynergyId } from './builds.ts'
import { advanceBossFight, bossProfiles, createBossFight, type BossFight } from './bossAttacks.ts'
import { activeAllies, advanceSummons, allyRadius, commanderTypes, convertDefeat, createSummons, damageAlly, moveSquadToPlayer, summonCommander, type Ally } from './summons.ts'
import { spreadCrowd } from './crowd.ts'
import { arena, cameraOrigin, consumePickup, createWorld, crossesCover, refreshWorld } from './world.ts'
import type { SoundCue } from './survivalAudio.ts'
import type { ResearchBonuses } from './research.ts'

export { buffDefinition, buildBuffs, builds }
export type { BuildBuffId, BuildId }

export { arena }

export const stages = {
  service: { order: 1, name: '維修通道', description: '先熟悉走位和自動攻擊，守住入口。', duration: 45, tint: '#75ddf4', floor: '#0b1d2a', line: '#1b3a4c', cadence: 1.65, lanes: [], bossAt: 20 },
  cooling: { order: 2, name: '冷卻站', description: '離開即將放電的警示區。', duration: 60, tint: '#e9bc73', floor: '#201a19', line: '#3e3028', cadence: 1.28, lanes: [216, 398, 554], bossAt: 26 },
  reactor: { order: 3, name: '反應爐核心', description: '守到倒數結束並擊破核心指揮機。', duration: 75, tint: '#bfa9ff', floor: '#18152b', line: '#352b4c', cadence: 1.15, lanes: [216, 398, 554], bossAt: 40 },
  relayDeck: { order: 4, name: '通訊機房', description: '拉開距離，避開從側面包抄的裂爪。', duration: 50, tint: '#75edae', floor: '#0d231f', line: '#214338', cadence: 1.22, lanes: [], bossAt: 23 },
  storage: { order: 5, name: '備件倉庫', description: '重裝敵人變多，留意包圍。', duration: 55, tint: '#f2a57a', floor: '#231a16', line: '#49362a', cadence: 1.16, lanes: [], bossAt: 25 },
  turbine: { order: 6, name: '渦輪大廳', description: '避開放電區，並摧毀核心指揮機。', duration: 65, tint: '#8ac4ff', floor: '#121e30', line: '#273c57', cadence: 1.15, lanes: [156, 354, 585], bossAt: 32 },
  battery: { order: 7, name: '蓄電模組', description: '放電區在多排電池間輪替。', duration: 55, tint: '#d8ec7d', floor: '#212616', line: '#3d4725', cadence: 1.1, lanes: [284, 469, 639, 110], bossAt: 24 },
  switchyard: { order: 8, name: '高壓開關區', description: '讓出放電通道，保留側邊走位空間。', duration: 60, tint: '#ffc47d', floor: '#2a1e13', line: '#503a24', cadence: 1.08, lanes: [182, 560, 368], bossAt: 26 },
  control: { order: 9, name: '中央控制室', description: '避開密集敵群，準備進入最後一關。', duration: 60, tint: '#f6a6c9', floor: '#291725', line: '#4d2c43', cadence: 1.06, lanes: [], bossAt: 27 },
  command: { order: 10, name: '主控中樞', description: '守住主控中樞並擊破最後一架核心指揮機。', duration: 80, tint: '#ffa4a0', floor: '#2b181e', line: '#51303a', cadence: 1.02, lanes: [121, 303, 608, 480], bossAt: 35 },
} as const

export const operators = {
  relay: { name: '哨衛', model: 'R-01', role: '均衡型', description: '射程長，適合拉開距離。', tint: '#78e6ff', health: 100, speed: 148, damage: 1, range: 142, interval: .67 },
  spark: { name: '閃雷', model: 'S-02', role: '機動型', description: '移動和射擊快，機體較輕。', tint: '#a7f18e', health: 82, speed: 185, damage: 1, range: 122, interval: .46 },
  forge: { name: '鐵壁', model: 'F-03', role: '重裝型', description: '裝甲厚、單發強，移動較慢。', tint: '#ffc170', health: 132, speed: 122, damage: 2, range: 128, interval: .82 },
} as const

export const hostiles = {
  scout: { name: '巡蜂', description: '最早出現的追蹤無人機。第 3 關起有些會停下來瞄準，紅線亮起時往側邊閃。', tint: '#ff8ea1', health: 2, radius: 14, speed: 68, impact: 17 },
  runner: { name: '裂爪', description: '橘色箭頭亮起後直線突進。往側面閃，趁牠停下來反擊。', tint: '#f5c46e', health: 2, radius: 14, speed: 115, impact: 21 },
  heavy: { name: '破門機', description: '貼近後停下來震地，紅圈蓄滿前離開範圍。第 5 關起會輪流打出十字裂地，站到斜角就能躲開。', tint: '#ff956e', health: 6, radius: 20, speed: 50, impact: 30 },
  elite: { name: '裂核精英', description: '粉紅準星會鎖定落雷位置，移出圈外。第 4 關起會輪流放出落雷陣，三個圈圍著你落下，站在中間最安全。擊破後拾取能力核心。', tint: '#ffe080', health: 5, radius: 20, speed: 73, impact: 32 },
  boss: { name: '核心指揮機', description: '每關都會出現，各關招式組合不同：迫擊落點、追蹤飛彈、螺旋彈幕、封鎖雷射會陸續加入。', tint: '#d7a2ff', health: 128, radius: 28, speed: 63, impact: 38 },
} as const

export const powers = {
  primary: { name: '貫星雷射', effect: '每第三次普攻發射重砲，同時貫穿目標和後方整列敵人。升級增加傷害。', tint: '#ffe080' },
  barrage: { name: '全向火網', effect: '每第三次普攻額外向八個方向射出穿透彈。升級增加穿透次數。', tint: '#ff9ec9' },
  arc: { name: '天網雷暴', effect: '電弧能跳得更遠、打中更多敵人，並轟回最初被普攻命中的目標。', tint: '#75ebff' },
  nova: { name: '雙核坍縮', effect: '爆發時，在最遠的受波及敵人身上引爆第二道高傷害震波。', tint: '#ffc777' },
  shield: { name: '不滅壁壘', effect: '加速護盾回充。護盾破裂時炸傷附近敵人，並清除範圍內的首領飛彈。', tint: '#9dffa2' },
  summon: { name: '鋼鐵軍團', effect: '啟用擊破召喚並叫出助戰首領。首領每次攻擊會向周圍發射穿透彈，升級增加傷害及彈數，最多 16 發。', tint: '#a0ffe2' },
} as const

export type StageId = keyof typeof stages
const stageOrder = Object.keys(stages) as StageId[]
export const stageCount = stageOrder.length
export type OperatorId = keyof typeof operators
export type EnemyKind = keyof typeof hostiles
export type Point = { x: number; y: number }
export const stationTypes = {
  repair: { name: '維修站', tint: '#a6f0b7', detail: '補 25% 機體', outcome: '已修復機體', symbol: 'repair' },
  supply: { name: '磁鐵站', tint: '#ffd486', detail: '15 秒內吸取全圖經驗', outcome: '磁鐵啟用 · 15 秒', symbol: 'magnet' },
  emp: { name: 'EMP 裝置', tint: '#8bdfff', detail: '壓制敵人 3 秒', outcome: 'EMP 已啟動，壓制敵人 3 秒', symbol: 'bolt' },
} as const

export type StationKind = keyof typeof stationTypes
export type Station = Point & { kind: StationKind; used: boolean }

const stationLayouts: Record<StageId, Record<StationKind, Point>> = {
  service: { repair: { x: 190, y: 126 }, supply: { x: 520, y: 330 }, emp: { x: 654, y: 126 } },
  cooling: { repair: { x: 645, y: 343 }, supply: { x: 145, y: 148 }, emp: { x: 477, y: 114 } },
  reactor: { repair: { x: 138, y: 335 }, supply: { x: 680, y: 140 }, emp: { x: 473, y: 333 } },
  relayDeck: { repair: { x: 615, y: 329 }, supply: { x: 162, y: 290 }, emp: { x: 403, y: 113 } },
  storage: { repair: { x: 131, y: 123 }, supply: { x: 668, y: 332 }, emp: { x: 366, y: 340 } },
  turbine: { repair: { x: 684, y: 116 }, supply: { x: 168, y: 336 }, emp: { x: 476, y: 292 } },
  battery: { repair: { x: 182, y: 319 }, supply: { x: 569, y: 124 }, emp: { x: 376, y: 333 } },
  switchyard: { repair: { x: 688, y: 328 }, supply: { x: 298, y: 131 }, emp: { x: 136, y: 319 } },
  control: { repair: { x: 359, y: 112 }, supply: { x: 642, y: 274 }, emp: { x: 185, y: 327 } },
  command: { repair: { x: 694, y: 221 }, supply: { x: 214, y: 117 }, emp: { x: 427, y: 354 } },
}

export const upgrades = {
  power: { name: '過載槍管', effect: '提高普攻與彈幕的傷害。', build: '普攻／彈幕' },
  rate: { name: '快速供彈', effect: '縮短射擊間隔，更常觸發電弧。', build: '普攻／電弧' },
  range: { name: '遠距鎖定', effect: '擴大普攻射程，子彈也飛得更遠；友軍的活動範圍跟著擴大。', build: '普攻／彈幕' },
  speed: { name: '更換馬達', effect: '提高移動速度，更容易脫離包圍。', build: '機動' },
  repair: { name: '緊急檢修', effect: '立即恢復 30% 機體完整度。', build: '續航' },
  armor: { name: '複合裝甲', effect: '減少敵人與地面放電造成的傷害。', build: '續航' },
} as const
export type Upgrade = keyof typeof upgrades
export type UpgradeId = Upgrade | BuildBuffId

export type Enemy = Point & {
  kind: EnemyKind
  hp: number
  maxHp: number
  speed: number
  slowedUntil?: number
  chargedUntil?: number
  hitUntil?: number
  skill?: EnemySkill
  skillReadyAt?: number
  canSnipe?: boolean
  casts?: number
  flank?: { angle: number; radius: number; until: number }
}

type Round = Point & {
  dx: number
  dy: number
  reach: number
  damage: number
  pierce: number
  hits: Enemy[]
  fragment?: boolean
  returnable?: boolean
  conductive?: boolean
  inherited?: boolean
}

type SynergyEffect = Point & { tint: string } & ({ kind: 'burst' | 'intercept'; radius: number } | { kind: 'link'; to: Point })
export const synergyEffectDuration = .34
export const playerHitDuration = .42
export const enemyHitDuration = .22
type Phase = 'playing' | 'upgrade' | 'power' | 'won' | 'lost'
export type PowerId = keyof typeof powers
const emptyCoreRanks: Record<PowerId, number> = { primary: 0, barrage: 0, arc: 0, nova: 0, shield: 0, summon: 0 }

type PowerProgress = {
  cores: number
  powers: Record<Exclude<PowerId, 'primary' | 'summon'>, number>
  coreRanks?: Record<PowerId, number>
}

type Player = Point & {
  hp: number
  maxHp: number
  speed: number
  damage: number
  facing: number
  interval: number
  range: number
  armor: number
  magnet: number
}

export function createRun(stage: StageId = 'service', operator: OperatorId = 'relay', progress?: PowerProgress, research?: ResearchBonuses) {
  const unit = operators[operator]
  const maxHp = unit.health + (research?.health ?? 0)
  const player: Player = {
    x: arena.width / 2, y: arena.height / 2,
    hp: maxHp, maxHp, speed: unit.speed + (research?.speed ?? 0),
    damage: unit.damage + (research?.damage ?? 0), facing: 1,
    interval: unit.interval * (research?.interval ?? 1), range: unit.range + (research?.range ?? 0),
    armor: research?.armor ?? 0, magnet: research?.magnet ?? 0,
  }
  const world = createWorld()
  refreshWorld(world, cameraOrigin(player))
  return {
    stage,
    world,
    stations: (Object.keys(stationTypes) as StationKind[]).map(kind => ({
      ...stationLayouts[stage][kind], kind, used: false,
    })),
    lastStation: null as (Point & { kind: StationKind; time: number }) | null,
    empUntil: 0,
    magnetUntil: 0,
    sector: Number(stages[stage].order),
    cleared: 0,
    operator,
    build: null as BuildId | null,
    buildRanks: {} as Partial<Record<BuildBuffId, number>>,
    summons: createSummons(),
    cues: new Set<SoundCue>(),
    generalRanks: {} as Partial<Record<Upgrade, number>>,
    shots: 0,
    specialties: new Set<BuildId>(),
    focusTarget: null as Enemy | null,
    followUps: [] as { target: Enemy; damage: number; nextAt: number; shotsLeft: number }[],
    aftershock: null as (Point & { radius: number; damage: number; firesAt: number }) | null,
    salvageIn: 0,
    nextSkillAt: 0,
    offeredUpgrades: [] as UpgradeId[],
    rounds: [] as Round[],
    synergyEffects: [] as (SynergyEffect & { time: number })[],
    counterReady: false,
    reflectionIn: 0,
    shieldArcIn: 0,
    player,
    bossSpawned: false,
    bossDown: false,
    bossFight: null as BossFight | null,
    cores: progress?.cores ?? 0,
    coreRanks: { ...emptyCoreRanks, ...progress?.coreRanks },
    powers: { ...(progress?.powers ?? { barrage: 0, arc: 0, nova: 0, shield: 0 }) },
    pendingCores: 0,
    powerDrops: [] as Point[],
    eliteIn: 8 + Math.random() * 5,
    reserveShield: research?.shield ?? 0,
    shield: (progress?.powers.shield ?? 0) * 26 + (research?.shield ?? 0),
    shieldRechargeIn: 0,
    novaIn: 0,
    wave: null as (Point & { radius: number; time: number }) | null,
    defeats: [] as (Point & { kind: EnemyKind; time: number })[],
    hit: null as { amount: number; time: number; blocked: boolean } | null,
    enemies: [] as Enemy[],
    cells: [] as Point[],
    beam: null as (Point & { time: number; arcs: Point[]; origin: Point }) | null,
    elapsed: 0,
    frameRemainder: 0,
    loadingRemaining: 0,
    entryRemaining: 0,
    kills: 0,
    xp: research?.xp ?? 0,
    goal: 3,
    level: 1,
    spawnIn: 0,
    attackIn: 0,
    phase: 'playing' as Phase,
  }
}

export type Run = ReturnType<typeof createRun>

const distance = (from: Point, to: Point) => Math.hypot(to.x - from.x, to.y - from.y)

const stationReach = 46
const magnetDuration = 15
export const magnetRemaining = (run: Run) => Math.max(0, run.magnetUntil - run.elapsed)

export function stationAt(run: Run, point: Point) {
  return run.stations.find(station => {
    const y = point.y - station.y
    return Math.abs(point.x - station.x) <= 39 && y >= -26 && y <= 36
  })
}

export function stationBlock(run: Run, station: Station) {
  if (station.used) return 'used'
  if (distance(run.player, station) > stationReach) return 'far'
  if (station.kind === 'repair' && run.player.hp >= run.player.maxHp) return 'full'
  if (station.kind === 'supply' && magnetRemaining(run)) return 'owned'
  return null
}

export function nearbyStation(run: Run) {
  let nearest: Station | null = null
  let reach = stationReach
  for (const station of run.stations) {
    const gap = distance(run.player, station)
    if (gap <= reach) {
      nearest = station
      reach = gap
    }
  }
  return nearest
}

export function activateStation(run: Run, station = nearbyStation(run)) {
  if (run.phase !== 'playing' || !station || stationBlock(run, station)) return null

  const { player } = run
  if (station.kind === 'repair') {
    player.hp = Math.min(player.maxHp, player.hp + player.maxHp * .25)
  } else if (station.kind === 'supply') {
    run.magnetUntil = run.elapsed + magnetDuration
  } else {
    suppressEnemies(run, 3)
  }
  station.used = true
  run.lastStation = { x: station.x, y: station.y, kind: station.kind, time: 1.65 }
  return station
}

function suppressEnemies(run: Run, duration: number) {
  run.empUntil = Math.max(run.empUntil, run.elapsed + duration)
  for (const enemy of run.enemies) enemy.skill = undefined
}

export function sectorPressure(sector: number) {
  const depth = Math.max(0, sector - 1)
  const late = Math.max(0, depth - 2)
  return {
    health: (1 + depth * .27) * (1 + late * .15),
    speed: Math.min(1.85, 1 + depth * .082),
    impact: 1 + depth * .2,
    cadence: Math.max(.39, 1 - depth * .105 - late * .006),
    group: 2 + Math.floor(depth * .9) + Math.floor(Math.max(0, depth - 4) * .9),
    capacity: Math.min(260, 48 + depth * 24),
  }
}

function advanceSector(run: Run, nextStage: StageId) {
  const next = createRun(nextStage, run.operator, run)
  next.cleared = run.cleared
  next.entryRemaining = 3
  next.build = run.build
  next.buildRanks = { ...run.buildRanks }
  next.generalRanks = { ...run.generalRanks }
  next.magnetUntil = magnetRemaining(run)
  next.specialties = run.specialties
  next.salvageIn = run.salvageIn
  next.shots = run.shots
  next.kills = run.kills
  next.level = run.level
  next.xp = run.xp
  next.goal = run.goal
  next.reserveShield = run.reserveShield
  next.shield = run.shield
  next.counterReady = run.counterReady
  next.reflectionIn = run.reflectionIn
  next.shieldArcIn = run.shieldArcIn
  next.shieldRechargeIn = run.shieldRechargeIn
  next.novaIn = run.novaIn
  next.player = { ...run.player, x: arena.width / 2, y: arena.height / 2 }
  next.summons = run.summons
  next.cues = run.cues
  moveSquadToPlayer(next.summons, next.player)
  Object.assign(run, next)
}

const buildIds = Object.keys(builds) as BuildId[]
const buildPieces = Object.fromEntries(buildIds.map(path => [
  path, Object.keys(buildBuffs[path]).map(key => `${path}:${key}` as BuildBuffId),
])) as Record<BuildId, BuildBuffId[]>

export function buildProgress(run: Run, path: BuildId) {
  let count = 0
  for (const id of buildPieces[path]) if (run.buildRanks[id] !== undefined) count++
  return count
}

export function completedBuilds(run: Run) {
  return buildIds.filter(path => buildProgress(run, path) === buildPieces[path].length)
}

const synergyIds = Object.keys(synergies) as SynergyId[]

export function hasBuildBuff(run: Run, path: BuildId) {
  return buildPieces[path].some(id => run.buildRanks[id] !== undefined)
}

function hasSynergy(run: Run, id: SynergyId) {
  return synergies[id].paths.every(path => hasBuildBuff(run, path))
}

export function activeSynergies(run: Run) {
  return synergyIds.filter(id => hasSynergy(run, id))
}

// First picks should work before the player has other buffs or a specific enemy appears.
const openingCards: Record<BuildId, BuildBuffId[]> = {
  primary: ['primary:damage', 'primary:rate', 'primary:opening'],
  barrage: ['barrage:count', 'barrage:damage', 'barrage:pierce'],
  arc: ['arc:lead', 'arc:jumps', 'arc:reach'],
  nova: ['nova:radius', 'nova:damage', 'nova:cooldown'],
  shield: ['shield:capacity', 'shield:thorns', 'shield:attack'],
  summon: ['summon:hull', 'summon:damage', 'summon:cadence'],
}

export function upgradeChoices(run: Run, random = Math.random): UpgradeId[] {
  if (!run.build) {
    return buildIds.map(path => openingCards[path][Math.floor(random() * openingCards[path].length)]!)
  }
  const notMaxed = (id: BuildBuffId) => (run.buildRanks[id] ?? 0) < (buffDefinition(id)?.maxRank ?? 0)
  const favorite = buildPieces[run.build].filter(notMaxed)
  const other = buildIds.filter(path => path !== run.build)
    .flatMap(path => buildPieces[path].filter(notMaxed))
  const choices: UpgradeId[] = []
  while (choices.length < 3 && (favorite.length || other.length)) {
    // Every third draft reserves one choice for each side of a possible pairing.
    const mixed = run.level % 3 === 0 && favorite.length > 0 && other.length > 0
    const pickFavorite = mixed && choices.length < 2 ? choices.length === 0 : random() < .82
    const pool = favorite.length && (!other.length || pickFavorite) ? favorite : other
    const fresh = pool.filter(id => !run.buildRanks[id])
    const repeated = pool.filter(id => run.buildRanks[id])
    const candidates = fresh.length && (!repeated.length || random() < .7) ? fresh : repeated
    const pick = candidates[Math.floor(random() * candidates.length)]!
    choices.push(pick)
    pool.splice(pool.indexOf(pick), 1)
  }
  return choices
}

function mod(run: Run, id: BuildBuffId) {
  const rank = run.buildRanks[id]
  return rank ? (buffDefinition(id)?.amount ?? 0) * rank : 0
}

function completeUpgrade(run: Run) {
  run.xp -= run.goal
  run.level++
  const upgradesTaken = run.level - 1
  run.goal = 3 + 2 * upgradesTaken + Math.floor(upgradesTaken ** 2 / 10)
  run.phase = 'playing'
}

export function chooseBuildBuff(run: Run, id: string) {
  if (run.phase !== 'upgrade' || !isBuildBuff(id) || !run.offeredUpgrades.includes(id)) return
  const rank = run.buildRanks[id] ?? 0
  const definition = buffDefinition(id)
  if (!definition || rank >= definition.maxRank) return
  run.buildRanks[id] = rank + 1
  const path = id.split(':')[0] as BuildId
  run.build ??= path
  if (rank === 0 && buildProgress(run, path) === specialtyThreshold) run.specialties.add(path)
  if (path !== 'primary' && path !== 'summon' && !run.powers[path]) {
    run.powers[path] = 1
    if (path === 'shield') run.shield = shieldCapacity(run)
  }
  if (id === 'shield:capacity') run.shield = shieldCapacity(run)
  if (id === 'summon:hull') {
    for (const unit of run.summons.units) {
      unit.hp += definition.amount
      unit.maxHp += definition.amount
    }
  }
  if (id === 'summon:commander') summonCommander(run.summons, run.player)
  completeUpgrade(run)
}

function offerUpgrade(run: Run) {
  run.offeredUpgrades = upgradeChoices(run)
  run.phase = run.offeredUpgrades.length ? 'upgrade' : 'playing'
}

function moveTowards(from: Point, to: Point, travel: number) {
  const gap = distance(from, to)
  if (!gap) return
  const portion = Math.min(travel / gap, 1)
  from.x += (to.x - from.x) * portion
  from.y += (to.y - from.y) * portion
}

function spawnEnemy(run: Run, special?: EnemyKind) {
  const edge = Math.floor(Math.random() * 4)
  const offset = 0.08 + Math.random() * 0.84
  const roll = Math.random()
  let kind: EnemyKind = 'scout'
  if (run.sector > 1 && run.elapsed > 5 && roll < Math.min(.4, .19 + run.sector * .024)) kind = 'runner'
  else if (run.elapsed > (run.sector === 1 ? 17 : 9) && roll > Math.max(.54, .81 - run.sector * .028)) kind = 'heavy'
  kind = special ?? kind
  const enemy = hostiles[kind]
  const pressure = sectorPressure(run.sector)
  const maxHp = Math.max(1, Math.round(enemy.health * pressure.health))
  const view = cameraOrigin(run.player)
  const x = view.x + (edge < 2 ? (edge === 0 ? -14 : arena.width + 14) : arena.width * offset)
  const y = view.y + (edge < 2 ? arena.height * offset : (edge === 2 ? -14 : arena.height + 14))
  const flank = !special && run.sector >= 6 && roll < .72 ? {
    angle: Math.atan2(y - run.player.y, x - run.player.x),
    radius: 150 + offset * 185,
    until: run.elapsed + 11 + offset * 15,
  } : undefined
  run.enemies.push({
    x, y, hp: maxHp, maxHp, kind, flank,
    speed: (enemy.speed + run.elapsed * .42) * pressure.speed,
  })
}

const pulseStart = 6
const pulseCycle = 8
const pulseDuration = 2

export function pulseLane(run: Run) {
  const { lanes } = stages[run.stage]
  const tick = run.elapsed - pulseStart
  if (!lanes.length || tick < 0) return null
  const phase = tick % pulseCycle
  if (phase >= pulseDuration * 2) return null

  const cycle = Math.floor(tick / pulseCycle)
  const index = cycle % lanes.length
  const width = 52
  // Align the repeated strip with world tiles, including when the camera crosses x = 0.
  const view = cameraOrigin(run.player)
  const center = lanes[index]! + width / 2
  const screenX = ((center - view.x) % arena.width + arena.width) % arena.width
  const x = view.x + screenX - width / 2
  const active = phase >= pulseDuration
  const phaseStart = pulseStart + cycle * pulseCycle + (active ? pulseDuration : 0)
  const remaining = phaseStart + pulseDuration - run.elapsed
  const inside = run.player.x > x && run.player.x < x + width
  return { x, screenX, width, active, phaseStart, remaining, progress: 1 - remaining / pulseDuration, inside }
}

export type PulseLane = NonNullable<ReturnType<typeof pulseLane>>

export const evolution = (cores: number) => Math.min(cores, 3)
export const shieldCapacity = (run: Run) => run.reserveShield + run.powers.shield * 26 + mod(run, 'shield:capacity')

function hitEnemy(run: Run, target: Enemy, damage: number) {
  if (target.hp <= 0 || damage <= 0) return
  target.hp -= damage
  if (target.hp > 0) {
    if ((target.hitUntil ?? 0) <= run.elapsed) {
      target.hitUntil = run.elapsed + enemyHitDuration
      run.cues.add('enemyHit')
    }
    return
  }

  const drop = { x: target.x, y: target.y }
  if (hasBuildBuff(run, 'summon') || run.coreRanks.summon) {
    const previousCount = run.summons.units.length
    convertDefeat(run.summons, drop, mod(run, 'summon:hull'))
    if (run.summons.units.length === previousCount && run.specialties.has('summon') && !run.salvageIn) {
      const units = run.summons.units
      const weakest = units.reduce((low, unit) => unit.hp / unit.maxHp < low.hp / low.maxHp ? unit : low)
      if (weakest.hp < weakest.maxHp) {
        weakest.hp = Math.min(weakest.maxHp, weakest.hp + weakest.maxHp * .25)
        run.salvageIn = 2
        showSynergy(run, { ...drop, kind: 'link', to: { x: weakest.x, y: weakest.y }, tint: '#83ffca' })
      }
    }
  }
  const drops = target.kind === 'elite' ? run.powerDrops : run.cells
  drops.push(drop)
  run.enemies.splice(run.enemies.indexOf(target), 1)
  run.kills++
  if (run.defeats.length >= 28) run.defeats.shift()
  run.defeats.push({ x: target.x, y: target.y, kind: target.kind, time: .34 })
  run.shield = Math.min(shieldCapacity(run), run.shield + mod(run, 'shield:kill'))
  if (target.kind === 'boss') {
    run.cues.add('bossDefeat')
    run.bossDown = true
    run.bossFight = null
  }
}

function showSynergy(run: Run, effect: SynergyEffect) {
  if (run.synergyEffects.length >= 16) run.synergyEffects.shift()
  run.synergyEffects.push({ ...effect, time: synergyEffectDuration })
}

function shockEnemy(run: Run, from: Point, target: Enemy, damage: number, tint: string) {
  showSynergy(run, { x: from.x, y: from.y, kind: 'link', to: { x: target.x, y: target.y }, tint })
  hitEnemy(run, target, damage)
}

function blastAt(run: Run, source: Enemy | null, origin: Point, radius: number, damage: number, tint: string) {
  showSynergy(run, { x: origin.x, y: origin.y, kind: 'burst', radius, tint })
  for (const enemy of run.enemies.slice()) {
    if (enemy === source) continue
    const gap = distance(origin, enemy)
    if (gap < radius) hitEnemy(run, enemy, damage * (1 - gap / radius))
  }
}

function launchFragment(run: Run, origin: Point, angle: number, damage: number, reach: number, pierce = 0) {
  run.rounds.push({ x: origin.x, y: origin.y, dx: Math.cos(angle), dy: Math.sin(angle),
    reach, damage, pierce, hits: [], fragment: true })
}

function launchAllyRound(run: Run, origin: Point, angle: number, damage: number, reach: number, pierce = 0) {
  if (!run.buildRanks['summon:inheritance']) {
    launchFragment(run, origin, angle, damage, reach, pierce)
    return
  }
  run.rounds.push({ x: origin.x, y: origin.y, dx: Math.cos(angle), dy: Math.sin(angle),
    reach: reach * (1 + mod(run, 'barrage:reach')), damage: damage + mod(run, 'barrage:damage'),
    pierce: pierce + mod(run, 'barrage:pierce'), hits: [], inherited: true })
}

function fireFragments(run: Run, target: Enemy, damage: number) {
  const heading = Math.atan2(target.y - run.player.y, target.x - run.player.x)
  for (const spread of [-.85, 0, .85]) launchFragment(run, target, heading + spread, damage * .45, 108)
}

function pierceBehind(run: Run, target: Enemy, damage: number, reach: number, tint: string) {
  const angle = Math.atan2(target.y - run.player.y, target.x - run.player.x)
  const dx = Math.cos(angle)
  const dy = Math.sin(angle)
  showSynergy(run, { x: run.player.x, y: run.player.y, kind: 'link', tint, to: { x: target.x + dx * reach, y: target.y + dy * reach } })
  for (const enemy of run.enemies.slice()) {
    if (enemy === target) continue
    const x = enemy.x - target.x
    const y = enemy.y - target.y
    const along = x * dx + y * dy
    if (along > 0 && along <= reach && Math.abs(x * dy - y * dx) <= 18) hitEnemy(run, enemy, damage)
  }
}

function primaryDamage(run: Run, target: Enemy | undefined, base: number) {
  const { player } = run
  const range = target && distance(player, target)
  const crit = mod(run, 'primary:crit') + .05 * (run.buildRanks['primary:critDamage'] ?? 0)
  const critical = crit > 0 && Math.random() < crit
  const multiplier = 1
    + (target && target.hp < (target.maxHp ?? target.hp) * .3 ? mod(run, 'primary:execute') : 0)
    + (range !== undefined && range < 65 ? mod(run, 'primary:close') : 0)
    + (range !== undefined && range > 105 ? mod(run, 'primary:far') : 0)
    + (player.hp >= player.maxHp * .8 ? mod(run, 'primary:healthy') : 0)
    + (target && target.hp === target.maxHp ? mod(run, 'primary:opening') : 0)
    + (run.shield > 0 ? mod(run, 'shield:attack') : 0)
  return base * multiplier * (critical ? 1.65 + mod(run, 'primary:critDamage') : 1)
}

function nearestTarget(run: Run, skip?: Enemy, secondSkip?: Enemy) {
  let nearest = shotRange(run)
  let target: Enemy | undefined
  for (const enemy of run.enemies) {
    if (enemy === skip || enemy === secondSkip) continue
    const gap = distance(run.player, enemy)
    if (gap < nearest) {
      nearest = gap
      target = enemy
    }
  }
  return target
}

const followUpInterval = .08

// A nova can trigger the next attack before both follow-ups have landed.
function advanceFollowUps(run: Run) {
  for (const salvo of run.followUps) {
    while (salvo.shotsLeft && salvo.nextAt <= run.elapsed) {
      const locked = salvo.target
      const target = locked.hp > 0 && distance(run.player, locked) < shotRange(run) && run.enemies.includes(locked)
        ? locked : nearestTarget(run)
      if (!target) {
        run.followUps.length = 0
        return
      }
      shockEnemy(run, run.player, target, salvo.damage, builds.primary.tint)
      if (target.hp <= 0) {
        pierceBehind(run, target, salvo.damage, 155, builds.primary.tint)
        const recovery = Math.min(1.5, run.coreRanks.primary * .4)
        if (recovery) run.player.hp = Math.min(run.player.maxHp, run.player.hp + recovery)
      }
      salvo.target = target
      salvo.shotsLeft--
      salvo.nextAt += followUpInterval
    }
  }
  while (run.followUps[0]?.shotsLeft === 0) run.followUps.shift()
}

function fireShieldBeams(run: Run) {
  const first = nearestTarget(run)
  if (!first) return
  const second = run.shield > 0 ? nearestTarget(run, first) : undefined
  const damage = 3 + run.shield * .05
  shockEnemy(run, run.player, first, damage, builds.shield.tint)
  if (second) shockEnemy(run, run.player, second, damage, builds.shield.tint)
}

function fire(run: Run) {
  const { player, enemies } = run
  const target = nearestTarget(run)
  if (!target) return

  const beam = { x: target.x, y: target.y, time: .16, arcs: [] as Point[], origin: { x: player.x, y: player.y } }
  run.beam = beam
  run.shots++
  run.cues.add('shot')
  run.attackIn = Math.max(.16, player.interval * (1 - mod(run, 'primary:rate')) * (1 - mod(run, 'barrage:cadence')))
  const base = player.damage + mod(run, 'primary:damage')
  const focused = run.focusTarget === target
  if (run.specialties.has('primary')) run.focusTarget = focused ? null : target
  const damage = primaryDamage(run, target, base) * (focused ? 2 : 1)
  if (run.build === 'primary') {
    run.followUps.push({ target, damage: damage + 1 + run.coreRanks.primary, nextAt: run.elapsed + followUpInterval, shotsLeft: 2 })
  }
  if (run.build === 'nova') run.novaIn = Math.max(0, run.novaIn - .35)
  if (hasSynergy(run, 'focusAllies')) run.summons.marked = target
  fireBarrage(run, target, base)
  if (run.shots % 3 === 0 && hasSynergy(run, 'flankVolley')) {
    for (const ally of run.summons.units.filter(unit => unit.kind === 'armored').slice(0, 2)) {
      const heading = Math.atan2(target.y - ally.y, target.x - ally.x)
      launchAllyRound(run, ally, heading, damage * .65, 185)
    }
  }
  hitEnemy(run, target, damage)
  if (focused) pierceBehind(run, target, damage, 155, builds.primary.tint)
  if (target.hp <= 0 && hasSynergy(run, 'fireControl')) fireFragments(run, target, damage)
  if (hasSynergy(run, 'impactBlast')) {
    const { radius, ratio } = synergies.impactBlast
    blastAt(run, target, target, radius, damage * ratio, '#ffc178')
  }
  if (run.counterReady) {
    run.counterReady = false
    pierceBehind(run, target, damage, 125, '#abf5b0')
  }
  if (run.coreRanks.primary && run.shots % 3 === 0) {
    const impact = damage * (2 + run.coreRanks.primary) + 8
    hitEnemy(run, target, impact)
    pierceBehind(run, target, impact, 220, powers.primary.tint)
  }
  chainArc(run, target, base, beam.arcs)
  if (run.build === 'shield' && run.shots % 2 === 1) fireShieldBeams(run)
  if (run.powers.arc && hasSynergy(run, 'allyConduit')) {
    const ally = activeAllies(run.summons)[0]
    const neighbor = ally && enemies.find(enemy => distance(enemy, ally) < 100)
    if (ally && neighbor) shockEnemy(run, ally, neighbor, 4 + run.powers.arc, '#ceb1ff')
  }
}

function chainArc(run: Run, target: Enemy, base: number, arcs?: Point[]) {
  if (!run.powers.arc) return
  const hit = new Set<Enemy>([target])
  let origin: Point = target
  const arcCore = run.coreRanks.arc
  const extraJump = run.build === 'arc' && arcs ? 1 : 0
  const maxJumps = Math.min(arcCore ? 18 : 12, 1 + run.powers.arc + mod(run, 'arc:jumps') + (arcCore ? 5 : 0)) + extraJump
  const charge = hasSynergy(run, 'resonance')
  let lastArcDamage = 0
  for (let jump = 0; jump < maxJumps; jump++) {
    let next: Enemy | undefined
    let range = 108 + mod(run, 'arc:reach') + (arcCore ? 55 : 0)
    for (const enemy of run.enemies) {
      const gap = distance(origin, enemy)
      if (!hit.has(enemy) && gap < range) {
        range = gap
        next = enemy
      }
    }
    const isolated = !next && jump === 0 && target.hp > 0 && run.specialties.has('arc')
    if (isolated) next = target
    if (!next) break
    hit.add(next)
    const endpoint = { x: next.x, y: next.y }
    if (!isolated) {
      if (arcs) arcs.push(endpoint)
      else showSynergy(run, { x: origin.x, y: origin.y, kind: 'link', to: endpoint, tint: powers.arc.tint })
    }
    origin = endpoint
    const arcDamage = 2 + run.powers.arc * 2 + mod(run, 'arc:damage') + jump * mod(run, 'arc:growth')
      + (jump === 0 ? mod(run, 'arc:lead') : 0) + base * mod(run, 'arc:scale')
    const bonus = (next.kind === 'boss' || next.kind === 'elite' ? mod(run, 'arc:boss') : 0)
      + (next.hp < (next.maxHp ?? next.hp) * .3 ? mod(run, 'arc:execute') : 0)
    if (mod(run, 'arc:slow') > 0) next.slowedUntil = run.elapsed + 2
    if (charge) next.chargedUntil = run.elapsed + 2.5
    const impact = arcDamage * (1 + bonus)
    if (isolated) {
      showSynergy(run, { kind: 'burst', x: target.x, y: target.y, radius: 34, tint: powers.arc.tint })
      run.cues.add('arc')
    } else lastArcDamage = impact
    hitEnemy(run, next, impact)
    if (next.hp <= 0) run.player.hp = Math.min(run.player.maxHp, run.player.hp + mod(run, 'arc:siphon'))
    if (isolated) break
  }
  if (lastArcDamage > 0 && target.hp > 0 && hasSynergy(run, 'returnArc')) {
    shockEnemy(run, origin, target, lastArcDamage * .5, '#a4e9ff')
  }
  if (lastArcDamage > 0 && target.hp > 0 && arcCore) {
    shockEnemy(run, origin, target, lastArcDamage * 1.5, powers.arc.tint)
  }
  if (lastArcDamage > 0) run.cues.add('arc')
}

export const shotRange = (run: Run) => run.player.range + mod(run, 'primary:range')
export const barrageCount = (rank: number, bonus = 0) => rank > 0 ? Math.min(12, rank + 1 + bonus) : 0
export const volleySize = (run: Run) => barrageCount(run.powers.barrage, mod(run, 'barrage:count'))

function fireBarrage(run: Run, target: Enemy, base: number) {
  const rank = run.powers.barrage
  if (!rank) return
  const { player } = run
  const heading = Math.atan2(target.y - player.y, target.x - player.x)
  const count = volleySize(run) + (run.shots % 3 === 0 ? mod(run, 'barrage:follow') : 0)
  const mainCore = run.build === 'barrage' ? run.coreRanks.barrage : 0
  const damage = base * (.65 + rank * .21) + mod(run, 'barrage:damage') + mainCore
  if (run.coreRanks.barrage && run.shots % 3 === 0) {
    for (let index = 0; index < 8; index++) {
      launchFragment(run, player, heading + index * Math.PI / 4, 4 + damage * 1.5, 290, Math.min(8, 1 + run.coreRanks.barrage))
    }
  }
  const pierce = mod(run, 'barrage:pierce') + Number(run.build === 'barrage')
  const reach = shotRange(run) * 1.3 * (1 + mod(run, 'barrage:reach'))
  const launch = (angle: number, central = false) => {
    const dx = Math.cos(angle)
    const dy = Math.sin(angle)
    run.rounds.push({
      x: player.x + dx * 14, y: player.y + dy * 14, dx, dy,
      reach, damage, pierce, hits: [],
      returnable: central && run.specialties.has('barrage'),
      conductive: central && hasSynergy(run, 'conductive'),
    })
  }
  for (let index = 0; index < count; index++) {
    const spread = index === 0 ? 0 : Math.ceil(index / 2) * (index % 2 ? -.12 : .12) * (1 - mod(run, 'barrage:focus'))
    launch(heading + spread, index === 0)
  }
  if (mainCore) {
    const flank = nearestTarget(run, target)
    if (!flank) return
    launch(Math.atan2(flank.y - player.y, flank.x - player.x))
    const other = nearestTarget(run, target, flank)
    if (other) launch(Math.atan2(other.y - player.y, other.x - player.x))
  }
}

function dischargeRound(run: Run, round: Round, source: Enemy) {
  round.conductive = false
  let next: Enemy | undefined
  let range = 100
  for (const enemy of run.enemies) {
    if (enemy === source || round.hits.includes(enemy)) continue
    const gap = distance(source, enemy)
    if (gap < range) {
      next = enemy
      range = gap
    }
  }
  if (!next) return
  shockEnemy(run, source, next, round.damage * .6, '#8deaff')
}

function finishRound(run: Run, index: number) {
  const round = run.rounds[index]!
  run.rounds.splice(index, 1)
  if (!round.returnable) return
  const heading = Math.atan2(run.player.y - round.y, run.player.x - round.x)
  launchFragment(run, round, heading, round.damage, distance(round, run.player) + 14, 2)
}

// Build a broad phase only for large volleys. Enemies can die during the
// volley, but never change position until all rounds have been processed.
function roundTargets(enemies: Enemy[]) {
  const size = 64
  const padding = hostiles.boss.radius
  const grid = new Map<number, Map<number, Enemy[]>>()
  for (const enemy of enemies) {
    const x = Math.floor(enemy.x / size)
    const y = Math.floor(enemy.y / size)
    let column = grid.get(x)
    if (!column) {
      column = new Map()
      grid.set(x, column)
    }
    const cell = column.get(y)
    if (cell) cell.push(enemy)
    else column.set(y, [enemy])
  }
  const nearby: Enemy[] = []
  return (round: Round, travel: number) => {
    nearby.length = 0
    const dx = round.dx * travel
    const dy = round.dy * travel
    const left = Math.floor((round.x + Math.min(0, dx) - padding) / size)
    const right = Math.floor((round.x + Math.max(0, dx) + padding) / size)
    const top = Math.floor((round.y + Math.min(0, dy) - padding) / size)
    const bottom = Math.floor((round.y + Math.max(0, dy) + padding) / size)
    for (let x = left; x <= right; x++) {
      const column = grid.get(x)
      if (!column) continue
      for (let y = top; y <= bottom; y++) {
        const cell = column.get(y)
        if (cell) nearby.push(...cell)
      }
    }
    return nearby
  }
}

function advanceRounds(run: Run, dt: number) {
  if (!run.rounds.length) return
  const query = run.rounds.length * run.enemies.length >= 1500 ? roundTargets(run.enemies) : null
  const step = 550 * dt * (1 + mod(run, 'barrage:speed'))
  const contacts: { enemy: Enemy; at: number }[] = []
  rounds: for (let i = run.rounds.length - 1; i >= 0; i--) {
    const round = run.rounds[i]!
    const travel = Math.min(round.reach, step)
    contacts.length = 0
    for (const enemy of query ? query(round, travel) : run.enemies) {
      if (enemy.hp <= 0 || round.hits.includes(enemy)) continue
      const x = enemy.x - round.x
      const y = enemy.y - round.y
      const radius = hostiles[enemy.kind].radius
      const side = x * round.dy - y * round.dx
      if (Math.abs(side) > radius) continue
      const along = x * round.dx + y * round.dy
      const half = Math.sqrt(radius * radius - side * side)
      if (along + half < 0 || along - half > travel) continue
      contacts.push({ enemy, at: Math.max(0, along - half) })
    }
    contacts.sort((a, b) => a.at - b.at)
    for (const { enemy: firstHit, at: firstAt } of contacts) {
      // Splash or chain damage from an earlier contact may have killed it.
      if (firstHit.hp <= 0) continue
      const armored = firstHit.kind === 'heavy' || firstHit.kind === 'elite' || firstHit.kind === 'boss'
      hitEnemy(run, firstHit, round.damage * (armored && !round.fragment ? 1 + mod(run, 'barrage:heavy') : 1))
      if (firstHit.hp <= 0 && !round.fragment && !round.inherited && run.build === 'barrage' && run.coreRanks.barrage) {
        run.player.hp = Math.min(run.player.maxHp, run.player.hp + .4)
      }
      if (round.conductive) dischargeRound(run, round, firstHit)
      const splash = round.fragment ? 0 : mod(run, 'barrage:splash')
      if (splash) {
        const nearby = run.enemies.filter(enemy => enemy !== firstHit && distance(enemy, firstHit) < 48)
        for (const target of nearby) hitEnemy(run, target, splash)
      }
      if (round.inherited && !round.hits.length) chainArc(run, firstHit, round.damage)
      if (round.pierce <= 0) {
        round.x += round.dx * firstAt
        round.y += round.dy * firstAt
        finishRound(run, i)
        continue rounds
      }
      round.hits.push(firstHit)
      round.pierce--
    }
    round.x += round.dx * travel
    round.y += round.dy * travel
    round.reach -= travel
    if (round.reach <= 0) {
      finishRound(run, i)
    }
  }
}

function interceptProjectiles(run: Run, radius: number) {
  const fight = run.bossFight
  if (!fight) return false
  const remaining = fight.projectiles.filter(shot => distance(shot, run.player) > radius)
  if (remaining.length === fight.projectiles.length) return false
  fight.projectiles = remaining
  showSynergy(run, { x: run.player.x, y: run.player.y, kind: 'intercept', radius, tint: '#abf5b0' })
  return true
}

function applyNova(run: Run, dt: number) {
  if (!run.powers.nova) return
  const echoWave = run.aftershock
  if (echoWave && run.elapsed >= echoWave.firesAt) {
    run.aftershock = null
    showSynergy(run, { ...echoWave, kind: 'burst', tint: builds.nova.tint })
    for (const enemy of run.enemies.slice()) {
      if (distance(enemy, echoWave) <= echoWave.radius) hitEnemy(run, enemy, echoWave.damage)
    }
    run.cues.add('nova')
  }
  run.novaIn -= dt
  if (run.novaIn > 0 || (run.build === 'nova' && run.aftershock)) return

  const radius = Math.min(210, 85 + run.powers.nova * 18) + mod(run, 'nova:radius') + (run.build === 'nova' ? 20 : 0)
  const targets = run.enemies.filter(enemy => distance(enemy, run.player) <= radius)
  const intercepted = hasSynergy(run, 'intercept') && interceptProjectiles(run, radius)
  if (!targets.length && !intercepted) return
  const charged = targets.find(target => (target.chargedUntil ?? 0) > run.elapsed)
  const origin = charged && { x: charged.x, y: charged.y }
  const damage = 4 + run.powers.nova * 2 + mod(run, 'nova:damage')
  const echo = run.coreRanks.nova
    ? targets.reduce<Enemy | null>((farthest, target) =>
      !farthest || distance(target, run.player) > distance(farthest, run.player) ? target : farthest, null)
    : null
  const echoOrigin = echo && { x: echo.x, y: echo.y }
  for (const target of targets) {
    const gap = distance(target, run.player) || 1
    const bonus = (target.kind === 'boss' || target.kind === 'elite' ? mod(run, 'nova:elite') : 0)
      + (targets.length >= 3 ? mod(run, 'nova:crowd') : 0)
      + (gap > radius * .6 ? mod(run, 'nova:edge') : 0)
    hitEnemy(run, target, damage * (1 + bonus))
    if (target.hp <= 0 || target.skill) continue
    const knock = 28 + mod(run, 'nova:knock')
    target.x += (target.x - run.player.x) / gap * knock
    target.y += (target.y - run.player.y) / gap * knock
  }
  if (charged && origin) {
    charged.chargedUntil = 0
    blastAt(run, charged, origin, 64, damage * .5, '#92b9ff')
  }
  if (echoOrigin) blastAt(run, null, echoOrigin, 112, damage * 2 + 6, powers.nova.tint)
  if (hasSynergy(run, 'novaShards')) {
    for (let index = 0; index < 4; index++) {
      launchFragment(run, run.player, index * Math.PI / 2, damage * .55, radius + 85)
    }
  }
  if (hasSynergy(run, 'twinNova')) {
    const ally = activeAllies(run.summons).reduce<Ally | null>((farthest, candidate) =>
      !farthest || distance(candidate, run.player) > distance(farthest, run.player) ? candidate : farthest, null)
    if (ally) blastAt(run, null, ally, 64, damage * .65, '#ceb1ff')
  }
  const cooldown = run.build === 'nova' ? Math.max(1.5, 2.7 - run.powers.nova * .25) : Math.max(2.2, 4.6 - run.powers.nova * .5)
  run.novaIn = cooldown * (1 - mod(run, 'nova:cooldown'))
  run.player.hp = Math.min(run.player.maxHp, run.player.hp + mod(run, 'nova:repair'))
  run.attackIn -= mod(run, 'nova:reset')
  if (run.specialties.has('nova')) {
    run.aftershock = { x: run.player.x, y: run.player.y, radius, damage: damage * .65, firesAt: run.elapsed + .6 }
  }
  run.wave = { x: run.player.x, y: run.player.y, radius, time: .35 }
  run.cues.add('nova')
}

function reflectBossRound(run: Run, shot: Point & { dx: number; dy: number }, damage: number) {
  if (run.reflectionIn > 0) return false
  run.reflectionIn = 2.5
  const angle = Math.atan2(-shot.dy, -shot.dx)
  launchFragment(run, shot, angle, damage * .65, 280)
  showSynergy(run, { x: run.player.x, y: run.player.y, kind: 'intercept', radius: 32, tint: '#ffaad6' })
  return true
}

function pulseShieldArc(run: Run) {
  if (run.shieldArcIn > 0 || !hasSynergy(run, 'shieldArc')) return
  const targets = run.enemies.filter(enemy => distance(enemy, run.player) <= 95)
  if (!targets.length) return
  run.shieldArcIn = 1.8
  for (const target of targets) shockEnemy(run, run.player, target, 6, '#92b9ff')
}

function applyPlayerDamage(run: Run, damage: number, dt: number) {
  if (run.hit && (run.hit.time -= dt) <= 0) run.hit = null
  if (damage <= 0) {
    if (run.shieldRechargeIn > 0) {
      run.shieldRechargeIn -= dt
      if (run.shieldRechargeIn <= 0 && run.shield < shieldCapacity(run)) {
        run.shield = shieldCapacity(run)
        run.player.hp = Math.min(run.player.maxHp, run.player.hp + mod(run, 'shield:repair'))
      }
    }
    return
  }

  run.shieldRechargeIn = Math.max(1, (run.coreRanks.shield ? 2.5 : 5) - mod(run, 'shield:recharge'))
  const absorbed = Math.min(run.shield, damage)
  run.shield -= absorbed
  if (absorbed > 0) {
    if (run.shield === 0) {
      if (run.specialties.has('shield')) {
        suppressEnemies(run, 1.2)
        run.cues.add('emp')
        showSynergy(run, { kind: 'intercept', x: run.player.x, y: run.player.y, radius: 145, tint: '#99ffe6' })
      }
      if (run.coreRanks.shield) {
        interceptProjectiles(run, 132)
        blastAt(run, null, run.player, 132, 12 + run.coreRanks.shield * 6, powers.shield.tint)
      }
      if (hasSynergy(run, 'counterShot')) run.counterReady = true
      if (hasSynergy(run, 'squadCover')) run.summons.coverIn = 1.5
    }
    pulseShieldArc(run)
  }
  const lost = Math.min(run.player.hp, damage - absorbed)
  run.player.hp -= lost
  if (run.hit) {
    run.hit.amount += lost
    if (run.hit.blocked && lost > 0) run.cues.add('hit')
    run.hit.blocked &&= lost === 0
  } else {
    run.hit = { amount: lost, time: playerHitDuration, blocked: lost === 0 }
    run.cues.add(lost > 0 ? 'hit' : 'shield')
  }
}

function collect(run: Run, drops: Point[], reach: number, dt: number, discardDistant = false, speed = 265) {
  let collected = 0
  for (let index = drops.length - 1; index >= 0; index--) {
    const cell = drops[index]!
    const gap = distance(cell, run.player)
    if (discardDistant && gap > 1300) {
      drops.splice(index, 1)
      continue
    }
    if (gap < reach) moveTowards(cell, run.player, speed * dt)
    if (distance(cell, run.player) < 18) {
      drops.splice(index, 1)
      collected++
    }
  }
  return collected
}

// Simulation ticks are independent of the screen refresh rate. Limit catch-up
// after a long stall and never spend leftover time across a draft or sector.
const tickSeconds = 1 / 60
export function advanceFrame(run: Run, seconds: number, direction: Point) {
  if (run.phase !== 'playing' || seconds <= 0) return false
  run.frameRemainder += Math.min(seconds, .25)
  // Report whether there is a new frame to draw on high-refresh displays.
  // A 60 Hz timestamp rounded just below 16.67 ms should not skip a paint.
  // Carry any borrowed time as a signed remainder so combat never speeds up.
  const steps = Math.floor((run.frameRemainder + .002) / tickSeconds)
  if (!steps) return false
  const sector = run.sector
  const cleared = run.cleared
  for (let step = 0; step < steps; step++) {
    run.frameRemainder -= tickSeconds
    advanceRun(run, tickSeconds, direction)
    if (run.phase !== 'playing' || run.sector !== sector || run.cleared !== cleared) {
      run.frameRemainder = 0
      break
    }
  }
  return true
}

export function advanceRun(run: Run, dt: number, direction: Point) {
  if (run.phase !== 'playing') return
  // Freeze the cleared arena before switching maps and starting the entry countdown.
  if (run.loadingRemaining > 0) {
    run.loadingRemaining -= dt
    if (run.loadingRemaining <= 1e-9) advanceSector(run, stageOrder[run.sector]!)
    return
  }
  if (run.entryRemaining > 0) {
    const waiting = Math.min(dt, run.entryRemaining)
    run.entryRemaining -= waiting
    dt -= waiting
    if (dt <= 0) return
  }

  const pressure = sectorPressure(run.sector)
  const elapsedBefore = run.elapsed
  advanceTimers(run, dt)
  const view = movePlayerAndRefreshWorld(run, direction, dt)
  spawnWave(run, view, pressure, dt)

  // Player and ally attacks can remove enemies before contact damage is evaluated.
  advanceWeapons(run, dt)
  advanceAllies(run, dt)
  resolveEnemyAttacks(run, pressure, elapsedBefore, dt)
  collectDropsAndSupplies(run, dt)
  resolveRunPhase(run)
}

type SectorPressure = ReturnType<typeof sectorPressure>

function advanceTimers(run: Run, dt: number) {
  run.elapsed += dt
  run.salvageIn = Math.max(0, run.salvageIn - dt)
  run.reflectionIn = Math.max(0, run.reflectionIn - dt)
  run.shieldArcIn = Math.max(0, run.shieldArcIn - dt)
  for (let index = run.synergyEffects.length - 1; index >= 0; index--) {
    if ((run.synergyEffects[index]!.time -= dt) <= 0) run.synergyEffects.splice(index, 1)
  }
  if (run.lastStation && (run.lastStation.time -= dt) <= 0) run.lastStation = null
  for (let i = run.defeats.length - 1; i >= 0; i--) {
    const defeat = run.defeats[i]!
    defeat.time -= dt
    if (defeat.time <= 0) run.defeats.splice(i, 1)
  }
  if (run.wave && (run.wave.time -= dt) <= 0) run.wave = null
  if (run.beam && (run.beam.time -= dt) <= 0) run.beam = null
}

function movePlayerAndRefreshWorld(run: Run, direction: Point, dt: number) {
  const { player } = run
  const speedMultiplier = run.shield > 0 ? 1 + mod(run, 'shield:speed') : 1
  const directionScale = Math.max(1, Math.hypot(direction.x, direction.y))
  const movement = player.speed * speedMultiplier * dt / directionScale

  // Resolve axes separately so the player can slide along a wall.
  const moveX = { x: player.x + direction.x * movement, y: player.y }
  if (direction.x && !crossesCover(run.world.covers, player, moveX, 10)) player.x = moveX.x
  const moveY = { x: player.x, y: player.y + direction.y * movement }
  if (direction.y && !crossesCover(run.world.covers, player, moveY, 10)) player.y = moveY.y
  const view = cameraOrigin(player)
  refreshWorld(run.world, view)
  for (let index = run.enemies.length - 1; index >= 0; index--) {
    const enemy = run.enemies[index]!
    if (enemy.kind !== 'boss' && distance(player, enemy) > 1250) run.enemies.splice(index, 1)
  }

  if (direction.x) player.facing = Math.sign(direction.x)
  return view
}

function spawnWave(run: Run, view: Point, pressure: SectorPressure, dt: number) {
  const stage = stages[run.stage]
  if (run.elapsed >= stage.bossAt && !run.bossSpawned) {
    const boss = hostiles.boss
    const maxHp = bossProfiles[run.stage].health
    run.enemies.push({ x: view.x + arena.width / 2, y: view.y + 18, hp: maxHp, maxHp, kind: 'boss', speed: boss.speed * pressure.speed })
    run.bossSpawned = true
    run.bossFight = createBossFight()
    run.cues.add('boss')
  }

  // Reserve one slot until the boss arrives. Ordinary waves stop at zero.
  if (run.elapsed >= stage.duration) return
  const capacity = pressure.capacity - Number(!run.bossSpawned)
  run.eliteIn -= dt
  if (run.eliteIn <= 0 && run.enemies.length < capacity) {
    spawnEnemy(run, 'elite')
    run.eliteIn = 11 + Math.random() * 5
  }
  run.spawnIn -= dt
  if (run.spawnIn <= 0) {
    const lateWave = Math.floor(run.elapsed / stage.duration * 4) * Math.floor((run.sector - 1) / 3)
    const group = Math.min(pressure.group + lateWave, capacity - run.enemies.length)
    for (let count = 0; count < group; count++) spawnEnemy(run)
    run.spawnIn = Math.max(.32, (stage.cadence - .14 - run.elapsed * .01) * pressure.cadence)
  }
}

function advanceWeapons(run: Run, dt: number) {
  const cooldownOverrun = run.attackIn > 0 ? Math.min(0, run.attackIn - dt) : 0
  run.attackIn -= dt
  advanceRounds(run, dt)
  if (run.followUps.length) advanceFollowUps(run)
  if (run.attackIn <= 1e-9) {
    fire(run)
    // Keep only the fractional overrun of the current cooldown, never bank idle time.
    run.attackIn = run.attackIn > 1e-9 ? run.attackIn + cooldownOverrun : 0
  }
  applyNova(run, dt)
}

function advanceAllies(run: Run, dt: number) {
  const { player, summons } = run
  if (!summons.units.length && !summons.boss && !summons.lastHit) return

  advanceSummons(summons, player, run.enemies, dt, {
    damage: mod(run, 'summon:damage'),
    blastRadius: mod(run, 'summon:blastRadius'),
    speed: mod(run, 'summon:speed'),
    reach: mod(run, 'summon:reach'),
    repair: mod(run, 'summon:repair'),
    cadence: mod(run, 'summon:cadence'),
    leash: shotRange(run),
  }, {
    move: moveTowards,
    hit(ally, target, impact) {
      if (ally.kind === 'boss') shockEnemy(run, ally, target, impact, commanderTypes[ally.variant].tint)
      else hitEnemy(run, target, impact)
    },
    shoot(ally, target, range) {
      const heading = target ? Math.atan2(target.y - ally.y, target.x - ally.x) : player.facing > 0 ? 0 : Math.PI
      const base = player.damage + mod(run, 'primary:damage')
      launchAllyRound(run, ally, heading, primaryDamage(run, target, base), range)
    },
    commanderVolley(ally, target) {
      const rank = run.coreRanks.summon
      if (!rank) return
      const count = Math.min(16, 6 + rank * 2)
      const damage = commanderTypes[ally.variant].damage * (.5 + .05 * rank)
      const angle = Math.atan2(target.y - ally.y, target.x - ally.x)
      for (let index = 0; index < count; index++) {
        launchAllyRound(run, ally, angle + index * Math.PI * 2 / count, damage, 280, 1)
      }
      run.cues.add('shot')
    },
    bomb(target, radius, impact) {
      run.cues.add('bomb')
      blastAt(run, null, target, radius, impact, '#ffc687')
    },
    enemyRadius: enemy => hostiles[enemy.kind].radius,
  })
}

function pursuitTarget(enemy: Enemy, player: Point, elapsed: number): Point {
  const { flank } = enemy
  if (!flank || elapsed >= flank.until) return player
  const angle = flank.angle + elapsed * .14
  return {
    x: player.x + Math.cos(angle) * flank.radius,
    y: player.y + Math.sin(angle) * flank.radius,
  }
}

function resolveEnemyAttacks(run: Run, pressure: SectorPressure, elapsedBefore: number, dt: number) {
  const { player } = run
  let contactDamage = 0
  let skillDamage = 0
  const retaliate: Enemy[] = []
  const empActive = run.empUntil > run.elapsed
  const allies = activeAllies(run.summons)
  const allyArmor = mod(run, 'summon:armor')
  if (dt > 0 && run.enemies.length >= 28) spreadCrowd(run.enemies)
  for (const enemy of run.enemies) {
    if (empActive && enemy.kind !== 'boss') continue
    const slow = (enemy.slowedUntil ?? 0) > run.elapsed ? mod(run, 'arc:slow') : 0
    let allyTarget: Ally | undefined
    let nearest = distance(enemy, player)
    for (const ally of allies) {
      const gap = distance(enemy, ally)
      if (ally.hp > 0 && gap < nearest) {
        allyTarget = ally
        nearest = gap
      }
    }
    if (!allyTarget && !enemy.skill && run.elapsed >= run.nextSkillAt && nearest > 25) {
      prepareEnemySkill(run, enemy, nearest)
    }
    if (enemy.skill) {
      skillDamage += resolveEnemySkill(run, enemy, enemy.skill)
      continue
    }
    const victim = allyTarget ?? pursuitTarget(enemy, player, run.elapsed)
    moveTowards(enemy, victim, enemy.speed * dt * (1 - slow) * (empActive ? .5 : 1))
    const type = hostiles[enemy.kind]
    for (const ally of allies) {
      if (ally.hp > 0 && distance(enemy, ally) <= type.radius + allyRadius(ally)) {
        const previousHit = run.summons.lastHit
        damageAlly(run.summons, ally, type.impact * dt * pressure.impact * .75, allyArmor)
        if (run.summons.lastHit !== previousHit) run.cues.add('allyHit')
      }
    }
    if (distance(enemy, player) < type.radius + 5) {
      contactDamage += type.impact * dt
      if (run.shield > 0 && mod(run, 'shield:thorns') > 0) retaliate.push(enemy)
    }
  }

  const laneDamage = pulseDamage(run, elapsedBefore, dt)
  const barrageDamage = advanceBossAttacks(run, dt)
  const skillImpact = skillDamage * (1 - mod(run, 'shield:pulse'))
  // Sector scaling applies to contact and lane damage only.
  const incoming = (contactDamage + laneDamage) * pressure.impact + barrageDamage + skillImpact
  const defense = (1 - player.armor) * (1 - mod(run, 'shield:armor'))
    * (run.shield <= 0 ? 1 - mod(run, 'shield:empty') : 1)
    * (run.wave ? 1 - mod(run, 'nova:guard') : 1)
  applyPlayerDamage(run, incoming * defense, dt)
  for (const enemy of retaliate) hitEnemy(run, enemy, mod(run, 'shield:thorns') * dt)
}

function pulseDamage(run: Run, elapsedBefore: number, dt: number) {
  const lane = pulseLane(run)
  if (lane && elapsedBefore < lane.phaseStart) {
    run.cues.add(lane.active ? 'discharge' : 'charge')
  }
  if (!lane?.active || !lane.inside) return 0
  return 24 * dt * (1 - mod(run, 'shield:pulse'))
}

function advanceBossAttacks(run: Run, dt: number) {
  if (!run.bossFight) return 0
  const boss = run.enemies.find(enemy => enemy.kind === 'boss')
  if (!boss) return 0

  const reflect = run.shield > 0 && !run.reflectionIn && hasSynergy(run, 'reflection')
  return advanceBossFight(
    run.bossFight, bossProfiles[run.stage], boss, run.player, dt,
    reflect ? (shot, impact) => reflectBossRound(run, shot, impact) : undefined,
    (from, to, radius) => crossesCover(run.world.covers, from, to, radius),
  )
}

function collectDropsAndSupplies(run: Run, dt: number) {
  const { player } = run
  // An active magnet pulls every XP cell on the map, faster so distant ones still arrive in time.
  const magnetOn = magnetRemaining(run) > 0
  run.xp += collect(run, run.cells, magnetOn ? Infinity : 70 + player.magnet, dt, true, magnetOn ? 520 : 265)
  run.pendingCores += collect(run, run.powerDrops, 102 + player.magnet, dt)
  for (const pickup of run.world.pickups) {
    if (!player.hp || distance(player, pickup) > 21 || (pickup.kind === 'repair' && player.hp >= player.maxHp)) continue
    if (pickup.kind === 'repair') player.hp = Math.min(player.maxHp, player.hp + player.maxHp * .18)
    else if (pickup.kind === 'magnet') run.magnetUntil = Math.max(run.magnetUntil, run.elapsed + magnetDuration)
    else suppressEnemies(run, 3)
    run.cues.add(pickup.kind === 'magnet' ? 'supply' : pickup.kind)
    consumePickup(run.world, pickup.id)
  }
}

function resolveRunPhase(run: Run) {
  // Death takes precedence over choices. Resolve pending cores before changing sectors.
  if (run.player.hp === 0) run.phase = 'lost'
  else if (run.pendingCores > 0) run.phase = 'power'
  else if (run.elapsed >= stages[run.stage].duration && run.bossDown) {
    run.cleared = run.sector
    if (run.sector < stageCount) run.loadingRemaining = 1
    else run.phase = 'won'
  } else if (run.xp >= run.goal) offerUpgrade(run)
}

export function chooseUpgrade(run: Run, upgrade: Upgrade) {
  if (run.phase !== 'upgrade') return
  if (upgrade === 'power') run.player.damage++
  if (upgrade === 'rate') run.player.interval = Math.max(.22, run.player.interval * .81)
  if (upgrade === 'range') run.player.range = Math.min(235, run.player.range + 24)
  if (upgrade === 'speed') run.player.speed = Math.min(285, run.player.speed + 27)
  if (upgrade === 'repair') run.player.hp = Math.min(run.player.maxHp, run.player.hp + run.player.maxHp * .30)
  if (upgrade === 'armor') run.player.armor = Math.min(.52, run.player.armor + .14)
  run.generalRanks[upgrade] = (run.generalRanks[upgrade] ?? 0) + 1
  completeUpgrade(run)
}

export function choosePower(run: Run, power: PowerId) {
  if (run.phase !== 'power' || run.pendingCores < 1) return
  run.coreRanks[power]++
  if (power !== 'primary' && power !== 'summon') run.powers[power]++
  run.cores++
  run.pendingCores--
  if (power === 'shield') run.shield = shieldCapacity(run)
  if (power === 'summon') summonCommander(run.summons, run.player)
  if (run.pendingCores > 0) return
  if (run.xp >= run.goal) offerUpgrade(run)
  else run.phase = 'playing'
}
