<script setup lang="ts">
import { onMounted, onUnmounted, ref, useTemplateRef, watch } from 'vue'

const tracks = import.meta.glob<string>('../assets/*.mp3', { eager: true, query: '?url', import: 'default' })
const track = tracks['../assets/zero-line-bgm.mp3']

const props = defineProps<{ active: boolean; paused: boolean }>()
const player = useTemplateRef('player')
const enabled = ref(true)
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

onMounted(() => document.addEventListener('visibilitychange', updateVisibility))
onUnmounted(() => document.removeEventListener('visibilitychange', updateVisibility))
</script>

<template>
  <section v-if="track" class="bgm-player" aria-label="背景音樂">
    <audio ref="player" :src="track" loop preload="none" />
    <button type="button" aria-label="背景音樂" :aria-pressed="enabled" @click="enabled = !enabled">
      {{ enabled ? 'BGM 開啟' : 'BGM 關閉' }}
    </button>
    <button v-if="blocked" type="button" @click="play">重新播放音樂</button>
  </section>
</template>

<style scoped>
.bgm-player { min-width: 200px; padding: 8px; border: 1px solid var(--line); background: #0b1725; }
button { min-height: 40px; padding: 6px 10px; border: 1px solid var(--line); color: var(--ink); background: #102235; font: inherit; font-size: .86rem; cursor: pointer; }
button[aria-pressed='true'] { border-color: var(--accent); }
</style>
