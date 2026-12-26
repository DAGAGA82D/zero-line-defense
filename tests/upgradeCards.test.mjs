import assert from 'node:assert/strict'
import { test } from 'node:test'
import { builds, mainPerks, specialties, synergies } from '../src/game/builds.ts'
import { createRun } from '../src/game/survival.ts'
import { collectedBuffsFor, offeredCardsFor } from '../src/game/upgradeCards.ts'

test('first draft shows the main perk, then a new path previews its synergy', () => {
  const run = createRun()
  run.offeredUpgrades = ['primary:damage', 'arc:lead']
  assert.equal(offeredCardsFor(run)[0].intro, mainPerks.primary.brief)

  run.build = 'primary'
  run.buildRanks['primary:damage'] = 1
  const [duplicate, arc] = offeredCardsFor(run)
  assert.equal(duplicate.intro, null)
  assert.equal(arc.intro, builds.arc.style)
  assert.deepEqual(arc.unlocks, [synergies.returnArc])
})

test('only a distinct upgrade previews a specialty and the inventory retains ranks', () => {
  const run = createRun()
  run.build = 'primary'
  run.buildRanks = { 'primary:damage': 2, 'primary:rate': 1 }
  run.offeredUpgrades = ['primary:damage', 'primary:range']
  const [duplicate, newPiece] = offeredCardsFor(run)
  assert.equal(duplicate.unlockSpecialty, null)
  assert.equal(newPiece.unlockSpecialty, specialties.primary)
  assert.deepEqual(collectedBuffsFor(run).map(card => [card.id, card.rank]), [
    ['primary:damage', 2], ['primary:rate', 1],
  ])
})
