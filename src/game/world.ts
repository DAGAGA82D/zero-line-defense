import type { Point } from './survival.ts'

export const arena = { width: 800, height: 460 }
const chunk = { width: 400, height: 230 }
export type Cover = Point & { width: number; height: number }
export const pickupKinds = ['repair', 'magnet', 'emp'] as const
export type PickupKind = typeof pickupKinds[number]
type Pickup = Point & { id: string; kind: PickupKind }
// Field buffs are rare: roughly one in every dozen map chunks (a chunk is a quarter screen).
const pickupChance = .08

export function cameraOrigin(player: Point): Point {
  return {
    x: Math.floor(player.x - Math.min(480, Math.max(320, player.x))),
    y: Math.floor(player.y - Math.min(280, Math.max(180, player.y))),
  }
}

export function createWorld(seed = Math.floor(Math.random() * 0x100000000)) {
  return { seed, loadedAt: '', covers: [] as Cover[], pickups: [] as Pickup[], collected: new Set<string>() }
}

type World = ReturnType<typeof createWorld>

export function randomInChunk(seed: number, x: number, y: number) {
  let state = (seed + Math.imul(x, 374761393) + Math.imul(y, 668265263)) | 0
  return () => {
    state = (state + 0x9e3779b9) | 0
    let value = Math.imul(state ^ (state >>> 16), 0x21f0aaad)
    value = Math.imul(value ^ (value >>> 15), 0x735a2d97)
    return ((value ^ (value >>> 15)) >>> 0) / 0x100000000
  }
}

export function refreshWorld(world: World, view: Point) {
  const left = Math.floor(view.x / chunk.width)
  const top = Math.floor(view.y / chunk.height)
  const key = `${left}:${top}`
  if (key === world.loadedAt) return
  world.loadedAt = key
  const covers: Cover[] = []
  const pickups: Pickup[] = []
  // Include one chunk beyond the visible area so enemies and projectiles enter naturally.
  for (let row = top - 1; row <= top + 3; row++) {
    for (let column = left - 1; column <= left + 3; column++) {
      if (row >= 0 && row < 2 && column >= 0 && column < 2) continue
      const random = randomInChunk(world.seed, column, row)
      const x = column * chunk.width
      const y = row * chunk.height
      if (random() < .83) {
        const vertical = random() < .5
        covers.push({
          x: x + 30 + Math.floor(random() * 90),
          y: y + 36 + Math.floor(random() * 90),
          width: vertical ? 24 : 74,
          height: vertical ? 64 : 24,
        })
      }
      const id = `${column}:${row}`
      if (!world.collected.has(id) && random() < pickupChance) {
        pickups.push({ id, kind: pickupKinds[Math.floor(random() * pickupKinds.length)]!,
          x: x + 229 + Math.floor(random() * 123), y: y + 45 + Math.floor(random() * 140) })
      }
    }
  }
  world.covers = covers
  world.pickups = pickups
}

export function consumePickup(world: World, id: string) {
  world.collected.add(id)
  world.pickups = world.pickups.filter(pickup => pickup.id !== id)
}

// Test the full flight segment so fast shots cannot skip over a barrier.
export function crossesCover(covers: readonly Cover[], start: Point, end: Point, padding = 0) {
  return covers.some(cover => {
    let near = 0
    let far = 1
    for (const axis of ['x', 'y'] as const) {
      const low = cover[axis] - padding
      const high = cover[axis] + (axis === 'x' ? cover.width : cover.height) + padding
      const delta = end[axis] - start[axis]
      if (!delta) {
        if (start[axis] < low || start[axis] > high) return false
        continue
      }
      const first = (low - start[axis]) / delta
      const last = (high - start[axis]) / delta
      near = Math.max(near, Math.min(first, last))
      far = Math.min(far, Math.max(first, last))
      if (near > far) return false
    }
    return true
  })
}
