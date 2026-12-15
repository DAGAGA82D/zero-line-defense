import assert from 'node:assert/strict'
import { test } from 'node:test'
import { spriteArt } from '../src/game/pixelSprites.ts'
import { hostiles, operators } from '../src/game/survival.ts'
import { vehicleTypes } from '../src/game/summons.ts'

test('every game unit has a distinct pixel silhouette with valid palette entries', () => {
  const silhouettes = new Set()

  for (const kind of [...Object.keys(operators), ...Object.keys(hostiles), ...Object.keys(vehicleTypes)]) {
    const { rows, colors } = spriteArt[kind]
    assert.ok(rows.length > 0, kind)
    for (const row of rows) {
      assert.equal(row.length, rows[0].length, kind)
      for (const pixel of row) assert.ok(pixel === '.' || Object.hasOwn(colors, pixel), kind)
    }
    silhouettes.add(rows.map(row => row.replace(/[^.]/g, '#')).join('\n'))
  }

  assert.equal(silhouettes.size, Object.keys(spriteArt).length)
})
