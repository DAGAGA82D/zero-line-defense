import { enemySkills, type EnemySkill } from './enemySkills'
import { hostiles, synergyEffectDuration, type Point, type Run } from './survival'
import { bossAttackTypes, laserReach, laserWidth, projectileAngle, type BossFight } from './bossAttacks'

const full = Math.PI * 2

function ring(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, full)
  ctx.stroke()
}

export function drawEnemySkill(ctx: CanvasRenderingContext2D, skill: EnemySkill, elapsed: number, still: boolean) {
  const { kind, from, to, firesAt, resolved } = skill
  const { tint, radius, delay } = enemySkills[kind]
  const progress = Math.min(1, 1 - (firesAt - elapsed) / delay)
  ctx.save()
  ctx.translate(to.x, to.y)
  ctx.strokeStyle = resolved ? '#fff4d5' : tint
  ctx.fillStyle = tint + (resolved ? '65' : '30')
  ctx.lineWidth = 2.5
  if (resolved) ctx.globalAlpha = Math.max(0, 1 - (elapsed - firesAt) / .42)
  if (kind === 'runner') {
    const length = Math.hypot(to.x - from.x, to.y - from.y)
    ctx.rotate(Math.atan2(to.y - from.y, to.x - from.x))
    ctx.beginPath()
    ctx.roundRect(-length - radius, -radius, length + 2 * radius, radius * 2, radius)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = tint + '5c'
    ctx.fillRect(-length, -radius, length * progress, radius * 2)
    for (let x = -length + 36; x <= 0; x += 32) {
      ctx.beginPath()
      ctx.moveTo(x - 6, -8)
      ctx.lineTo(x + 2, 0)
      ctx.lineTo(x - 6, 8)
      ctx.stroke()
    }
  } else {
    ring(ctx, 0, 0, radius)
    ctx.fill()
    ctx.lineWidth = 4
    ctx.beginPath()
    ctx.arc(0, 0, radius - 5, -Math.PI / 2, full * progress - Math.PI / 2)
    ctx.stroke()
    ctx.lineWidth = 2
    if (kind === 'elite') {
      ring(ctx, 0, 0, 11)
      for (let i = 0; i < 4; i++) {
        ctx.fillStyle = tint
        ctx.fillRect(-1.5, 6, 3, 16)
        ctx.rotate(Math.PI / 2)
      }
      if (resolved) {
        ctx.beginPath()
        ctx.moveTo(-10, -95)
        ctx.lineTo(5, -59)
        ctx.lineTo(-8, -59)
        ctx.lineTo(0, 0)
        ctx.stroke()
      }
    } else {
      ctx.setLineDash([7, 5])
      ring(ctx, 0, 0, still ? radius * .66 : 20 + progress * (radius - 20))
    }
  }
  ctx.restore()
}

export function drawPowerCore(ctx: CanvasRenderingContext2D, drop: Point, elapsed: number, still: boolean) {
  const lift = still ? 0 : Math.sin(elapsed * 4.2) * 3
  ctx.save()
  ctx.translate(drop.x, drop.y + lift)
  const beam = ctx.createLinearGradient(0, -49, 0, 8)
  beam.addColorStop(0, '#ffe08b00')
  beam.addColorStop(1, '#ffe08b55')
  ctx.fillStyle = beam
  ctx.beginPath()
  ctx.moveTo(-11, -50)
  ctx.lineTo(11, -50)
  ctx.lineTo(4, 8)
  ctx.lineTo(-4, 8)
  ctx.fill()
  ctx.strokeStyle = '#ffe08b55'
  ctx.lineWidth = 1
  ring(ctx, 0, -lift, 19)
  ctx.strokeStyle = '#ffe08b'
  ctx.fillStyle = '#66475d'
  ctx.lineWidth = 2
  ctx.beginPath()
  for (let corner = 0; corner < 6; corner++) {
    const angle = corner * full / 6 - Math.PI / 2
    const x = Math.cos(angle) * 11
    const y = Math.sin(angle) * 11
    if (corner === 0) ctx.moveTo(x, y)
    else ctx.lineTo(x, y)
  }
  ctx.closePath()
  ctx.fill()
  ctx.stroke()
  ctx.fillStyle = '#fff5c5'
  ctx.fillRect(-3, -5, 6, 10)
  ctx.restore()
}

export function drawEliteMarker(ctx: CanvasRenderingContext2D, enemy: Point, elapsed: number, still: boolean) {
  ctx.save()
  ctx.translate(enemy.x, enemy.y)
  ctx.rotate(still ? 0 : elapsed * .75)
  ctx.strokeStyle = '#ffe080b8'
  ctx.lineWidth = 1.6
  for (let quadrant = 0; quadrant < 4; quadrant++) {
    const start = quadrant * full / 4
    ctx.beginPath()
    ctx.arc(0, 0, 26, start + .18, start + .70)
    ctx.stroke()
  }
  ctx.restore()
}

export function drawDefeats(ctx: CanvasRenderingContext2D, run: Run, still: boolean) {
  if (!run.defeats.length) return
  ctx.save()
  for (const defeat of run.defeats) {
    const special = defeat.kind === 'elite' || defeat.kind === 'boss'
    const progress = 1 - defeat.time / .34
    const distance = still ? 15 : 6 + progress * (special ? 32 : 21)
    const color = hostiles[defeat.kind].tint
    ctx.globalAlpha = Math.min(.8, 1 - progress)
    ctx.strokeStyle = color
    ctx.lineWidth = special ? 1.8 : 1.2
    ring(ctx, defeat.x, defeat.y, distance * .73)
    if (still) continue

    ctx.beginPath()
    const count = special ? 8 : 5
    for (let i = 0; i < count; i++) {
      const angle = i * full / count + defeat.x * .037
      const dx = Math.cos(angle)
      const dy = Math.sin(angle)
      ctx.moveTo(defeat.x + dx * distance, defeat.y + dy * distance)
      ctx.lineTo(defeat.x + dx * (distance + 7), defeat.y + dy * (distance + 7))
    }
    ctx.stroke()
  }
  ctx.restore()
}

export function drawWave(ctx: CanvasRenderingContext2D, wave: NonNullable<Run['wave']>, still: boolean) {
  const progress = 1 - wave.time / .35
  const radius = wave.radius * (still ? 1 : .38 + progress * .62)
  ctx.save()
  ctx.globalAlpha = .8 * (1 - progress)
  const haze = ctx.createRadialGradient(wave.x, wave.y, radius * .72, wave.x, wave.y, radius + 8)
  haze.addColorStop(0, '#ffb56500')
  haze.addColorStop(.76, '#ffb56570')
  haze.addColorStop(1, '#ffb56500')
  ctx.fillStyle = haze
  ctx.fillRect(wave.x - radius - 8, wave.y - radius - 8, radius * 2 + 16, radius * 2 + 16)
  ctx.strokeStyle = '#ffbd79'
  ctx.lineWidth = 2.8
  ring(ctx, wave.x, wave.y, radius)
  ctx.strokeStyle = '#ffe5b4'
  ctx.lineWidth = 1.2
  ring(ctx, wave.x, wave.y, radius * .81)
  ctx.restore()
}

export function drawBarrage(ctx: CanvasRenderingContext2D, rounds: Run['rounds'], still: boolean) {
  if (!rounds.length) return
  ctx.save()
  ctx.lineCap = 'round'
  for (const [color, width, length] of [['#f268ad42', 7, 16], ['#ffb5df', 2.6, 10], ['#fff4fc', 1.3, 3]] as const) {
    ctx.strokeStyle = color
    ctx.lineWidth = width
    ctx.beginPath()
    for (const round of rounds) {
      if (round.fragment) continue
      const trail = still ? Math.min(6, length) : length
      ctx.moveTo(round.x - round.dx * trail, round.y - round.dy * trail)
      ctx.lineTo(round.x, round.y)
    }
    ctx.stroke()
  }
  ctx.strokeStyle = '#ffdb96'
  ctx.lineWidth = 2.8
  ctx.beginPath()
  for (const round of rounds) {
    if (!round.fragment) continue
    const trail = still ? 5 : 13
    ctx.moveTo(round.x - round.dx * trail, round.y - round.dy * trail)
    ctx.lineTo(round.x, round.y)
  }
  ctx.stroke()
  ctx.restore()
}

export function drawSynergies(ctx: CanvasRenderingContext2D, effects: Run['synergyEffects'], still: boolean) {
  ctx.save()
  ctx.lineCap = 'round'
  for (const effect of effects) {
    const progress = 1 - effect.time / synergyEffectDuration
    const { x, y, tint } = effect
    ctx.strokeStyle = tint
    ctx.globalAlpha = 1 - progress
    if (effect.kind === 'link') {
      ctx.lineWidth = 8
      ctx.strokeStyle = tint + '5e'
      ctx.beginPath()
      ctx.moveTo(x, y)
      ctx.lineTo(effect.to.x, effect.to.y)
      ctx.stroke()
      ctx.lineWidth = 2.25
      ctx.strokeStyle = tint
      ctx.stroke()
      continue
    }

    const radius = effect.radius * (still ? 1 : .32 + .68 * progress)
    ctx.fillStyle = tint + '28'
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, full)
    ctx.fill()
    ctx.lineWidth = 2.4
    ring(ctx, x, y, radius)
    ctx.lineWidth = 1.1
    ring(ctx, x, y, radius * .65)
  }
  ctx.restore()
}

export function drawBolt(ctx: CanvasRenderingContext2D, beam: NonNullable<Run['beam']>, tint: string, still: boolean) {
  ctx.save()
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.globalAlpha = Math.min(1, beam.time * 8)
  ctx.beginPath()
  ctx.moveTo(beam.origin.x, beam.origin.y)
  ctx.lineTo(beam.x, beam.y)
  ctx.strokeStyle = tint + '44'
  ctx.lineWidth = 6
  ctx.stroke()
  ctx.strokeStyle = tint
  ctx.lineWidth = 2
  ctx.stroke()

  if (beam.arcs.length) {
    let from: Point = beam
    ctx.beginPath()
    ctx.moveTo(from.x, from.y)
    for (const [index, to] of beam.arcs.entries()) {
      const dx = to.x - from.x
      const dy = to.y - from.y
      const scale = Math.min(.21, 9 / Math.max(1, Math.hypot(dx, dy)))
      const side = index % 2 === 0 ? 1 : -1
      if (!still) {
        ctx.lineTo(from.x + dx * .31 + dy * scale * side, from.y + dy * .31 - dx * scale * side)
        ctx.lineTo(from.x + dx * .65 - dy * scale * side, from.y + dy * .65 + dx * scale * side)
      }
      ctx.lineTo(to.x, to.y)
      from = to
    }
    ctx.strokeStyle = '#6cc8ff59'
    ctx.lineWidth = 6
    ctx.stroke()
    ctx.strokeStyle = '#d9f5ff'
    ctx.lineWidth = 1.8
    ctx.stroke()
  }

  ctx.strokeStyle = tint
  ctx.lineWidth = 1.2
  ring(ctx, beam.x, beam.y, still ? 6 : 4 + (.16 - beam.time) * 36)
  ctx.restore()
}

export function drawBossWarnings(ctx: CanvasRenderingContext2D, fight: BossFight, still: boolean) {
  ctx.save()
  for (const strike of fight.strikes) {
    const { kind, x, y, angle } = strike
    const spec = bossAttackTypes[kind]
    const warning = fight.elapsed < strike.firesAt
    ctx.save()
    ctx.translate(x, y)
    ctx.strokeStyle = spec.tint
    if (kind === 'laser') {
      ctx.rotate(angle)
      ctx.fillStyle = spec.tint + (warning ? '32' : '9e')
      ctx.fillRect(0, -laserWidth / 2, laserReach, laserWidth)
      ctx.lineWidth = warning ? 1.5 : 3
      ctx.setLineDash(warning ? [9, 9] : [])
      ctx.strokeRect(0, -laserWidth / 2, laserReach, laserWidth)
      if (!warning) {
        ctx.fillStyle = '#fff1fa'
        ctx.fillRect(0, -4, laserReach, 8)
      }
    } else {
      const reach = kind === 'ring' ? 46 : 148
      ctx.lineWidth = 1.4
      ctx.globalAlpha = .8
      ctx.setLineDash([5, 5])
      ctx.beginPath()
      for (let index = 0; index < bossAttackTypes[kind].count; index++) {
        const direction = projectileAngle(kind, angle, index)
        const cos = Math.cos(direction)
        const sin = Math.sin(direction)
        ctx.moveTo(cos * 25, sin * 25)
        ctx.lineTo(cos * reach, sin * reach)
      }
      ctx.stroke()
      if (kind === 'ring') {
        ctx.setLineDash([])
        const charge = 1 - (strike.firesAt - fight.elapsed) / spec.delay
        ring(ctx, 0, 0, still ? 40 : 28 + charge * 18)
      }
    }
    ctx.restore()
  }
  ctx.restore()
}

export function drawBossProjectiles(ctx: CanvasRenderingContext2D, fight: BossFight, still: boolean) {
  ctx.save()
  ctx.lineCap = 'round'
  for (const shot of fight.projectiles) {
    const tint = bossAttackTypes[shot.kind].tint
    if (!still) {
      ctx.strokeStyle = tint + '80'
      ctx.lineWidth = 5
      ctx.beginPath()
      ctx.moveTo(shot.x, shot.y)
      ctx.lineTo(shot.x - shot.dx * .075, shot.y - shot.dy * .075)
      ctx.stroke()
    }
    ctx.fillStyle = '#fff4df'
    ctx.strokeStyle = tint
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.arc(shot.x, shot.y, 4.5, 0, full)
    ctx.fill()
    ctx.stroke()
  }
  ctx.restore()
}
