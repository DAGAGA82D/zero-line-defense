import { arena, nearbyStation, stationTypes, type Run, type StationKind } from './survival.ts'

export function drawStations(ctx: CanvasRenderingContext2D, run: Run, reducedMotion: boolean) {
  const active = nearbyStation(run)
  ctx.save()
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.font = '650 12px system-ui'
  ctx.lineJoin = 'round'
  for (const station of run.stations) {
    const { x, y, kind, used } = station
    const spec = stationTypes[kind]
    const nearby = !used && active === station && run.phase === 'playing'
    const color = used ? '#8495a6' : spec.tint

    ctx.strokeStyle = color + (nearby ? 'bb' : '54')
    ctx.fillStyle = color + (nearby ? '18' : '07')
    ctx.lineWidth = nearby ? 2 : 1
    ctx.beginPath()
    ctx.arc(x, y, nearby ? 27 : 23, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()

    drawStationIcon(ctx, x, y, used ? 'used' : kind, color)

    ctx.fillStyle = '#101a27e8'
    ctx.fillRect(x - 39, y + 19, 78, 16)
    ctx.fillStyle = color
    ctx.fillText(used ? '已使用' : spec.name, x, y + 27)
  }
  ctx.restore()

  drawStationPulse(ctx, run, reducedMotion)
}

// The station badge: a rounded box with a glyph. Field pickups reuse it so both read the same.
export function drawStationIcon(ctx: CanvasRenderingContext2D, x: number, y: number, kind: StationKind | 'used', color: string) {
  ctx.save()
  ctx.lineJoin = 'round'
  ctx.fillStyle = '#122438'
  ctx.strokeStyle = color
  ctx.lineWidth = 1.4
  ctx.beginPath()
  ctx.roundRect(x - 13, y - 13, 26, 26, 5)
  ctx.fill()
  ctx.stroke()
  ctx.beginPath()
  if (kind === 'used') {
    ctx.moveTo(x - 5, y)
    ctx.lineTo(x - 1, y + 4)
    ctx.lineTo(x + 6, y - 5)
  } else if (kind === 'repair') {
    ctx.moveTo(x - 6, y)
    ctx.lineTo(x + 6, y)
    ctx.moveTo(x, y - 6)
    ctx.lineTo(x, y + 6)
  } else if (kind === 'supply') {
    ctx.moveTo(x - 6, y - 6)
    ctx.lineTo(x - 6, y)
    ctx.arc(x, y, 6, Math.PI, 0, true)
    ctx.lineTo(x + 6, y - 6)
    ctx.moveTo(x - 8, y - 3)
    ctx.lineTo(x - 4, y - 3)
    ctx.moveTo(x + 4, y - 3)
    ctx.lineTo(x + 8, y - 3)
  } else {
    ctx.moveTo(x + 1, y - 7)
    ctx.lineTo(x - 5, y + 1)
    ctx.lineTo(x + 1, y + 1)
    ctx.lineTo(x - 1, y + 7)
    ctx.lineTo(x + 6, y - 2)
    ctx.lineTo(x, y - 2)
    ctx.closePath()
  }
  ctx.stroke()
  ctx.restore()
}

function drawStationPulse(ctx: CanvasRenderingContext2D, run: Run, reducedMotion: boolean) {
  const effect = run.lastStation
  if (!effect || effect.time < 1.03) return
  const progress = (1.65 - effect.time) / .62
  const maxRadius = effect.kind === 'emp' ? Math.hypot(arena.width, arena.height) : 76
  const radius = reducedMotion ? 33 : 19 + Math.max(0, progress) * maxRadius
  ctx.save()
  ctx.globalAlpha = Math.max(0, 1 - progress) * .65
  ctx.strokeStyle = stationTypes[effect.kind].tint
  ctx.lineWidth = 2
  ctx.beginPath()
  ctx.arc(effect.x, effect.y, radius, 0, Math.PI * 2)
  ctx.stroke()
  ctx.restore()
}
