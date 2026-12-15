import type { Enemy } from './survival.ts'

// A local grid keeps separation work bounded even when many enemies share a target.
export function spreadCrowd(enemies: Enemy[]) {
  const size = 32
  const buckets = new Map<string, Enemy[]>()
  for (const enemy of enemies) {
    if (enemy.kind === 'boss' || enemy.skill) continue
    const x = Math.floor(enemy.x / size)
    const y = Math.floor(enemy.y / size)
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const near = buckets.get(`${x + dx}:${y + dy}`)
        if (!near) continue
        for (const other of near) {
          let offsetX = enemy.x - other.x
          let offsetY = enemy.y - other.y
          if (offsetX === 0 && offsetY === 0) {
            offsetX = 1
            offsetY = near.length % 2 ? -1 : 1
          }
          const gap = Math.sqrt(offsetX * offsetX + offsetY * offsetY)
          if (gap >= size) continue
          const step = Math.min(8, (size - gap) * .45) / gap
          const moveX = offsetX * step
          const moveY = offsetY * step
          enemy.x += moveX
          enemy.y += moveY
          other.x -= moveX
          other.y -= moveY
        }
      }
    }
    const cell = `${x}:${y}`
    const current = buckets.get(cell)
    if (!current) buckets.set(cell, [enemy])
    else if (current.length < 6) current.push(enemy)
  }
}
