// Pixel-style sound effects generated with ElevenLabs (eleven_text_to_sound_v3, 8-bit chiptune prompts).
// The page CSP forbids fetch (connect-src 'none'), so clips play through <audio> elements, not decoded buffers.
const files = import.meta.glob<string>('../assets/sfx/*.mp3', { eager: true, query: '?url&no-inline', import: 'default' })
const clip = (name: string) => files[`../assets/sfx/${name}.mp3`]!

const cues = ['start', 'shot', 'enemyHit', 'bossDefeat', 'hit', 'shield', 'allyHit', 'bomb', 'nova',
  'arc', 'upgrade', 'repair', 'supply', 'emp', 'boss', 'charge', 'discharge', 'countdown', 'lost', 'won'] as const

export type SoundCue = typeof cues[number]

// Balance the clips by average level as well as peak. Leave room for hits and warnings above gunfire.
const loudness: Record<SoundCue, number> = {
  shot: .22, enemyHit: .52, allyHit: .38, arc: .37, bomb: .58, nova: .43,
  hit: .54, shield: .68, bossDefeat: .49, boss: .55, countdown: .45,
  charge: .48, discharge: .74, start: .8, upgrade: .54, repair: .45, supply: .71, emp: .64,
  lost: .77, won: .8,
}

// Vary combat sounds slightly. Keep warning tones and musical cues in tune.
const pitchRange: Partial<Record<SoundCue, number>> = {
  shot: .025, enemyHit: .045, allyHit: .03, arc: .025, bomb: .03,
}

const spacing: Partial<Record<SoundCue, number>> = {
  shot: .12, enemyHit: .12, hit: .25, shield: .24, allyHit: .32, bomb: .26, arc: .19,
}

// Rapid cues like shots overlap, so each keeps a few voices and reuses the oldest.
const pitchSteps = [0, 1, -1]

function createPlayer(cue: SoundCue) {
  const player = new Audio(clip(cue === 'bossDefeat' ? 'elite' : cue))
  player.preload = 'auto'
  if (pitchRange[cue]) player.preservesPitch = false
  return player
}

export function createSurvivalAudio() {
  let masterVolume = .6
  const gains = new WeakMap<HTMLAudioElement, number>()
  let pools: Map<SoundCue, { players: HTMLAudioElement[]; next: number }> | undefined
  let muted = false
  const recent = new Map<SoundCue, number>()

  return {
    async unlock() {
      if (muted || pools || typeof Audio === 'undefined') return
      pools = new Map(cues.map(cue => [cue, {
        players: [createPlayer(cue)],
        next: 0,
      }]))
    },
    get volume() { return masterVolume },
    setVolume(value: number) {
      masterVolume = value
      pools?.forEach(({ players }) => {
        for (const player of players) {
          if (!player.paused) player.volume = masterVolume * (gains.get(player) ?? 0)
        }
      })
    },
    setMuted(value: boolean) {
      muted = value
      if (muted) pools?.forEach(({ players }) => players.forEach(player => player.pause()))
    },
    play(cue: SoundCue) {
      if (muted || !pools) return
      const now = performance.now() / 1000
      if (now - (recent.get(cue) ?? -Infinity) < (spacing[cue] ?? .12)) return
      recent.set(cue, now)
      const pool = pools.get(cue)!
      // Keep one warm player per clip. Allocate extra voices only for overlapping tails.
      let player = pool.players.find(other => other.paused || other.ended)
      if (!player && pool.players.length < pitchSteps.length) {
        player = createPlayer(cue)
        pool.players.push(player)
      }
      player ??= pool.players.reduce((a, b) => a.currentTime > b.currentTime ? a : b)
      const range = pitchRange[cue]
      if (range) player.playbackRate = 1 + pitchSteps[pool.next]! * range
      pool.next = (pool.next + 1) % pitchSteps.length
      let layers = 1
      for (const other of pool.players) {
        if (other !== player && !other.paused && !other.ended) layers++
      }
      const gain = loudness[cue] / Math.sqrt(layers)
      gains.set(player, gain)
      player.volume = masterVolume * gain
      player.currentTime = 0
      // Autoplay can still be refused; the game keeps running silently.
      void player.play().catch(() => {})
    },
    dispose() {
      pools?.forEach(({ players }) => players.forEach(player => {
        player.pause()
        player.removeAttribute('src')
        player.load()
      }))
      pools = undefined
      recent.clear()
    },
  }
}
