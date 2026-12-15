const rampDuration = .52
export const buffResumeDuration = .16 + rampDuration

export function advanceBuffResume(remaining: number, dt: number) {
  if (remaining <= 0) return { remaining: 0, combatDelta: dt }

  const next = Math.max(0, remaining - dt)
  const slowBefore = Math.min(remaining, rampDuration)
  const slowAfter = Math.min(next, rampDuration)
  const rampDelta = (slowBefore - slowAfter) * (1 - (slowBefore + slowAfter) / (2 * rampDuration))
  return { remaining: next, combatDelta: rampDelta + Math.max(0, dt - remaining) }
}
