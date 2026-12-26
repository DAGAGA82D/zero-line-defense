import {
  buffDefinition, builds, isBuildBuff, mainPerks, specialties, specialtyThreshold, synergies,
  type BuildId,
} from './builds.ts'
import { buildProgress, hasBuildBuff, upgrades, type Run, type UpgradeId } from './survival.ts'

// The HUD and draft share the same label, color and current rank.
function describeBuff(run: Run, id: UpgradeId) {
  if (!isBuildBuff(id)) {
    return {
      id, ...upgrades[id], group: upgrades[id].build, tint: '#b1c5dd',
      rank: run.generalRanks[id] ?? 0, path: null,
    }
  }

  const path = id.split(':')[0] as BuildId
  const build = builds[path]
  return {
    id, ...buffDefinition(id)!, group: build.name + '流派', tint: build.tint,
    rank: run.buildRanks[id] ?? 0, path,
  }
}

export function collectedBuffsFor(run: Run) {
  const ids = [...Object.keys(run.buildRanks), ...Object.keys(run.generalRanks)] as UpgradeId[]
  return ids.map(id => describeBuff(run, id))
}

function newSynergies(run: Run, path: BuildId) {
  return Object.values(synergies).filter(({ paths: [first, second] }) =>
    (path === first && hasBuildBuff(run, second)) ||
    (path === second && hasBuildBuff(run, first)),
  )
}

function describeChoice(run: Run, id: UpgradeId) {
  const card = describeBuff(run, id)
  const { path, rank } = card
  const progress = path ? buildProgress(run, path) : 0

  // Only the first card of a path introduces it and activates pair bonuses.
  const newPath = path && progress === 0 ? path : null
  const unlocks = newPath ? newSynergies(run, newPath) : []
  const intro = newPath
    ? (!run.build && mainPerks[newPath]?.brief) || builds[newPath].style
    : null

  // Duplicate cards increase rank without adding a distinct piece.
  const unlockSpecialty = path && rank === 0 && progress + 1 === specialtyThreshold
    ? specialties[path] : null
  return { ...card, unlocks, progress, unlockSpecialty, intro }
}

export function offeredCardsFor(run: Run) {
  return run.offeredUpgrades.map(id => describeChoice(run, id))
}
