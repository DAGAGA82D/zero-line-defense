<script setup lang="ts">
import { onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue'
import SurvivalVolume from './SurvivalVolume.vue'
import PixelIcon from './PixelIcon.vue'

// The public source distribution allows a local, user-supplied soundtrack.
const tracks = import.meta.glob<string>('../assets/*.mp3', { eager: true, query: '?url&no-inline', import: 'default' })
const track = tracks['../assets/zero-line-bgm.mp3']
const props = defineProps<{ active: boolean; paused: boolean }>()
const player = useTemplateRef('player')
const enabled = ref(true)
const volume = ref(1 / 3)
const visible = ref(!document.hidden)
const blocked = ref(false)

function updateVisibility() {
  visible.value = !document.hidden
}

async function play() {
  const audio = player.value
  if (!audio) return
  blocked.value = false
  try {
    await audio.play()
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') return
    blocked.value = true
  }
}

watch([() => props.active, () => props.paused, enabled, visible], () => {
  const audio = player.value
  if (!audio) return
  if (props.active && !props.paused && enabled.value && visible.value) {
    void play()
  } else {
    audio.pause()
    blocked.value = false
    if (!props.active && audio.currentTime) audio.currentTime = 0
  }
})

onMounted(() => {
  document.addEventListener('visibilitychange', updateVisibility)
})
onUnmounted(() => document.removeEventListener('visibilitychange', updateVisibility))
</script>

<template>
  <span v-if="track" class="bgm-control">
    <audio ref="player" :src="track" :volume="volume" loop preload="none" />
    <button class="game-action hud-button" type="button" aria-label="背景音樂" :aria-pressed="enabled" :title="enabled ? '關閉背景音樂' : '開啟背景音樂'" @click="enabled = !enabled">
      <PixelIcon :name="enabled ? 'music' : 'mute'" /><span class="hud-label">BGM</span>
    </button>
    <SurvivalVolume channel="music" label="背景音樂音量" :initial="volume" @volume="volume = $event" />
    <button v-if="blocked" class="game-action hud-button" type="button" @click="play">重新播放音樂</button>
  </span>
</template>

<style scoped>
.bgm-control { display: contents; }
</style>
