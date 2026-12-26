<script setup lang="ts">
import { computed } from 'vue'
import { drawSprite } from '../game/pixelSprites.ts'
import type { EnemyKind, OperatorId } from '../game/survival.ts'

const props = defineProps<{ sprite: EnemyKind | OperatorId }>()
const portrait = computed(() => {
  const canvas = document.createElement('canvas')
  canvas.width = 120
  canvas.height = 94
  const context = canvas.getContext('2d')
  if (!context) return ''
  drawSprite(context, props.sprite, 60, 49, props.sprite === 'boss' ? 1.65 : 2.25)
  return canvas.toDataURL()
})
</script>

<template>
  <img v-if="portrait" :src="portrait" width="120" height="94" alt="" draggable="false">
</template>

<style scoped>
img { display: block; width: 100%; height: auto; image-rendering: pixelated; }
</style>
