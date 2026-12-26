import type { Enemy } from './survival.ts'

// A local grid keeps separation work bounded even when many enemies share a target.
export function spreadCrowd(enemies: Enemy[]) {
  const size = 32
  const rows = new Map<number, Map<number, Enemy[]>>()
  for (const enemy of enemies) {
    if (enemy.kind === 'boss' || enemy.skill) continue
    const x = Math.floor(enemy.x / size)
    const y = Math.floor(enemy.y / size)
    for (let dy = -1; dy <= 1; dy++) {
      const row = rows.get(y + dy)
      if (!row) continue
      for (let dx = -1; dx <= 1; dx++) {
        const near = row.get(x + dx)
        if (!near) continue
        for (const other of near) {
          let offsetX = enemy.x - other.x
          let offsetY = enemy.y - other.y
          if (offsetX === 0 && offsetY === 0) {
            offsetX = 1
            offsetY = near.length % 2 ? -1 : 1
          }
          const gapSquared = offsetX * offsetX + offsetY * offsetY
          if (gapSquared >= size * size) continue
          const gap = Math.sqrt(gapSquared)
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
    let row = rows.get(y)
    if (!row) {
      row = new Map()
      rows.set(y, row)
    }
    const current = row.get(x)
    if (!current) row.set(x, [enemy])
    else if (current.length < 6) current.push(enemy)
  }
}
