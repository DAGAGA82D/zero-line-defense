type Tone = readonly [wave: OscillatorType, from: number, to: number, seconds: number, gain: number, delay?: number]

const effects = {
  start: [['triangle', 330, 440, .12, .42], ['triangle', 495, 726, .18, .38, .10]],
  shot: [['triangle', 650, 165, .075, .24]],
  enemyHit: [['triangle', 1140, 775, .065, .29], ['sine', 252, 158, .085, .24]],
  defeat: [['square', 196, 78, .12, .18]],
  elite: [['sine', 370, 594, .18, .43], ['triangle', 740, 925, .17, .29, .12]],
  hit: [['sawtooth', 162, 50, .18, .42]],
  shield: [['sine', 480, 197, .18, .4], ['triangle', 880, 450, .10, .18]],
  summon: [['triangle', 406, 645, .12, .32], ['sine', 677, 1020, .13, .27, .08]],
  allyHit: [['triangle', 285, 109, .11, .24]],
  bomb: [['sine', 106, 37, .26, .52], ['sawtooth', 170, 61, .16, .13]],
  nova: [['sine', 105, 48, .3, .48], ['triangle', 225, 76, .26, .2]],
  arc: [['square', 1000, 340, .11, .13], ['triangle', 700, 1100, .09, .18, .05]],
  upgrade: [['sine', 416, 514, .12, .38], ['triangle', 625, 820, .18, .36, .09]],
  core: [['triangle', 440, 659, .12, .44], ['triangle', 700, 1050, .24, .38, .12]],
  repair: [['sine', 315, 810, .25, .42]],
  supply: [['square', 430, 528, .1, .18], ['triangle', 612, 800, .14, .33, .08]],
  emp: [['sawtooth', 420, 90, .24, .21], ['sine', 130, 42, .35, .4]],
  boss: [['sawtooth', 95, 75, .32, .25], ['triangle', 157, 126, .34, .48, .18]],
  spread: [['square', 210, 85, .19, .24]],
  ring: [['triangle', 340, 90, .29, .32]],
  laser: [['sawtooth', 240, 62, .40, .28], ['sine', 95, 50, .4, .36]],
  charge: [['sine', 390, 590, .15, .23], ['sine', 590, 780, .17, .24, .18]],
  discharge: [['sawtooth', 620, 82, .16, .13], ['triangle', 220, 48, .33, .28]],
  warning: [['triangle', 560, 710, .09, .28], ['triangle', 710, 900, .09, .26, .13]],
  countdown: [['sine', 920, 790, .10, .36]],
  advance: [['triangle', 350, 490, .13, .40], ['triangle', 560, 820, .21, .40, .12]],
  lost: [['triangle', 330, 155, .25, .37], ['sine', 135, 56, .36, .33, .21]],
  won: [['triangle', 390, 585, .18, .45], ['triangle', 658, 880, .19, .4, .15], ['sine', 980, 1175, .3, .35, .32]],
} as const satisfies Record<string, readonly Tone[]>

export type SoundCue = keyof typeof effects

const spacing: Partial<Record<SoundCue, number>> = {
  shot: .085, enemyHit: .11, defeat: .17, hit: .25, shield: .24, allyHit: .32, summon: .24, bomb: .18, arc: .19,
}

export function createSurvivalAudio() {
  let context: AudioContext | undefined
  let master: GainNode | undefined
  let muted = false
  const recent = new Map<SoundCue, number>()

  return {
    async unlock() {
      if (muted || typeof AudioContext === 'undefined') return
      try {
        if (!context) {
          context = new AudioContext()
          master = context.createGain()
          master.gain.value = .24
          master.connect(context.destination)
        }
        if (context.state === 'suspended') await context.resume()
      } catch {
        // A browser that blocks audio can still run the game.
      }
    },
    setMuted(value: boolean) {
      muted = value
      if (context && master) master.gain.setValueAtTime(muted ? 0 : .24, context.currentTime)
    },
    play(cue: SoundCue) {
      if (muted || !context || !master || context.state !== 'running') return
      const now = context.currentTime
      if (now - (recent.get(cue) ?? -Infinity) < (spacing[cue] ?? .12)) return
      recent.set(cue, now)
      for (const [wave, from, to, seconds, gain, delay = 0] of effects[cue] as readonly Tone[]) {
        const starts = now + delay
        const ends = starts + seconds
        const oscillator = context.createOscillator()
        const envelope = context.createGain()
        oscillator.type = wave
        oscillator.frequency.setValueAtTime(from, starts)
        oscillator.frequency.exponentialRampToValueAtTime(to, ends)
        envelope.gain.setValueAtTime(.001, starts)
        envelope.gain.linearRampToValueAtTime(gain, starts + .008)
        envelope.gain.exponentialRampToValueAtTime(.001, ends)
        oscillator.connect(envelope)
        envelope.connect(master)
        oscillator.onended = () => { oscillator.disconnect(); envelope.disconnect() }
        oscillator.start(starts)
        oscillator.stop(ends + .01)
      }
    },
    dispose() {
      if (context) void context.close().catch(() => {})
      context = undefined
      master = undefined
      recent.clear()
    },
  }
}
