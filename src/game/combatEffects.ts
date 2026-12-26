import { enemySkills, quakeArms, type EnemySkill } from './enemySkills.ts'
import { hostiles, synergyEffectDuration, type Point, type Run } from './survival.ts'
import { bossAttackTypes, homingAngle, laserReach, laserWidth, projectileAngle, type BossFight } from './bossAttacks.ts'
import * as pixel from './pixelFx.ts'

// Attack effects are drawn on the sprites' 3px grid (see pixelFx.ts): solid cells, hard
// colour layers instead of blurred strokes, and fades that step rather than ramp.

const full = Math.PI * 2
const { paint, steppedAlpha, snapRadius } = pixel

// Only the power-core pickup and elite marker below still use vector strokes; they are not attacks.
function ring(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  ctx.beginPath()
  ctx.arc(x, y, radius, 0, full)
  ctx.stroke()
}

export function drawEnemySkill(ctx: CanvasRenderingContext2D, skill: EnemySkill, elapsed: number, still: boolean) {
  const { kind, from, to, firesAt, resolved } = skill
  const { tint, radius, delay } = enemySkills[kind]
  const progress = Math.min(1, 1 - (firesAt - elapsed) / delay)
  const edge = resolved ? '#fff4d5' : tint
  ctx.save()
  if (resolved) ctx.globalAlpha = steppedAlpha(1 - (elapsed - firesAt) / .42)

  // A lane from `start` to `end` in local coordinates: along runs towards `end`, across is sideways.
  const lane = (start: Point, end: Point, width: number) => {
    const length = Math.hypot(end.x - start.x, end.y - start.y)
    const angle = Math.atan2(end.y - start.y, end.x - start.x)
    const cos = Math.cos(angle)
    const sin = Math.sin(angle)
    const at = (along: number, across: number) => [start.x + cos * along - sin * across, start.y + sin * along + cos * across] as const
    return { length, angle, at, width }
  }
  // A marked crater: faint disc, frame, and a charge arc that closes when it lands.
  const crater = (x: number, y: number, size: number) => {
    paint(ctx, tint + (resolved ? '65' : '30'), () => pixel.disc(ctx, x, y, size))
    paint(ctx, edge, () => {
      pixel.ring(ctx, x, y, size)
      pixel.arc(ctx, x, y, size - 6, -Math.PI / 2, full * progress - Math.PI / 2)
    })
  }
  const bolt = (x: number, y: number) => paint(ctx, '#fff4d5', () => {
    pixel.line(ctx, x - 10, y - 95, x + 5, y - 59)
    pixel.line(ctx, x + 5, y - 59, x - 8, y - 59)
    pixel.line(ctx, x - 8, y - 59, x, y)
  })

  if (kind === 'runner') {
    const { length, angle, at } = lane(from, to, radius * 2)
    const [startX, startY] = at(-radius, 0)
    paint(ctx, tint + (resolved ? '65' : '30'), () => pixel.band(ctx, startX, startY, angle, length + 2 * radius, radius * 2))
    paint(ctx, tint + '5c', () => pixel.band(ctx, from.x, from.y, angle, length * progress, radius * 2))
    paint(ctx, edge, () => {
      for (const side of [-1, 1]) pixel.line(ctx, ...at(-radius, side * radius), ...at(length + radius, side * radius))
      pixel.line(ctx, ...at(-radius, -radius), ...at(-radius, radius))
      pixel.line(ctx, ...at(length + radius, -radius), ...at(length + radius, radius))
      for (let x = 36; x <= length; x += 32) {
        pixel.line(ctx, ...at(x - 6, -8), ...at(x + 2, 0))
        pixel.line(ctx, ...at(x + 2, 0), ...at(x - 6, 8))
      }
    })
  } else if (kind === 'snipe') {
    // A thin dashed aim line that fills as the shot charges, then a solid tracer.
    const { length, angle, at } = lane(from, to, radius * 2)
    if (resolved) {
      paint(ctx, tint, () => pixel.band(ctx, from.x, from.y, angle, length, radius * 2))
      paint(ctx, '#fff4d5', () => pixel.line(ctx, from.x, from.y, ...at(length, 0)))
    } else {
      paint(ctx, tint + '26', () => pixel.band(ctx, from.x, from.y, angle, length, radius * 2))
      paint(ctx, tint, () => {
        pixel.line(ctx, from.x, from.y, ...at(length, 0), 1, [2, 2])
        pixel.line(ctx, from.x, from.y, ...at(length * progress, 0))
        pixel.ring(ctx, from.x, from.y, 12)
      })
    }
  } else if (kind === 'quake') {
    // Four arms crack outward from the heavy, aligned with the unit; the diagonals stay safe.
    const arms = quakeArms(skill)
    for (const end of arms) {
      const { length, angle, at } = lane(from, end, radius * 2)
      paint(ctx, tint + (resolved ? '70' : '2c'), () => pixel.band(ctx, from.x, from.y, angle, length, radius * 2))
      paint(ctx, tint + '5c', () => pixel.band(ctx, from.x, from.y, angle, length * progress, radius * 2))
      paint(ctx, edge, () => {
        for (const side of [-1, 1]) pixel.line(ctx, ...at(0, side * radius), ...at(length, side * radius), 1, resolved ? undefined : [3, 2])
        pixel.line(ctx, ...at(length, -radius), ...at(length, radius))
        if (resolved) {
          for (let x = 12; x < length; x += 24) pixel.line(ctx, ...at(x, -5), ...at(x + 12, 5))
        }
      })
    }
    paint(ctx, edge, () => pixel.ring(ctx, from.x, from.y, snapRadius(still ? 18 : 12 + progress * 10)))
  } else if (kind === 'storm') {
    for (const spot of skill.spots!) {
      crater(spot.x, spot.y, radius)
      paint(ctx, edge, () => pixel.ring(ctx, spot.x, spot.y, 9))
      if (resolved) bolt(spot.x, spot.y)
    }
  } else {
    const { x, y } = to
    crater(x, y, radius)
    paint(ctx, edge, () => {
      if (kind === 'elite') {
        pixel.ring(ctx, x, y, 11)
        for (let i = 0; i < 4; i++) {
          const angle = Math.PI / 2 + i * Math.PI / 2
          pixel.line(ctx, x + Math.cos(angle) * 7, y + Math.sin(angle) * 7, x + Math.cos(angle) * 21, y + Math.sin(angle) * 21)
        }
      } else {
        pixel.ring(ctx, x, y, snapRadius(still ? radius * .66 : 20 + progress * (radius - 20)), 1, [2, 2])
      }
    })
    if (resolved && kind === 'elite') bolt(x, y)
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

export function drawImpact(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number, fade: number) {
  ctx.save()
  ctx.globalAlpha = steppedAlpha(.26 * fade)
  paint(ctx, '#fff3cf', () => pixel.disc(ctx, x, y, radius))
  ctx.globalAlpha = steppedAlpha(.9 * fade)
  paint(ctx, '#ffbf7a', () => pixel.ring(ctx, x, y, radius))
  ctx.restore()
}

export function drawDefeats(ctx: CanvasRenderingContext2D, run: Run, still: boolean) {
  if (!run.defeats.length) return
  ctx.save()
  for (const defeat of run.defeats) {
    const special = defeat.kind === 'elite' || defeat.kind === 'boss'
    const progress = 1 - defeat.time / .34
    const distance = snapRadius(still ? 15 : 6 + progress * (special ? 32 : 21))
    ctx.globalAlpha = steppedAlpha(Math.min(.8, 1 - progress))
    paint(ctx, hostiles[defeat.kind].tint, () => {
      pixel.ring(ctx, defeat.x, defeat.y, distance * .73)
      if (still) return
      const count = special ? 8 : 5
      for (let i = 0; i < count; i++) {
        const angle = i * full / count + defeat.x * .037
        const dx = Math.cos(angle)
        const dy = Math.sin(angle)
        pixel.line(ctx, defeat.x + dx * distance, defeat.y + dy * distance, defeat.x + dx * (distance + 6), defeat.y + dy * (distance + 6), special ? 2 : 1)
      }
    })
  }
  ctx.restore()
}

export function drawWave(ctx: CanvasRenderingContext2D, wave: NonNullable<Run['wave']>, still: boolean) {
  const progress = 1 - wave.time / .35
  const radius = snapRadius(wave.radius * (still ? 1 : .38 + progress * .62))
  ctx.save()
  ctx.globalAlpha = steppedAlpha(.8 * (1 - progress))
  paint(ctx, '#ffb56570', () => pixel.ring(ctx, wave.x, wave.y, radius - 3, 3))
  paint(ctx, '#ffbd79', () => pixel.ring(ctx, wave.x, wave.y, radius))
  paint(ctx, '#ffe5b4', () => pixel.ring(ctx, wave.x, wave.y, radius * .81))
  ctx.restore()
}

export function drawAftershock(ctx: CanvasRenderingContext2D, shock: Point & { radius: number }, tint: string) {
  paint(ctx, tint, () => pixel.ring(ctx, shock.x, shock.y, shock.radius, 1, [2, 2]))
}

export function drawBarrage(ctx: CanvasRenderingContext2D, rounds: Run['rounds'], still: boolean) {
  if (!rounds.length) return
  const trail = (round: Run['rounds'][number], length: number) =>
    pixel.line(ctx, round.x - round.dx * length, round.y - round.dy * length, round.x, round.y)
  const bullets = rounds.filter(round => !round.fragment)
  const fragments = rounds.filter(round => round.fragment)
  // Ink outline around each head, like the sprites, then a tinted tail and a bright core cell.
  paint(ctx, pixel.ink, () => {
    for (const round of rounds) pixel.cell(ctx, round.x, round.y, 3)
  })
  paint(ctx, '#f268ad', () => {
    for (const round of bullets) trail(round, still ? 6 : 15)
  })
  paint(ctx, '#ffb5df', () => {
    for (const round of bullets) trail(round, still ? 3 : 6)
  })
  paint(ctx, '#ffdb96', () => {
    for (const round of fragments) trail(round, still ? 5 : 12)
  })
  paint(ctx, '#fff4fc', () => {
    for (const round of rounds) pixel.cell(ctx, round.x, round.y)
  })
}

export function drawSynergies(ctx: CanvasRenderingContext2D, effects: Run['synergyEffects'], still: boolean) {
  ctx.save()
  for (const effect of effects) {
    const progress = 1 - effect.time / synergyEffectDuration
    const { x, y, tint } = effect
    ctx.globalAlpha = steppedAlpha(1 - progress)
    if (effect.kind === 'link') {
      paint(ctx, tint + '5e', () => pixel.line(ctx, x, y, effect.to.x, effect.to.y, 3))
      paint(ctx, tint, () => pixel.line(ctx, x, y, effect.to.x, effect.to.y))
      continue
    }
    const radius = snapRadius(effect.radius * (still ? 1 : .32 + .68 * progress))
    paint(ctx, tint + '28', () => pixel.disc(ctx, x, y, radius))
    paint(ctx, tint, () => {
      pixel.ring(ctx, x, y, radius)
      pixel.ring(ctx, x, y, radius * .65, 1, [1, 1])
    })
  }
  ctx.restore()
}

export function drawBolt(ctx: CanvasRenderingContext2D, beam: NonNullable<Run['beam']>, tint: string, still: boolean) {
  ctx.save()
  ctx.globalAlpha = steppedAlpha(beam.time * 8)
  paint(ctx, tint + '44', () => pixel.line(ctx, beam.origin.x, beam.origin.y, beam.x, beam.y, 3))
  paint(ctx, tint, () => pixel.line(ctx, beam.origin.x, beam.origin.y, beam.x, beam.y))

  if (beam.arcs.length) {
    const points: Point[] = [beam]
    let from: Point = beam
    for (const [index, to] of beam.arcs.entries()) {
      const dx = to.x - from.x
      const dy = to.y - from.y
      const scale = Math.min(.21, 9 / Math.max(1, Math.hypot(dx, dy)))
      const side = index % 2 === 0 ? 1 : -1
      if (!still) {
        points.push({ x: from.x + dx * .31 + dy * scale * side, y: from.y + dy * .31 - dx * scale * side })
        points.push({ x: from.x + dx * .65 - dy * scale * side, y: from.y + dy * .65 + dx * scale * side })
      }
      points.push(to)
      from = to
    }
    const zigzag = (size: number) => {
      for (let index = 1; index < points.length; index++) {
        pixel.line(ctx, points[index - 1]!.x, points[index - 1]!.y, points[index]!.x, points[index]!.y, size)
      }
    }
    paint(ctx, '#6cc8ff59', () => zigzag(3))
    paint(ctx, '#d9f5ff', () => zigzag(1))
  }

  paint(ctx, tint, () => pixel.ring(ctx, beam.x, beam.y, snapRadius(still ? 6 : 4 + (.16 - beam.time) * 36)))
  ctx.restore()
}

export function drawBossWarnings(ctx: CanvasRenderingContext2D, fight: BossFight, still: boolean) {
  ctx.save()
  for (const strike of fight.strikes) {
    const { kind, x, y, angle } = strike
    const spec = bossAttackTypes[kind]
    const warning = fight.elapsed < strike.firesAt
    const charge = Math.min(1, 1 - (strike.firesAt - fight.elapsed) / spec.delay)
    const ray = (direction: number, from: number, to: number, dash?: readonly [number, number]) => {
      const cos = Math.cos(direction)
      const sin = Math.sin(direction)
      pixel.line(ctx, x + cos * from, y + sin * from, x + cos * to, y + sin * to, 1, dash)
    }
    if (kind === 'laser') {
      const cos = Math.cos(angle)
      const sin = Math.sin(angle)
      const at = (along: number, across: number) => [x + cos * along - sin * across, y + sin * along + cos * across] as const
      paint(ctx, spec.tint + (warning ? '32' : '9e'), () => pixel.band(ctx, x, y, angle, laserReach, laserWidth))
      paint(ctx, spec.tint, () => {
        const dash = warning ? [3, 3] as const : undefined
        for (const side of [-1, 1]) {
          pixel.line(ctx, ...at(0, side * laserWidth / 2), ...at(laserReach, side * laserWidth / 2), warning ? 1 : 2, dash)
        }
        pixel.line(ctx, ...at(0, -laserWidth / 2), ...at(0, laserWidth / 2))
      })
      if (!warning) paint(ctx, '#fff1fa', () => pixel.band(ctx, x, y, angle, laserReach, 8))
      continue
    }
    if (kind === 'mortar') {
      // Craters mark where the shells land; after impact they flash and fade.
      const { radius } = bossAttackTypes.mortar
      if (!warning) ctx.globalAlpha = steppedAlpha(1 - (fight.elapsed - strike.firesAt) / .35)
      for (const spot of strike.spots ?? []) {
        paint(ctx, spec.tint + (warning ? '2c' : '90'), () => pixel.disc(ctx, spot.x, spot.y, radius))
        paint(ctx, warning ? spec.tint : '#fff0e6', () => {
          pixel.ring(ctx, spot.x, spot.y, radius)
          pixel.arc(ctx, spot.x, spot.y, radius - 6, -Math.PI / 2, full * charge - Math.PI / 2)
          pixel.line(ctx, spot.x - 7, spot.y, spot.x + 7, spot.y)
          pixel.line(ctx, spot.x, spot.y - 7, spot.x, spot.y + 7)
        })
      }
      ctx.globalAlpha = 1
      continue
    }
    if (!warning) continue
    ctx.globalAlpha = .75
    paint(ctx, spec.tint, () => {
      if (kind === 'spiral') {
        // The arms' opening directions, already turning.
        const { arms } = bossAttackTypes.spiral
        const spin = still ? 0 : charge * .6
        for (let arm = 0; arm < arms; arm++) {
          const direction = angle + arm * full / arms + spin
          pixel.arc(ctx, x, y, 40, direction - .35, direction, 1)
          ray(direction, 25, 70, [2, 2])
        }
        pixel.ring(ctx, x, y, snapRadius(28 + charge * 12), 1, [2, 3])
      } else if (kind === 'homing') {
        const { count } = bossAttackTypes.homing
        for (let index = 0; index < count; index++) ray(homingAngle(angle, index), 25, 64, [3, 2])
        pixel.ring(ctx, x, y, 32)
      } else {
        const reach = kind === 'ring' ? 46 : 148
        for (let index = 0; index < bossAttackTypes[kind].count; index++) ray(projectileAngle(kind, angle, index), 25, reach, [2, 2])
        if (kind === 'ring') pixel.ring(ctx, x, y, snapRadius(still ? 40 : 28 + charge * 18))
      }
    })
    ctx.globalAlpha = 1
  }
  ctx.restore()
}

export function drawBossProjectiles(ctx: CanvasRenderingContext2D, fight: BossFight, still: boolean) {
  for (const shot of fight.projectiles) {
    const tint = bossAttackTypes[shot.kind].tint
    if (shot.kind === 'homing') {
      // A missile: longer body pointing along its heading, with a stepped exhaust trail.
      const heading = Math.atan2(shot.dy, shot.dx)
      const cos = Math.cos(heading)
      const sin = Math.sin(heading)
      if (!still) paint(ctx, '#ffe7a3', () => pixel.line(ctx, shot.x - cos * 13, shot.y - sin * 13, shot.x - cos * 30, shot.y - sin * 30, 2, [1, 1]))
      paint(ctx, pixel.ink, () => pixel.line(ctx, shot.x - cos * 11, shot.y - sin * 11, shot.x + cos * 7, shot.y + sin * 7, 5))
      paint(ctx, tint, () => pixel.line(ctx, shot.x - cos * 10, shot.y - sin * 10, shot.x + cos * 5, shot.y + sin * 5, 3))
      paint(ctx, '#ffffff', () => pixel.cell(ctx, shot.x + cos * 7, shot.y + sin * 7, 2))
      continue
    }
    const size = shot.kind === 'spiral' ? 4 : 5
    if (!still) paint(ctx, tint + '80', () => pixel.line(ctx, shot.x, shot.y, shot.x - shot.dx * .075, shot.y - shot.dy * .075, 2))
    paint(ctx, pixel.ink, () => pixel.cell(ctx, shot.x, shot.y, size))
    paint(ctx, tint, () => pixel.cell(ctx, shot.x, shot.y, size - 2))
    paint(ctx, '#fff4df', () => pixel.cell(ctx, shot.x, shot.y))
  }
}
