<script setup lang="ts">
import SurvivalGame from './components/SurvivalGame.vue'
</script>

<template>
  <div class="arcade-shell">
    <header class="arcade-header">
      <a href="https://github.com/DAGAGA82D"><span aria-hidden="true">←</span> GitHub 個人首頁</a>
    </header>
    <main class="arcade-main">
      <div class="arcade-intro">
        <h1>零號防線</h1>
        <p>用一條命連闖十關。一路強化武裝，從維修通道打到主控中樞。</p>
      </div>
      <SurvivalGame />
    </main>
  </div>
</template>
