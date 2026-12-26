<script setup lang="ts">
import { canBuyResearch, researchBranches, researchNodes, type Research, type ResearchId } from '../game/research.ts'

defineProps<{ research: Research; available: boolean }>()
defineEmits<{ buy: [id: ResearchId] }>()
</script>

<template>
  <section id="research-tree" class="research-tree" aria-labelledby="research-title">
    <header>
      <div>
        <h3 id="research-title">局外技能樹</h3>
        <p>每通過一關獲得 1 點研發點。節點須依序解鎖，能力從下一局生效。</p>
      </div>
      <p class="research-balance"><strong>{{ research.points }}</strong> 研發點</p>
    </header>
    <p v-if="!available" class="research-lock">本局進行中，結束挑戰後可研發。</p>
    <div class="research-branches">
      <section v-for="branch in researchBranches" :key="branch.name" :style="{ '--branch-color': branch.tint }">
        <h4>{{ branch.name }}</h4>
        <ol>
          <li v-for="id in branch.nodes" :key="id">
            <button
              type="button"
              class="research-node game-action"
              :class="{ unlocked: research.unlocked.includes(id) }"
              :disabled="!available || !canBuyResearch(research, id)"
              @click="$emit('buy', id)"
            >
              <strong>{{ researchNodes[id].name }}</strong>
              <span class="node-cost">{{ research.unlocked.includes(id) ? '已研發' : researchNodes[id].cost + ' 點' }}</span>
              <span class="node-effect">{{ researchNodes[id].effect }}</span>
            </button>
          </li>
        </ol>
      </section>
    </div>
  </section>
</template>

<style scoped>
.research-tree { scroll-margin-top: 14px; }
.research-tree header { display: flex; align-items: start; justify-content: space-between; flex-wrap: wrap; gap: 8px 16px; }
.research-tree h3 { margin: 0; color: var(--ink); font-size: 1.1rem; letter-spacing: .06em; }
.research-tree header p, .research-lock { margin: 5px 0 0; color: var(--muted); font-size: .83rem; line-height: 1.6; }
.research-balance { white-space: nowrap; }
.research-balance strong { color: var(--accent); font: 750 1.65rem var(--mono); font-variant-numeric: tabular-nums; }
.research-lock { padding: 6px 10px; border: 2px dashed var(--line); width: fit-content; }
.research-branches { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 12px 16px; margin-top: 14px; }
.research-branches h4 { margin: 0 0 8px; color: var(--branch-color); font-size: .95rem; letter-spacing: .06em; }
.research-branches ol { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.research-branches li { position: relative; }
.research-branches li + li::before { position: absolute; bottom: 100%; left: 16px; width: 2px; height: 8px; background: var(--line); content: ""; }
.research-node { --unit-color: var(--branch-color); width: 100%; min-height: 64px; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 3px 7px; align-items: baseline; padding: 8px 10px 10px; text-align: left; font-size: .8rem; }
.research-node:disabled { opacity: 1; }
.research-node:disabled:not(.unlocked) { color: var(--muted); background: var(--sunk); }
.research-node.unlocked { border-color: var(--branch-color); background: color-mix(in srgb, var(--branch-color) 12%, var(--raised)); }
.node-cost { color: var(--branch-color); font-size: .72rem; white-space: nowrap; }
.node-effect { grid-column: 1 / -1; color: var(--muted); font-size: .75rem; line-height: 1.5; }
@media (max-width: 620px) {
  .research-branches { grid-template-columns: 1fr; }
}
</style>
