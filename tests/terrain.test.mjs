import assert from 'node:assert/strict'
import { test } from 'node:test'
import { floorPlan } from '../src/game/floorPlan.ts'
import { arena, stages } from '../src/game/survival.ts'

test('nearby terrain has distinct layouts that reproduce by seed and coordinates', () => {
  for (const stage of Object.keys(stages)) {
    const layouts = []
    for (let column = -2; column <= 2; column++) {
      for (let row = -2; row <= 2; row++) {
        const layout = floorPlan(stage, 24724, column, row)
        assert.deepEqual(floorPlan(stage, 24724, column, row), layout)
        assert.ok(layout.length >= 3)
        for (const { bounds: [x, y, w, h] } of layout) {
          assert.ok(x >= 0 && y >= 0 && x + w <= arena.width && y + h <= arena.height)
        }
        layouts.push(JSON.stringify(layout))
      }
    }
    assert.equal(new Set(layouts).size, layouts.length, stage)
    assert.notDeepEqual(floorPlan(stage, 24724, 0, 0), floorPlan(stage, 31788, 0, 0))
  }
})
