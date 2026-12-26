import { arena, stages, type Point, type StageId } from './survival.ts'

import { floorPlan } from './floorPlan.ts'
import { randomInChunk } from './world.ts'

const pixel = 2
const floors = new Map<string, HTMLCanvasElement>()
const maxCachedFloors = 16

function buildFloor(id: StageId, seed: number, column: number, row: number) {
  const stage = stages[id]
  const { width, height } = arena
  const panels = floorPlan(id, seed, column, row)
  const texture = randomInChunk(seed ^ 0x6edc37b9, column, row)
  const bitmap = document.createElement('canvas')
  bitmap.width = width / pixel
  bitmap.height = height / pixel
  const ctx = bitmap.getContext('2d')
  if (!ctx) return bitmap

  ctx.scale(1 / pixel, 1 / pixel)
  const paint = (color: string, x: number, y: number, w: number, h: number) => {
    ctx.fillStyle = color
    ctx.fillRect(x, y, w, h)
  }
  const shadow = '#060e19'
  const trace = stage.tint + '36'
  const diode = stage.tint + '63'
  paint(stage.floor, 0, 0, width, height)

  for (let y = 0; y < height; y += 46) {
    for (let x = 0; x < width; x += 40) {
      const tile = texture()
      paint(tile < .28 ? '#ffffff09' : '#060e192f', x + 2, y + 2, 36, 42)
      paint('#060e1942', x + 4, y + 42, 32, 2)
      if (tile < .35) {
        paint(stage.line, x + 6, y + 6, 2, 2)
        paint(stage.line, x + 32, y + 36, 2, 2)
      }
    }
  }

  for (const { bounds: [x, y, w, h], pattern } of panels) {
    paint('#060e1948', x + 4, y + 6, w, h)
    paint(shadow, x, y, w, h)
    paint(stage.line, x + 2, y + 2, w - 4, h - 4)
    paint(stage.floor, x + 4, y + 4, w - 8, h - 8)
    paint(trace, x + 6, y + 4, w - 12, 2)

    if (pattern === 'core' || pattern === 'fan') {
      const size = Math.floor(Math.min(w, h) / 16) * 8
      const cx = Math.floor((x + w / 2) / 2) * 2
      const cy = Math.floor((y + h / 2) / 2) * 2
      for (let band = -size / 2; band < size / 2; band += 4) {
        const inset = Math.max(0, Math.abs(band + 2) - size / 4)
        const run = size - inset * 2
        paint(stage.line, cx - run / 2, cy + band, run, 4)
        paint(shadow, cx - run / 2 + 4, cy + band, run - 8, 2)
      }
      paint(trace, cx - size / 2, cy - 2, size, 4)
      paint(trace, cx - 2, cy - size / 2, 4, size)
      paint(diode, cx - 6, cy - 6, 12, 12)
      paint(stage.floor, cx - 2, cy - 2, 4, 4)
    } else if (pattern === 'track' || pattern === 'grate') {
      const vertical = h > w
      const span = vertical ? h : w
      for (let offset = 10; offset < span - 8; offset += 10) {
        const color = pattern === 'grate' ? stage.line : trace
        if (vertical) paint(color, x + 10, y + offset, w - 20, 2)
        else paint(color, x + offset, y + 10, 2, h - 20)
      }
      if (vertical) {
        paint(trace, x + 10, y + 8, 2, h - 16)
        paint(trace, x + w - 12, y + 8, 2, h - 16)
      } else {
        paint(trace, x + 8, y + 10, w - 16, 2)
        paint(trace, x + 8, y + h - 12, w - 16, 2)
      }
    } else {
      const moduleWidth = pattern === 'crate' ? 36 : pattern === 'switch' ? 24 : 28
      for (let oy = 10; oy + 20 < h - 4; oy += pattern === 'rack' ? 22 : 30) {
        for (let ox = 8; ox + moduleWidth <= w - 6; ox += moduleWidth + 6) {
          paint(shadow, x + ox + 2, y + oy + 4, moduleWidth, 16)
          paint(stage.line, x + ox, y + oy, moduleWidth, 16)
          paint(trace, x + ox + 2, y + oy + 2, moduleWidth - 4, 2)
          if (pattern === 'crate') paint(shadow, x + ox + moduleWidth / 2 - 2, y + oy + 4, 4, 10)
          else if (pattern === 'cell') paint(diode, x + ox + 4, y + oy + 8, moduleWidth - 12, 4)
          else paint(diode, x + ox + moduleWidth - 8, y + oy + 8, 4, 4)
        }
      }
    }
  }

  return bitmap
}

function terrainBitmap(stage: StageId, seed: number, column: number, row: number) {
  const key = `${stage}:${seed}:${column}:${row}`
  const cached = floors.get(key)
  if (cached) {
    floors.delete(key)
    floors.set(key, cached)
    return cached
  }

  const bitmap = buildFloor(stage, seed, column, row)
  if (floors.size >= maxCachedFloors) {
    const oldest = floors.keys().next().value
    if (oldest !== undefined) floors.delete(oldest)
  }
  floors.set(key, bitmap)
  return bitmap
}

export function drawPixelFloor(ctx: CanvasRenderingContext2D, stage: StageId, seed: number, view: Point) {
  ctx.save()
  ctx.imageSmoothingEnabled = false
  const { width, height } = arena
  for (let row = Math.floor(view.y / height); row * height < view.y + height; row++) {
    for (let column = Math.floor(view.x / width); column * width < view.x + width; column++) {
      ctx.drawImage(terrainBitmap(stage, seed, column, row), column * width, row * height, width, height)
    }
  }
  ctx.restore()
}
