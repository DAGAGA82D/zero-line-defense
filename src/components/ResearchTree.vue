<script setup lang="ts">
import { canBuyResearch, researchBranches, researchNodes, type Research, type ResearchId } from '../game/research'

defineProps<{ research: Research; available: boolean }>()
defineEmits<{ buy: [id: ResearchId] }>()
</script>

<template>
  <section id="research-tree" class="research-tree" aria-labelledby="research-title">
    <header>
      <div>
        <h2 id="research-title">局外技能樹</h2>
        <p>每通過一關獲得 1 點研發點。節點須依序解鎖，能力從下一局生效。</p>
      </div>
      <p class="research-balance"><strong>{{ research.points }}</strong> 研發點</p>
    </header>
    <p v-if="!available" class="research-lock">本局進行中，結束挑戰後可研發。</p>
    <div class="research-branches">
      <section v-for="branch in researchBranches" :key="branch.name" :style="{ '--branch-color': branch.tint }">
        <h3>{{ branch.name }}</h3>
        <ol>
          <li v-for="id in branch.nodes" :key="id">
            <button
              type="button"
              class="research-node"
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
.research-tree { margin-top: 8px; padding: clamp(14px, 3vw, 24px); border: 1px solid var(--line); background: #0c1a29; scroll-margin-top: 14px; }
.research-tree header { display: flex; align-items: start; justify-content: space-between; flex-wrap: wrap; gap: 8px 16px; }
.research-tree h2 { margin: 0; color: var(--ink); font-size: 1.45rem; }
.research-tree header p, .research-lock { margin: 5px 0 0; color: var(--muted); font-size: .83rem; line-height: 1.6; }
.research-balance { white-space: nowrap; }
.research-balance strong { color: var(--accent); font: 750 1.65rem var(--mono); }
.research-branches { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 9px 16px; margin-top: 12px; }
.research-branches h3 { margin: 0 0 8px; color: var(--branch-color); font-size: .99rem; }
.research-branches ol { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; }
.research-branches li { position: relative; }
.research-branches li + li::before { position: absolute; bottom: 100%; left: 15px; height: 8px; border-left: 1px solid var(--line); content: ""; }
.research-node { width: 100%; min-height: 61px; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 3px 7px; align-items: baseline; padding: 7px 9px; text-align: left; color: var(--ink); background: #14243a; border: 1px solid var(--line); border-radius: 4px; font: inherit; font-size: .8rem; cursor: pointer; }
.research-node:enabled:hover { border-color: var(--branch-color); }
.research-node:disabled { cursor: default; }
.research-node:disabled:not(.unlocked) { color: var(--muted); background: #101d2d; }
.research-node.unlocked { border-left: 2px solid var(--branch-color); }
.node-cost { color: var(--branch-color); font-size: .72rem; white-space: nowrap; }
.node-effect { grid-column: 1 / -1; color: var(--muted); font-size: .75rem; line-height: 1.5; }
@media (max-width: 620px) {
  .research-branches { grid-template-columns: 1fr; }
}
</style>
