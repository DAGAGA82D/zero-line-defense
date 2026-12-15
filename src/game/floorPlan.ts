import type { StageId } from './survival.ts'
import { arena, randomInChunk } from './world.ts'

type Bounds = readonly [x: number, y: number, width: number, height: number]
type Pattern = 'track' | 'grate' | 'core' | 'rack' | 'crate' | 'fan' | 'cell' | 'switch' | 'console'

const equipment: Record<StageId, readonly Pattern[]> = {
  service: ['track', 'grate', 'rack', 'crate', 'track'],
  cooling: ['grate', 'fan', 'track', 'console', 'grate'],
  reactor: ['core', 'grate', 'fan', 'console', 'core'],
  relayDeck: ['rack', 'console', 'track', 'switch', 'rack'],
  storage: ['crate', 'rack', 'track', 'grate', 'crate'],
  turbine: ['fan', 'track', 'grate', 'core', 'fan'],
  battery: ['cell', 'switch', 'console', 'rack', 'cell'],
  switchyard: ['switch', 'track', 'cell', 'grate', 'switch'],
  control: ['console', 'rack', 'core', 'track', 'console'],
  command: ['core', 'console', 'switch', 'fan', 'core'],
}

type FloorPanel = { bounds: Bounds; pattern: Pattern }

export function floorPlan(stage: StageId, seed: number, column: number, row: number) {
  const random = randomInChunk(seed ^ 0x53a9a34d, column, row)
  const even = (value: number) => Math.floor(value / 2) * 2
  const patterns = equipment[stage]
  const panels: FloorPanel[] = []

  function partition([x, y, width, height]: Bounds, depth: number) {
    const canSplitWidth = width >= 280
    const canSplitHeight = height >= 238
    if (depth < 3 && (canSplitWidth || canSplitHeight) && (depth < 2 || random() < .38)) {
      const vertical = canSplitWidth && (!canSplitHeight || random() < .55)
      const span = vertical ? width : height
      const minimum = vertical ? 132 : 110
      const split = even(minimum + random() * (span - 2 * minimum))
      if (vertical) {
        partition([x, y, split, height], depth + 1)
        partition([x + split, y, width - split, height], depth + 1)
      } else {
        partition([x, y, width, split], depth + 1)
        partition([x, y + split, width, height - split], depth + 1)
      }
      return
    }

    const left = even(12 + random() * 24)
    const top = even(12 + random() * 24)
    const w = even((width - left - 14) * (.64 + random() * .36))
    const h = even((height - top - 14) * (.64 + random() * .36))
    const pattern = patterns[Math.floor(random() * patterns.length)]!
    panels.push({ bounds: [x + left, y + top, w, h], pattern })
  }

  partition([0, 0, arena.width, arena.height], 0)
  return panels
}
