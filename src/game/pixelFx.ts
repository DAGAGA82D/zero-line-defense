// Pixel-grid primitives for attack effects. They share the 3px cell size of the sprites in
// pixelSprites.ts, so shots, rings and blasts look like the units drawn beside them.
// Each primitive only adds cells to the current path; paint() fills them once, so
// overlapping cells never double their alpha.

export const px = 3
export const ink = '#101523'

const full = Math.PI * 2
const snap = (value: number) => Math.floor(value / px) * px

export function cell(ctx: CanvasRenderingContext2D, x: number, y: number, size = 1) {
  const span = size * px
  ctx.rect(snap(x - (span - px) / 2), snap(y - (span - px) / 2), span, span)
}

export function line(ctx: CanvasRenderingContext2D, x0: number, y0: number, x1: number, y1: number, size = 1, dash?: readonly [number, number]) {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) / px))
  for (let step = 0; step <= steps; step++) {
    if (dash && step % (dash[0] + dash[1]) >= dash[0]) continue
    const t = step / steps
    cell(ctx, x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, size)
  }
}

// dash: [on, off] lengths in cells, offset shifts the pattern for marching dashes.
export function arc(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, start = 0, end = full,
  size = 1, dash?: readonly [number, number], offset = 0) {
  const steps = Math.max(8, Math.ceil(Math.abs(end - start) * radius / px))
  for (let step = 0; step <= steps; step++) {
    if (dash && (step + Math.round(offset)) % (dash[0] + dash[1]) >= dash[0]) continue
    const angle = start + (end - start) * step / steps
    cell(ctx, x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, size)
  }
}

export function ring(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, size = 1, dash?: readonly [number, number], offset = 0) {
  arc(ctx, x, y, radius, 0, full, size, dash, offset)
}

export function disc(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  for (let row = snap(y - radius); row <= y + radius; row += px) {
    const half = Math.sqrt(Math.max(0, radius * radius - (row + px / 2 - y) ** 2))
    if (half < px / 2) continue
    const left = snap(x - half)
    ctx.rect(left, row, snap(x + half) - left + px, px)
  }
}

// A straight strip of cells starting at (x, y), heading along angle.
export function band(ctx: CanvasRenderingContext2D, x: number, y: number, angle: number, length: number, width: number) {
  const cos = Math.cos(angle)
  const sin = Math.sin(angle)
  const step = px * .7
  for (let along = 0; along <= length; along += step) {
    for (let across = -width / 2; across <= width / 2; across += step) {
      cell(ctx, x + cos * along - sin * across, y + sin * along + cos * across)
    }
  }
}

export function paint(ctx: CanvasRenderingContext2D, color: string, draw: () => void) {
  ctx.beginPath()
  draw()
  ctx.fillStyle = color
  ctx.fill()
}

// Fades in a few hard steps instead of a smooth ramp, like sprite-sheet animation.
export const steppedAlpha = (value: number) => Math.max(0, Math.min(1, Math.ceil(value * 4) / 4))
export const snapRadius = (radius: number) => Math.round(radius / px) * px
