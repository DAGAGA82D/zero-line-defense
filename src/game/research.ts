export const researchNodes = {
  barrel: { name: '強化槍管', effect: '開局普攻傷害 +0.4', cost: 1, requires: null },
  rapidCoils: { name: '縮時線圈', effect: '開局普攻間隔縮短 8%', cost: 2, requires: 'barrel' },
  rangefinder: { name: '工業測距儀', effect: '開局射程 +16', cost: 3, requires: 'rapidCoils' },
  treads: { name: '輕量履帶', effect: '開局移動速度 +10', cost: 1, requires: null },
  collector: { name: '回收天線', effect: '開局拾取距離 +16', cost: 2, requires: 'treads' },
  recovery: { name: '預充電池', effect: '開局自帶 1 點能量', cost: 3, requires: 'collector' },
  frame: { name: '厚壁機架', effect: '開局機體上限 +12', cost: 1, requires: null },
  plating: { name: '緩衝鋼板', effect: '開局減傷 6%', cost: 2, requires: 'frame' },
  reserve: { name: '備用屏障', effect: '開局取得可充能的 10 點護盾', cost: 3, requires: 'plating' },
} as const

export const researchBranches = [
  { name: '火力', tint: '#ffacd6', nodes: ['barrel', 'rapidCoils', 'rangefinder'] },
  { name: '機動', tint: '#a6dcff', nodes: ['treads', 'collector', 'recovery'] },
  { name: '生存', tint: '#a9efb1', nodes: ['frame', 'plating', 'reserve'] },
] as const

export type ResearchId = keyof typeof researchNodes
export type Research = { points: number; unlocked: ResearchId[] }

export const researchKey = 'factory-survival-research-v1'
export const createResearch = (): Research => ({ points: 0, unlocked: [] })

export function readResearch(raw: string | null): Research {
  if (!raw) return createResearch()
  try {
    const data = JSON.parse(raw)
    if (!data || !Array.isArray(data.unlocked)) return createResearch()
    const unlocked: ResearchId[] = []
    for (const branch of researchBranches) {
      for (const id of branch.nodes) {
        if (!data.unlocked.includes(id)) break
        unlocked.push(id)
      }
    }
    const points = Number.isSafeInteger(data.points) && data.points >= 0 ? data.points : 0
    return { points, unlocked }
  } catch {
    return createResearch()
  }
}

export function rewardClear(research: Research): Research {
  return { ...research, points: research.points + 1 }
}

export function canBuyResearch(research: Research, id: ResearchId) {
  const node = researchNodes[id]
  return !research.unlocked.includes(id) && research.points >= node.cost
    && (!node.requires || research.unlocked.includes(node.requires))
}

export function buyResearch(research: Research, id: ResearchId): Research | null {
  if (!canBuyResearch(research, id)) return null
  return { points: research.points - researchNodes[id].cost, unlocked: [...research.unlocked, id] }
}

export function researchBonuses(research: Research) {
  const has = (id: ResearchId) => research.unlocked.includes(id)
  return {
    damage: has('barrel') ? .4 : 0,
    interval: has('rapidCoils') ? .92 : 1,
    range: has('rangefinder') ? 16 : 0,
    speed: has('treads') ? 10 : 0,
    magnet: has('collector') ? 16 : 0,
    xp: has('recovery') ? 1 : 0,
    health: has('frame') ? 12 : 0,
    armor: has('plating') ? .06 : 0,
    shield: has('reserve') ? 10 : 0,
  }
}

export type ResearchBonuses = ReturnType<typeof researchBonuses>
