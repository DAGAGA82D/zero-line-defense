<script setup lang="ts">
import { onMounted, ref } from 'vue'

const props = defineProps<{ channel: 'sound' | 'music'; label: string; initial: number }>()
const emit = defineEmits<{ volume: [value: number] }>()
const key = `factory-survival-${props.channel}-volume-v1`
const percent = ref(Math.round(props.initial * 100))

onMounted(() => {
  try {
    const saved = localStorage.getItem(key)
    if (saved !== null && /^(100|[1-9]?\d)$/.test(saved)) {
      percent.value = Number(saved)
      emit('volume', percent.value / 100)
    }
  } catch {
    // Volume controls still work when storage is unavailable.
  }
})

function adjust(event: Event) {
  percent.value = (event.target as HTMLInputElement).valueAsNumber
  emit('volume', percent.value / 100)
}

function save() {
  try {
    localStorage.setItem(key, String(percent.value))
  } catch {
    // Keep the current level for this session.
  }
}
</script>

<template>
  <label class="volume-control">
    <input type="range" min="0" max="100" :value="percent" :aria-label="label" :aria-valuetext="`${percent}%`" @input="adjust" @change="save" />
    <span aria-hidden="true">{{ percent }}%</span>
  </label>
</template>

<style scoped>
.volume-control { display: flex; align-items: center; gap: 8px; padding: 0 6px; color: var(--ink); font: 700 .8rem var(--mono); }
.volume-control input { flex: 1; min-width: 0; width: 100px; height: 32px; margin: 0; accent-color: var(--accent); cursor: pointer; }
.volume-control span { min-width: 4ch; text-align: right; }
</style>
