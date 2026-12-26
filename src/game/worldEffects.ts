import { arena, stationTypes, type Point, type PulseLane, type Run, type StationKind } from './survival.ts'
import { drawStationIcon } from './stationEffects.ts'
import type { PickupKind } from './world.ts'

const pickupStations: Record<PickupKind, StationKind> = { repair: 'repair', magnet: 'supply', emp: 'emp' }

export function drawWorldObjects(ctx: CanvasRenderingContext2D, run: Run, view: Point) {
  const visible = (x: number, y: number, margin: number) =>
    x > view.x - margin && x < view.x + arena.width + margin && y > view.y - margin && y < view.y + arena.height + margin

  ctx.save()
  for (const cover of run.world.covers) {
    const { x, y, width, height } = cover
    if (!visible(x, y, 80)) continue
    ctx.fillStyle = '#040912'
    ctx.fillRect(x + 4, y + 6, width, height)
    ctx.fillStyle = '#628098'
    ctx.fillRect(x, y, width, height)
    ctx.fillStyle = '#27384b'
    ctx.fillRect(x + 3, y + 3, width - 6, height - 6)
    ctx.fillStyle = '#a8bdc8'
    ctx.fillRect(x + 4, y + 4, width - 8, 3)
    ctx.fillStyle = '#eac477'
    for (let stripe = 6; stripe + 6 <= width; stripe += 12) ctx.fillRect(x + stripe, y + height - 7, 6, 3)
    ctx.fillStyle = '#0b1420'
    ctx.fillRect(x + 6, y + 10, width - 12, 5)
  }

  for (const pickup of run.world.pickups) {
    const { x, y, kind } = pickup
    if (!visible(x, y, 30)) continue
    // Same badge as the matching start-area station, with a faint halo so it stands out on the floor.
    const station = pickupStations[kind]
    const tint = stationTypes[station].tint
    ctx.fillStyle = tint + '12'
    ctx.strokeStyle = tint + '66'
    ctx.lineWidth = 1
    ctx.beginPath()
    ctx.arc(x, y, 20, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    drawStationIcon(ctx, x, y, station, tint)
  }
  ctx.restore()
}

// Draw both edges in world coordinates so the warning stays aligned during camera movement.
export function drawPulseLane(ctx: CanvasRenderingContext2D, lane: PulseLane, view: Point, still: boolean) {
  const { active, progress, width } = lane
  const tint = active ? '#ff515a' : '#ffbf42'
  const height = arena.height
  const motion = still ? 0 : progress
  ctx.save()
  ctx.translate(lane.x, view.y)
  ctx.beginPath()
  ctx.rect(0, 0, width, height)
  ctx.clip()
  const light = ctx.createLinearGradient(0, 0, width, 0)
  light.addColorStop(0, tint + '96')
  light.addColorStop(.25, tint + '36')
  light.addColorStop(.5, active ? '#ff75666e' : '#ffb34020')
  light.addColorStop(.75, tint + '36')
  light.addColorStop(1, tint + '96')
  ctx.fillStyle = light
  ctx.fillRect(0, 0, width, height)

  if (active) {
    // A single continuous arc, with short alternating branches to the rails.
    ctx.beginPath()
    for (let i = -1; i <= Math.ceil(height / 16) + 1; i++) {
      const y = i * 16 - view.y % 16
      const x = width / 2 + Math.round(Math.sin((i + Math.trunc(view.y / 16)) * 2.4 + motion * 17) * 5) * 2
      ctx.lineTo(x, y)
      if (i % 5 === 0) {
        ctx.lineTo(i % 2 ? 0 : width, y - 12)
        ctx.moveTo(x, y)
      }
    }
    ctx.lineWidth = 8
    ctx.strokeStyle = '#ff4a4490'
    ctx.stroke()
    ctx.lineWidth = 2.5
    ctx.strokeStyle = '#fff3c7'
    ctx.stroke()
  } else {
    ctx.fillStyle = '#ffcb513d'
    const offset = (motion * 80 - view.y) % 20
    for (let y = offset - 20; y < height + width; y += 20) {
      ctx.beginPath()
      ctx.moveTo(0, y)
      ctx.lineTo(width, y - width)
      ctx.lineTo(width, y - width + 7)
      ctx.lineTo(0, y + 7)
      ctx.fill()
    }
  }

  for (const edge of [0, width - 3]) {
    ctx.fillStyle = active ? '#ff6c55' : '#ffcf60'
    ctx.fillRect(edge, 0, 3, height)
    ctx.fillStyle = active ? '#ffe9bb' : '#512903'
    for (let y = -32 + (motion * 96 - view.y) % 32; y < height; y += 32) {
      ctx.fillRect(edge, Math.round(y), 3, 10)
    }
  }
  ctx.restore()
}

export function drawEscapeArrows(ctx: CanvasRenderingContext2D, player: Point, lane: PulseLane, still: boolean) {
  ctx.save()
  ctx.translate(player.x, player.y)
  ctx.fillStyle = lane.active ? '#ff695e' : '#ffd35e'
  ctx.strokeStyle = '#171022'
  ctx.lineWidth = 3
  const offset = still ? 0 : Math.sin(lane.progress * Math.PI * 4) * 4
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.scale(side, 1)
    ctx.translate(42 + offset, 0)
    ctx.beginPath()
    ctx.moveTo(0, -10)
    ctx.lineTo(9, -10)
    ctx.lineTo(19, 0)
    ctx.lineTo(9, 10)
    ctx.lineTo(0, 10)
    ctx.lineTo(9, 0)
    ctx.closePath()
    ctx.stroke()
    ctx.fill()
    ctx.restore()
  }
  ctx.restore()
}
