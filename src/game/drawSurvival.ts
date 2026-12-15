import { arena, builds, completedBuilds, enemyHitDuration, evolution, hostiles, magnetRemaining, operators, playerHitDuration, pulseLane, shotRange, stages, type Run } from './survival'

import { drawStations } from './stationEffects'
import { drawEnemySkill, drawBarrage, drawBolt, drawBossProjectiles, drawBossWarnings, drawDefeats, drawEliteMarker, drawPowerCore, drawSynergies, drawWave } from './combatEffects'
import { bossAttackTypes, bossProfiles } from './bossAttacks'
import { activeAllies, allyHitDuration } from './summons'

import { drawSprite } from './pixelSprites'
import { drawPixelFloor } from './pixelFloor'
import { cameraOrigin } from './world'
import { drawEscapeArrows, drawPulseLane, drawWorldObjects } from './worldEffects'

function translateHit(ctx: CanvasRenderingContext2D, time: number, duration: number, strength: number) {
  const fade = time / duration
  const phase = (duration - time) * 83
  ctx.translate(Math.sin(phase) * strength * fade, Math.sin(phase * 1.4) * strength * fade * .48)
}

function drawModules(ctx: CanvasRenderingContext2D, run: Run) {
  const tier = evolution(run.cores)
  if (!tier) return
  const { x, y } = run.player
  ctx.save()
  ctx.translate(x, y)
  ctx.lineWidth = 2
  ctx.strokeStyle = '#ffe185'
  for (const side of [-1, 1]) {
    ctx.save()
    ctx.scale(side, 1)
    ctx.fillStyle = '#101523'
    ctx.fillRect(15, -13, 9, 17)
    ctx.fillRect(13, -10, 13, 11)
    ctx.fillStyle = '#ac7951'
    ctx.fillRect(15, -9, 9, 8)
    ctx.fillStyle = '#ffe185'
    ctx.fillRect(17, -11, 5, 3)
    ctx.fillRect(22, -6, 2, 4)
    if (tier >= 2) {
      ctx.fillStyle = '#101523'
      ctx.fillRect(19, 4, 7, 14)
      ctx.fillRect(17, 7, 11, 8)
      ctx.fillStyle = '#324d80'
      ctx.fillRect(19, 7, 7, 8)
      ctx.fillStyle = '#8bdfff'
      ctx.fillRect(21, 16, 3, 5)
    }
    ctx.restore()
  }
  if (tier >= 3) {
    ctx.strokeStyle = '#ffe185'
    ctx.beginPath()
    ctx.ellipse(0, -21, 17, 5, 0, 0, Math.PI * 2)
    ctx.stroke()
    ctx.fillStyle = '#fff3b5'
    ctx.beginPath()
    ctx.moveTo(0, -30)
    ctx.lineTo(4, -25)
    ctx.lineTo(0, -20)
    ctx.lineTo(-4, -25)
    ctx.fill()
  }
  ctx.restore()
}

export function drawArena(ctx: CanvasRenderingContext2D, run: Run, reducedMotion = false) {
  const { height } = arena
  const stage = stages[run.stage]
  const unit = operators[run.operator]
  const view = cameraOrigin(run.player)
  ctx.save()
  ctx.translate(-view.x, -view.y)
  drawPixelFloor(ctx, run.stage, run.world.seed, view)

  const lane = pulseLane(run)
  if (lane) {
    drawPulseLane(ctx, lane, view, reducedMotion)
    if (lane.x < view.x) drawPulseLane(ctx, { ...lane, x: lane.x + arena.width }, view, reducedMotion)
    if (lane.x + lane.width > view.x + arena.width) drawPulseLane(ctx, { ...lane, x: lane.x - arena.width }, view, reducedMotion)
  }

  drawWorldObjects(ctx, run, view)
  drawStations(ctx, run, reducedMotion)

  ctx.setLineDash([4, 7])
  ctx.strokeStyle = unit.tint
  ctx.globalAlpha = .33
  ctx.beginPath()
  ctx.arc(run.player.x, run.player.y, shotRange(run), 0, Math.PI * 2)
  ctx.stroke()
  ctx.globalAlpha = 1
  ctx.setLineDash([])

  const magnetReach = magnetRemaining(run) ? 2 * shotRange(run) : 0
  let pulledCells = 0
  for (const cell of run.cells) {
    ctx.fillStyle = '#edc56f'
    ctx.beginPath()
    ctx.moveTo(cell.x, cell.y - 6)
    ctx.lineTo(cell.x + 5, cell.y)
    ctx.lineTo(cell.x, cell.y + 6)
    ctx.lineTo(cell.x - 5, cell.y)
    ctx.fill()
    ctx.fillStyle = '#fff4d4'
    ctx.fillRect(cell.x - 1, cell.y - 2, 2, 4)
    if (magnetReach && pulledCells < 18) {
      const dx = cell.x - run.player.x
      const dy = cell.y - run.player.y
      const gap = Math.hypot(dx, dy)
      if (gap < magnetReach && gap > 0) {
        pulledCells++
        ctx.strokeStyle = '#ffdf8e'
        ctx.lineWidth = 2
        ctx.beginPath()
        const trail = (reducedMotion ? 9 : 22) / gap
        ctx.moveTo(cell.x, cell.y)
        ctx.lineTo(cell.x + dx * trail, cell.y + dy * trail)
        ctx.stroke()
      }
    }
  }
  if (pulledCells) {
    ctx.save()
    ctx.strokeStyle = '#ffdc89bc'
    ctx.lineWidth = 2
    ctx.setLineDash([4, 6])
    if (!reducedMotion) ctx.lineDashOffset = -run.elapsed * 28
    ctx.beginPath()
    ctx.arc(run.player.x, run.player.y, 27, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }

  for (const drop of run.powerDrops) drawPowerCore(ctx, drop, run.elapsed, reducedMotion)
  if (run.wave) drawWave(ctx, run.wave, reducedMotion)
  if (run.bossFight) drawBossWarnings(ctx, run.bossFight, reducedMotion)

  for (const enemy of run.enemies) {
    const hitTime = (enemy.hitUntil ?? 0) - run.elapsed
    if (hitTime > 0) {
      ctx.save()
      if (!reducedMotion) translateHit(ctx, hitTime, enemyHitDuration, 5)
    }
    drawSprite(ctx, enemy.kind, enemy.x, enemy.y, enemy.kind === 'scout' || enemy.kind === 'runner' ? .72 : .9)
    if (hitTime > 0) {
      const fade = hitTime / enemyHitDuration
      const radius = hostiles[enemy.kind].radius + 5
      ctx.globalAlpha = .9 * fade
      ctx.strokeStyle = '#ffbf7a'
      ctx.lineWidth = 2.5
      ctx.beginPath()
      ctx.arc(enemy.x, enemy.y, radius, 0, Math.PI * 2)
      ctx.stroke()
      ctx.globalAlpha = .26 * fade
      ctx.fillStyle = '#fff3cf'
      ctx.fill()
      ctx.restore()
    }
    if (enemy.kind === 'elite') drawEliteMarker(ctx, enemy, run.elapsed, reducedMotion)
    if ((enemy.chargedUntil ?? 0) > run.elapsed) {
      ctx.fillStyle = '#92b9ff'
      ctx.beginPath()
      ctx.arc(enemy.x, enemy.y + 17, 4, 0, Math.PI * 2)
      ctx.fill()
    }
    if (run.empUntil > run.elapsed && enemy.kind !== 'boss') {
      ctx.strokeStyle = '#8bdfff9c'
      ctx.lineWidth = 1.4
      ctx.beginPath()
      ctx.moveTo(enemy.x - 4, enemy.y - 21)
      ctx.lineTo(enemy.x - 4, enemy.y - 15)
      ctx.moveTo(enemy.x + 4, enemy.y - 21)
      ctx.lineTo(enemy.x + 4, enemy.y - 15)
      ctx.stroke()
    }
    if (enemy.kind === 'boss') {
      const attacks = bossProfiles[run.stage].attacks
      ctx.save()
      ctx.translate(enemy.x, enemy.y)
      ctx.strokeStyle = stage.tint + '95'
      ctx.lineWidth = 1.3
      ctx.beginPath()
      ctx.arc(0, 0, 38, 0, Math.PI * 2)
      ctx.stroke()
      attacks.forEach((kind, index) => {
        const angle = (reducedMotion ? 0 : run.elapsed * .85) + index * Math.PI * 2 / attacks.length
        const x = Math.cos(angle) * 38
        const y = Math.sin(angle) * 38
        ctx.fillStyle = bossAttackTypes[kind].tint
        ctx.fillRect(x - 4, y - 4, 8, 8)
      })
      ctx.restore()
      ctx.fillStyle = '#2b183b'
      ctx.fillRect(enemy.x - 30, enemy.y - 48, 60, 5)
      ctx.fillStyle = hostiles.boss.tint
      ctx.fillRect(enemy.x - 30, enemy.y - 48, 60 * enemy.hp / enemy.maxHp, 5)
    }
  }

  for (const ally of activeAllies(run.summons)) {
    const boss = ally.kind === 'boss'
    const tint = '#a0ffe2'
    ctx.save()
    ctx.translate(ally.x, ally.y)
    ctx.fillStyle = '#42f2c52e'
    const hit = ally.hitIn > 0
    ctx.strokeStyle = hit ? '#ff997d' : run.summons.coverIn > 0 ? '#abf5b0' : tint
    ctx.lineWidth = hit ? 3 : boss ? 2.2 : 1.3
    ctx.beginPath()
    ctx.ellipse(0, 9, boss ? 38 : 19, boss ? 25 : 13, 0, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.save()
    if (hit && !reducedMotion) translateHit(ctx, ally.hitIn, allyHitDuration, 4)
    if (boss) drawSprite(ctx, 'allyBoss', 0, 0, 1.12)
    else drawSprite(ctx, ally.kind, 0, 0, 1, 1, Math.round(ally.heading / (Math.PI / 2)) * (Math.PI / 2))
    ctx.restore()
    const width = boss ? 54 : 24
    const top = boss ? -37 : -21
    const barHeight = boss ? 5 : 3
    ctx.fillStyle = '#10283d'
    ctx.fillRect(-width / 2 - 1, top - 1, width + 2, barHeight + 2)
    ctx.fillStyle = hit ? '#ff997d' : tint
    ctx.fillRect(-width / 2, top, width * ally.hp / ally.maxHp, barHeight)
    // Keep the team marker mint even while the health bar flashes on impact.
    ctx.fillStyle = '#10283d'
    ctx.fillRect(-7, top - 17, 14, 14)
    ctx.fillStyle = tint
    ctx.fillRect(-6, top - 16, 12, 12)
    ctx.fillRect(-2, top - 4, 4, 2)
    ctx.fillStyle = '#10283d'
    ctx.fillRect(-4, top - 11, 8, 2)
    ctx.fillRect(-1, top - 14, 2, 8)
    ctx.restore()
  }

  drawDefeats(ctx, run, reducedMotion)
  drawBarrage(ctx, run.rounds, reducedMotion)
  if (run.bossFight) drawBossProjectiles(ctx, run.bossFight, reducedMotion)
  if (run.beam) drawBolt(ctx, run.beam, unit.tint, reducedMotion)
  if (run.synergyEffects.length) drawSynergies(ctx, run.synergyEffects, reducedMotion)

  if (run.aftershock) {
    const { x, y, radius } = run.aftershock
    ctx.save()
    ctx.setLineDash([5, 7])
    ctx.lineWidth = 2
    ctx.strokeStyle = builds.nova.tint
    ctx.beginPath()
    ctx.arc(x, y, radius, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }
  for (const enemy of run.enemies) {
    if (enemy.skill) drawEnemySkill(ctx, enemy.skill, run.elapsed, reducedMotion)
  }
  const { x, y, facing } = run.player
  if (run.shield > 0) {
    ctx.save()
    ctx.strokeStyle = '#9dffa2bb'
    ctx.lineWidth = 1.8
    ctx.fillStyle = '#6ae9a813'
    ctx.beginPath()
    ctx.arc(x, y, 28, 0, Math.PI * 2)
    ctx.fill()
    ctx.stroke()
    ctx.strokeStyle = '#d8ffdd'
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.arc(x, y, 28, Math.PI * 1.1, Math.PI * 1.52)
    ctx.stroke()
    ctx.restore()
  }
  ctx.save()
  if (run.hit && !run.hit.blocked && !reducedMotion) translateHit(ctx, run.hit.time, playerHitDuration, 8)
  drawSprite(ctx, run.operator, x, y, 1, facing)
  drawModules(ctx, run)
  ctx.restore()
  const completed = run.level > 10 ? completedBuilds(run)[0] : undefined
  if (completed) {
    ctx.save()
    ctx.strokeStyle = builds[completed].tint
    ctx.lineWidth = 2
    ctx.beginPath()
    ctx.arc(x, y, 39, 0, Math.PI * 2)
    ctx.stroke()
    ctx.globalAlpha = .55
    ctx.setLineDash([3, 7])
    ctx.beginPath()
    ctx.arc(x, y, 44, 0, Math.PI * 2)
    ctx.stroke()
    ctx.restore()
  }
  if (run.hit) {
    const touchColor = run.hit.blocked ? '#9dffa2' : '#ff8d9e'
    ctx.strokeStyle = touchColor
    ctx.lineWidth = 2.5
    ctx.beginPath()
    ctx.arc(x, y, 31, 0, Math.PI * 2)
    ctx.stroke()
    ctx.font = '700 16px system-ui'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'alphabetic'
    ctx.lineWidth = 4
    ctx.strokeStyle = '#111927'
    ctx.fillStyle = touchColor
    const message = run.hit.blocked ? '護盾吸收' : `−${Math.max(1, Math.round(run.hit.amount))}`
    const textY = y - view.y > 58 ? y - (reducedMotion ? 37 : 37 + (playerHitDuration - run.hit.time) * 15) : y + 48
    ctx.strokeText(message, x, textY)
    ctx.fillText(message, x, textY)
  }
  if (lane?.inside) drawEscapeArrows(ctx, run.player, lane, reducedMotion)
  let closestCore: Run['powerDrops'][number] | undefined
  let closestDistance = Infinity
  for (const drop of run.powerDrops) {
    const gap = Math.hypot(drop.x - x, drop.y - y)
    if (gap < closestDistance) {
      closestCore = drop
      closestDistance = gap
    }
  }
  if (closestCore) {
    const edgeX = Math.max(view.x + 18, Math.min(view.x + arena.width - 18, closestCore.x))
    const edgeY = Math.max(view.y + 18, Math.min(view.y + height - 18, closestCore.y))
    if (edgeX !== closestCore.x || edgeY !== closestCore.y) {
      ctx.save()
      ctx.translate(edgeX, edgeY)
      ctx.rotate(Math.atan2(closestCore.y - edgeY, closestCore.x - edgeX))
      ctx.fillStyle = '#ffe080'
      ctx.strokeStyle = '#301e0e'
      ctx.lineWidth = 2
      ctx.beginPath()
      ctx.moveTo(14, 0)
      ctx.lineTo(4, -6)
      ctx.lineTo(4, 6)
      ctx.closePath()
      ctx.fill()
      ctx.stroke()
      ctx.translate(-5, 0)
      ctx.rotate(Math.PI / 4)
      ctx.fillRect(-6, -6, 12, 12)
      ctx.strokeRect(-6, -6, 12, 12)
      ctx.restore()
    }
  }
  if (run.bossFight) {
    const boss = run.enemies.find(enemy => enemy.kind === 'boss')
    if (boss) {
      const minX = view.x + 22
      const maxX = view.x + arena.width - 22
      const minY = view.y + 22
      const maxY = view.y + height - 22
      const edgeX = Math.max(minX, Math.min(maxX, boss.x))
      const edgeY = Math.max(minY, Math.min(maxY, boss.y))
      if (edgeX !== boss.x || edgeY !== boss.y) {
        ctx.save()
        ctx.translate(edgeX, edgeY)
        ctx.rotate(Math.atan2(boss.y - edgeY, boss.x - edgeX))
        ctx.fillStyle = '#311d44'
        ctx.strokeStyle = '#e2baff'
        ctx.lineWidth = 2
        ctx.beginPath()
        ctx.moveTo(9, 0)
        ctx.lineTo(-7, -8)
        ctx.lineTo(-7, 8)
        ctx.closePath()
        ctx.fill()
        ctx.stroke()
        ctx.restore()
      }
    }
  }
  ctx.restore()
}
