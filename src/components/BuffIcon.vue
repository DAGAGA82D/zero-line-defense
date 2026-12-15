<script lang="ts">
const motifs = {
  target: 'M12 4a8 8 0 1 0 0 16 8 8 0 1 0 0-16M12 9a3 3 0 1 0 0 6 3 3 0 1 0 0-6M12 2v4m0 12v4M2 12h4m12 0h4',
  bolt: 'M14 2 5 14h6l-1 8 9-12h-6l1-8z',
  rounds: 'M4 8h12l4-2-4-2H4zM4 14h12l4-2-4-2H4zM4 20h12l4-2-4-2H4z',
  chain: 'M10 8 13 5a4 4 0 0 1 6 6l-3 3M14 16l-3 3a4 4 0 0 1-6-6l3-3M9 15l6-6',
  burst: 'M12 2v4m0 12v4M2 12h4m12 0h4M5 5l3 3m8 8 3 3m0-14-3 3m-8 8-3 3M12 8l4 4-4 4-4-4z',
  shield: 'M12 3 20 6v5c0 5-3 8-8 10-5-2-8-5-8-10V6zM8 12l3 3 5-6',
  repair: 'M9 4h6v5h5v6h-5v5H9v-5H4V9h5z',
  speed: 'M3 6l6 6-6 6M10 6l6 6-6 6M17 6l5 6-5 6',
  magnet: 'M4 4h5v9a3 3 0 0 0 6 0V4h5v9a8 8 0 0 1-16 0zM4 8h5m6 0h5',
  range: 'M3 17h18M3 13v7m18-7v7M7 9l-4-4 4-3m10 7 4-4-4-3M3 5h18',
  armor: 'M3 8l9-5 9 5-9 5zM3 12l9 5 9-5M3 16l9 5 9-5',
  charge: 'M3 7h16v10H3zM19 10h2v4h-2M11 8l-3 5h4l-1 3 4-5h-4z',
  pierce: 'M3 12h18m-5-5 5 5-5 5M7 4l3 3m-3 13 3-3m3-14 2 3m-2 15 2-3',
  summon: 'M7 9h10v8H7zM9 12h1m4 0h1M12 9V6m-2 9h4M3 12a9 9 0 0 1 18 0M3 16v4h4m10 0h4v-4',
} as const

type Motif = keyof typeof motifs

const iconMotifs: Record<string, Motif> = {
  primary: 'pierce', barrage: 'rounds', arc: 'chain', nova: 'burst', shield: 'shield', summon: 'summon',
  magnet: 'magnet', repair: 'repair', charge: 'charge', bolt: 'bolt',
  rate: 'speed', speed: 'speed', range: 'range', armor: 'armor',
}
const images = new Map<string, string>()
</script>

<script setup lang="ts">
import { computed } from 'vue'

const props = defineProps<{ id: string; tint?: string }>()
const icon = computed(() => {
  const [family = ''] = props.id.split(':', 1)
  const motif = iconMotifs[family] ?? 'target'
  const color = props.tint?.startsWith('#') ? props.tint : '#a8bdd2'
  const cacheKey = motif + color
  const cached = images.get(cacheKey)
  if (cached) return cached

  const surface = document.createElement('canvas')
  surface.width = surface.height = 48
  const context = surface.getContext('2d')
  if (!context) return ''
  context.scale(2, 2)
  context.strokeStyle = color
  context.lineWidth = 1.65
  context.lineCap = 'round'
  context.lineJoin = 'round'
  context.stroke(new Path2D(motifs[motif]))
  const result = surface.toDataURL()
  images.set(cacheKey, result)
  return result
})
</script>

<template>
  <span class="buff-icon" aria-hidden="true">
    <img v-if="icon" :src="icon" width="48" height="48" alt="" draggable="false">
  </span>
</template>

<style scoped>
.buff-icon { display: inline-grid; place-items: center; flex: none; width: var(--buff-icon-size, 24px); height: var(--buff-icon-size, 24px); vertical-align: middle; }
.buff-icon img { display: block; width: 100%; height: 100%; }
</style>
