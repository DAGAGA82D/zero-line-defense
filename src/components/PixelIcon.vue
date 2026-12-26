<script setup lang="ts">
import { computed } from 'vue'

// Each icon is a list of [x, y, width, height] cells on an 8 × 8 grid; overlapping cells punch holes (even-odd).
const icons = {
  sound: [[0, 3, 2, 2], [2, 2, 1, 4], [3, 1, 1, 6], [5, 3, 1, 2], [6, 1, 1, 1], [7, 2, 1, 4], [6, 6, 1, 1]],
  mute: [[0, 3, 2, 2], [2, 2, 1, 4], [3, 1, 1, 6], [5, 2, 1, 1], [7, 2, 1, 1], [6, 3, 1, 2], [5, 5, 1, 1], [7, 5, 1, 1]],
  music: [[4, 0, 1, 6], [5, 0, 2, 1], [7, 1, 1, 2], [1, 5, 3, 2], [2, 7, 2, 1], [4, 6, 1, 1]],
  pause: [[1, 1, 2, 6], [5, 1, 2, 6]],
  manual: [[0, 1, 2, 2], [3, 1, 5, 2], [0, 5, 2, 2], [3, 5, 5, 2]],
  expand: [[0, 0, 3, 1], [0, 1, 1, 2], [5, 0, 3, 1], [7, 1, 1, 2], [0, 7, 3, 1], [0, 5, 1, 2], [5, 7, 3, 1], [7, 5, 1, 2]],
  shrink: [[2, 0, 1, 3], [0, 2, 2, 1], [5, 0, 1, 3], [6, 2, 2, 1], [0, 5, 2, 1], [2, 5, 1, 3], [6, 5, 2, 1], [5, 5, 1, 3]],
  gear: [[3, 0, 2, 1], [3, 7, 2, 1], [0, 3, 1, 2], [7, 3, 1, 2], [1, 1, 6, 6], [3, 3, 2, 2]],
  close: [[1, 1, 1, 1], [2, 2, 1, 1], [3, 3, 2, 2], [5, 2, 1, 1], [6, 1, 1, 1], [2, 5, 1, 1], [1, 6, 1, 1], [5, 5, 1, 1], [6, 6, 1, 1]],
} satisfies Record<string, number[][]>

const props = defineProps<{ name: keyof typeof icons }>()
const path = computed(() => icons[props.name].map(([x, y, w, h]) => `M${x} ${y}h${w}v${h}h-${w}z`).join(''))
</script>

<template>
  <svg class="pixel-icon" viewBox="0 0 8 8" width="16" height="16" aria-hidden="true" focusable="false" shape-rendering="crispEdges">
    <path :d="path" fill="currentColor" fill-rule="evenodd" />
  </svg>
</template>

<style scoped>
.pixel-icon { flex: none; display: block; width: var(--pixel-icon-size, 16px); height: var(--pixel-icon-size, 16px); }
</style>
