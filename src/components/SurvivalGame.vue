<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, reactive, ref, useTemplateRef } from 'vue'
import BuffIcon from './BuffIcon.vue'
import GameSprite from './GameSprite.vue'
import ResearchTree from './ResearchTree.vue'
import SurvivalBgm from './SurvivalBgm.vue'
import { drawArena } from '../game/drawSurvival'
import { cameraOrigin } from '../game/world'
import { buildRankLimit, isBuildBuff, mainPerks, specialties, specialtyThreshold, synergies } from '../game/builds'
import { bossAttackTypes, bossProfiles } from '../game/bossAttacks'
import { createSurvivalAudio } from '../game/survivalAudio'
import { advanceBuffResume, buffResumeDuration } from '../game/buffResume'
import { commanderTypes, summonLimit, vehicleTypes, type VehicleKind } from '../game/summons'
import { buyResearch, createResearch, readResearch, researchBonuses, researchKey, rewardClear, type Research, type ResearchId } from '../game/research'
import { activateStation, activeSynergies, advanceRun, arena, buffDefinition, buildBuffs, buildProgress, builds, chooseBuildBuff, choosePower, chooseUpgrade, completedBuilds, createRun, evolution, hasBuildBuff, hostiles, magnetRemaining, nearbyStation, operators, powers, pulseLane, stageCount, stages, stationAt, stationBlock, stationTypes, upgrades, type BuildId, type OperatorId, type Point, type PowerId, type Station, type UpgradeId } from '../game/survival'

const recordKey = 'factory-survival-best-cleared-v1'
const soundKey = 'factory-survival-sound-muted-v1'
const muted = ref(false)
const audio = createSurvivalAudio()
const best = ref(0)
const research = ref(createResearch())

const movementKeys = new Set(['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 'd', 'w', 's'])
const powerIds = Object.keys(powers) as PowerId[]
const canvas = useTemplateRef('canvas')
const missionLayout = useTemplateRef('missionLayout')
const fullscreenButton = useTemplateRef('fullscreenButton')
const screenMode = ref<'normal' | 'native' | 'expanded'>('normal')
const fullscreen = computed(() => screenMode.value !== 'normal')
const stationHint = ref('')
let stationHintTimer = 0
const action = useTemplateRef('action')
const overlay = useTemplateRef('overlay')

const run = reactive(createRun())
const mainBuild = computed(() => run.build ? {
  ...builds[run.build],
  perk: mainPerks[run.build]?.effect,
  collected: buildProgress(run, run.build),
  total: Object.keys(buildBuffs[run.build]).length,
} : null)
const completeSets = computed(() => completedBuilds(run))
const synergyIds = computed(() => activeSynergies(run))
const squadEnabled = computed(() => hasBuildBuff(run, 'summon') || run.coreRanks.summon > 0)
const commander = computed(() => run.summons.boss)
const allyCount = computed(() => run.summons.units.length + Number((commander.value?.hp ?? 0) > 0))
const allyHitName = computed(() => {
  const hit = run.summons.lastHit
  if (!hit) return ''
  return hit.kind === 'boss' ? '助戰首領' : vehicleTypes[hit.kind].name
})
const activeVehicles = computed(() => (Object.keys(vehicleTypes) as VehicleKind[])
  .map(kind => ({ ...vehicleTypes[kind], count: run.summons.units.filter(unit => unit.kind === kind).length }))
  .filter(vehicle => vehicle.count > 0))

function powerDescription(id: PowerId) {
  const bonus = run.build === id ? mainPerks[id]?.core : undefined
  return powers[id].effect + (bonus ?? '')
}

function describeBuff(id: UpgradeId) {
  if (!isBuildBuff(id)) return { id, ...upgrades[id], group: upgrades[id].build, tint: '#b1c5dd', rank: run.generalRanks[id] ?? 0, path: null }
  const path = id.split(':')[0] as BuildId
  return { id, ...buffDefinition(id)!, group: builds[path].name + '流派', tint: builds[path].tint, rank: run.buildRanks[id] ?? 0, path }
}

const offeredCards = computed(() => run.offeredUpgrades.map(id => {
  const card = describeBuff(id)
  const unlocks = card.path && !hasBuildBuff(run, card.path) ? Object.values(synergies).filter(({ paths }) => {
    const [first, second] = paths
    return (card.path === first && hasBuildBuff(run, second)) || (card.path === second && hasBuildBuff(run, first))
  }) : []
  const progress = card.path ? buildProgress(run, card.path) : 0
  const unlockSpecialty = card.path && !card.rank && progress === specialtyThreshold - 1
    ? specialties[card.path] : null
  const intro = card.path && !progress
    ? (!run.build && mainPerks[card.path]?.brief) || builds[card.path].style
    : null
  return { ...card, unlocks, progress, unlockSpecialty, intro }
}))
const collectedBuffs = computed(() => {
  const ids = [...Object.keys(run.buildRanks), ...Object.keys(run.generalRanks)] as UpgradeId[]
  return ids.map(describeBuff)
})
const mode = ref<'ready' | 'running' | 'paused'>('ready')
const bgmActive = computed(() => mode.value !== 'ready' && run.phase !== 'lost' && run.phase !== 'won')
const buffResumeLeft = ref(0)
const upgradeNotice = ref('強化完成')
const playing = computed(() => mode.value === 'running' && run.phase === 'playing')
const drafting = computed(() => run.phase === 'upgrade' || run.phase === 'power')
const stage = computed(() => stages[run.stage])
const stationInReach = computed(() => playing.value && !run.entryRemaining && !buffResumeLeft.value ? nearbyStation(run) : null)
const stationPrompt = computed(() => {
  const station = stationInReach.value
  if (!station) return null
  const block = stationBlock(run, station)
  const label = block === 'used' ? '本關已使用' : block === 'full' ? '機體已滿' : block === 'owned' ? '磁鐵已啟用' : ''
  const view = cameraOrigin(run.player)
  return {
    station,
    label,
    spec: stationTypes[station.kind],
    left: `${(station.x - view.x) / arena.width * 100}%`,
    top: `${(station.y - view.y + 40) / arena.height * 100}%`,
  }
})
const empSeconds = computed(() => Math.max(0, Math.ceil(run.empUntil - run.elapsed)))
const magnetSeconds = computed(() => Math.ceil(magnetRemaining(run)))
const operator = computed(() => operators[run.operator])
const canConfigure = computed(() => mode.value === 'ready' || run.phase === 'lost' || run.phase === 'won')
const secondsLeft = computed(() => Math.max(0, Math.ceil(stage.value.duration - run.elapsed)))
const countdown = computed(() => {
  if (!playing.value) return null
  if (run.entryRemaining > 0) return { entering: true, title: `第 ${run.sector} 關 · ${stage.value.name}`, seconds: Math.ceil(run.entryRemaining) }
  if (secondsLeft.value > 0 && secondsLeft.value <= 3) return { entering: false, title: '生存倒數', seconds: secondsLeft.value }
  return null
})
const lane = computed(() => playing.value ? pulseLane(run) : null)
const integrity = computed(() => Math.ceil(run.player.hp / run.player.maxHp * 100))
const boss = computed(() => run.enemies.find(enemy => enemy.kind === 'boss'))
const bossAttacks = computed(() => bossProfiles[run.stage].attacks)
const installedPowers = computed(() => powerIds.filter(id => run.coreRanks[id] > 0))
const eliteStatus = computed(() => {
  if (run.powerDrops.length) return '◆ 核心可拾取'
  if (run.enemies.some(enemy => enemy.kind === 'elite')) return '精英出現'
  return ''
})
const tier = computed(() => evolution(run.cores))
const stateTitle = computed(() => {
  if (run.phase === 'won') return `${stageCount} 關全數通過`
  if (run.phase === 'lost') return '機體已停機'
  if (mode.value === 'paused') return '已暫停'
  return '一命挑戰'
})
const summary = computed(() => `已通過 ${run.cleared} 關，累計擊退 ${run.kills} 架無人機。`)

function saveResearch(data: Research) {
  research.value = data
  try {
    localStorage.setItem(researchKey, JSON.stringify(data))
  } catch {
    // Keep the purchases for subsequent runs in this page session.
  }
}

function buyNode(id: ResearchId) {
  if (!canConfigure.value) return
  const next = buyResearch(research.value, id)
  if (!next) return
  saveResearch(next)
  if (mode.value === 'ready') prepare()
}

function recordClear() {
  saveResearch(rewardClear(research.value))
  if (run.cleared <= best.value) return
  best.value = run.cleared
  try {
    localStorage.setItem(recordKey, String(best.value))
  } catch {
    // Record remains available for this page session.
  }
}

const pressed = new Set<string>()
let pointer: (Point & { id: number; moved: boolean }) | null = null
let touchDirection: Point = { x: 0, y: 0 }
let context: CanvasRenderingContext2D | null = null
let observer: IntersectionObserver | undefined
let canvasResize: ResizeObserver | undefined
let frame = 0
let lastFrame = 0
let motionPreference: MediaQueryList | undefined

function clearPointer() {
  pointer = null
  touchDirection = { x: 0, y: 0 }
}

function clearControls() {
  pressed.clear()
  clearPointer()
}

function onCanvasBlur() {
  if (drafting.value) clearPointer()
  else clearControls()
}

function stopLoop(keepMovement = false) {
  cancelAnimationFrame(frame)
  frame = 0
  lastFrame = 0
  if (keepMovement) clearPointer()
  else clearControls()
}

function focusCanvas() {
  canvas.value?.focus({ preventScroll: true })
}

function paintArena() {
  if (context) drawArena(context, run, motionPreference?.matches)
}

function resizeCanvas() {
  const surface = canvas.value
  if (!surface || !context) return
  const { width, height } = surface.getBoundingClientRect()
  if (!width || !height) return

  // Keep the game in logical arena coordinates and size the bitmap for the display.
  const pixelRatio = Math.min(window.devicePixelRatio, 4096 / Math.max(width, height))
  const pixelWidth = Math.max(1, Math.round(width * pixelRatio))
  const pixelHeight = Math.max(1, Math.round(height * pixelRatio))
  if (surface.width !== pixelWidth) surface.width = pixelWidth
  if (surface.height !== pixelHeight) surface.height = pixelHeight
  context.setTransform(pixelWidth / arena.width, 0, 0, pixelHeight / arena.height, 0, 0)
  paintArena()
}

function keyDirection(positive: string, negative: string, alternatePositive: string, alternateNegative: string) {
  return Number(pressed.has(positive) || pressed.has(alternatePositive))
    - Number(pressed.has(negative) || pressed.has(alternateNegative))
}

function tick(now: number) {
  const dt = lastFrame ? Math.min((now - lastFrame) / 1000, 0.05) : 0
  lastFrame = now
  const clearedBefore = run.cleared
  const beforeCountdown = countdown.value?.seconds
  const { remaining, combatDelta } = advanceBuffResume(buffResumeLeft.value, dt)
  buffResumeLeft.value = remaining
  if (combatDelta > 0) advanceRun(run, combatDelta, pointer ? touchDirection : {
    x: keyDirection('arrowright', 'arrowleft', 'd', 'a'),
    y: keyDirection('arrowdown', 'arrowup', 's', 'w'),
  })
  if (run.cleared > clearedBefore) {
    clearStationHint()
    recordClear()
    audio.play(run.phase === 'won' ? 'won' : 'advance')
  }
  for (const cue of run.cues) audio.play(cue)
  run.cues.clear()
  if (countdown.value && countdown.value.seconds !== beforeCountdown) audio.play('countdown')
  if (run.phase === 'lost') audio.play('lost')
  paintArena()
  if (playing.value) {
    frame = requestAnimationFrame(tick)
  } else {
    stopLoop(drafting.value)
    const target = drafting.value ? overlay : action
    void nextTick(() => target.value?.focus({ preventScroll: true }))
  }
}

function resume() {
  mode.value = 'running'
  focusCanvas()
  if (!frame) frame = requestAnimationFrame(tick)
}

function prepare(unitId: OperatorId = run.operator) {
  stopLoop()
  clearStationHint()
  buffResumeLeft.value = 0
  mode.value = 'ready'
  Object.assign(run, createRun('service', unitId, undefined, researchBonuses(research.value)))
  paintArena()
}

function start() {
  if (mode.value !== 'ready') prepare()
  void audio.unlock().then(() => audio.play('start'))
  resume()
}

function toggleSound() {
  muted.value = !muted.value
  audio.setMuted(muted.value)
  if (!muted.value) void audio.unlock().then(() => audio.play('supply'))
  try {
    localStorage.setItem(soundKey, String(muted.value))
  } catch {
    // The current session still honors the selection.
  }
}

function pause(restoreFocus = true) {
  if (!playing.value) return
  mode.value = 'paused'
  stopLoop()
  if (restoreFocus) void nextTick(() => action.value?.focus({ preventScroll: true }))
}

function selectUpgrade(upgrade: UpgradeId) {
  const specialty = offeredCards.value.find(card => card.id === upgrade)?.unlockSpecialty
  upgradeNotice.value = specialty ? '解鎖 · ' + specialty.name : '強化完成'
  if (isBuildBuff(upgrade)) chooseBuildBuff(run, upgrade)
  else chooseUpgrade(run, upgrade)
  if (run.phase !== 'playing') return
  audio.play(specialty ? 'core' : 'upgrade')
  buffResumeLeft.value = buffResumeDuration
  resume()
}

function installPower(power: PowerId) {
  upgradeNotice.value = powers[power].name
  const before = run.cores
  choosePower(run, power)
  if (before === run.cores) return
  audio.play('core')
  if (run.phase === 'playing') {
    buffResumeLeft.value = buffResumeDuration
    resume()
  }
  else void nextTick(() => overlay.value?.focus({ preventScroll: true }))
}

function clearStationHint() {
  window.clearTimeout(stationHintTimer)
  stationHint.value = ''
}

function showStationHint(message: string) {
  clearStationHint()
  stationHint.value = message
  stationHintTimer = window.setTimeout(clearStationHint, 2800)
}

function useStation(station: Station | null = stationInReach.value) {
  if (!playing.value || run.entryRemaining > 0 || buffResumeLeft.value > 0) return
  if (!station) {
    showStationHint('移到地圖上的維修站、磁鐵站或 EMP 圖示旁再按 E。')
    return
  }
  const blocked = stationBlock(run, station)
  if (blocked === 'far') showStationHint(`靠近${stationTypes[station.kind].name}後再操作。`)
  else if (blocked === 'used') showStationHint(`${stationTypes[station.kind].name}本關已使用。`)
  else if (blocked === 'full') showStationHint('機體已滿，維修站可以留到稍後使用。')
  else if (blocked === 'owned') showStationHint('這一局已取得磁鐵。')
  else if (activateStation(run, station)) {
    audio.play(station.kind)
    clearStationHint()
    focusCanvas()
  }
}

function updateFullscreen() {
  if (missionLayout.value && document.fullscreenElement === missionLayout.value) screenMode.value = 'native'
  else if (screenMode.value === 'native') screenMode.value = 'normal'
}

async function toggleFullscreen() {
  const element = missionLayout.value
  if (!element) return

  if (screenMode.value === 'native') {
    await document.exitFullscreen()
  } else if (screenMode.value === 'expanded') {
    screenMode.value = 'normal'
  } else {
    try {
      if (typeof element.requestFullscreen !== 'function') screenMode.value = 'expanded'
      else {
        await element.requestFullscreen()
        updateFullscreen()
      }
    } catch {
      screenMode.value = 'expanded'
    }
  }

  if (playing.value) focusCanvas()
  else fullscreenButton.value?.focus({ preventScroll: true })
}

function onWindowKeyDown(event: KeyboardEvent) {
  if (event.key === 'Escape' && screenMode.value === 'expanded') {
    event.preventDefault()
    void toggleFullscreen()
    return
  }
  const editable = event.target instanceof HTMLElement && (
    event.target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(event.target.tagName)
  )
  if (editable || event.metaKey || event.ctrlKey || event.altKey) return
  const key = event.key.toLowerCase()
  if ((playing.value || drafting.value) && movementKeys.has(key)) {
    event.preventDefault()
    pressed.add(key)
    return
  }
  if (drafting.value) {
    const digit = /^(?:Digit|Numpad)([1-9])$/.exec(event.code)?.[1] ?? (/^[1-9]$/.test(key) ? key : '')
    if (!digit) return
    event.preventDefault()
    if (event.repeat) return
    const index = Number(digit) - 1
    const power = powerIds[index]
    const card = offeredCards.value[index]
    if (run.phase === 'power' && power) installPower(power)
    else if (run.phase === 'upgrade' && card) selectUpgrade(card.id)
    return
  }
  if (!playing.value || event.repeat) return
  if (key === 'escape' && screenMode.value === 'normal') {
    event.preventDefault()
    pause()
  } else if (event.code === 'KeyE' || key === 'e') {
    event.preventDefault()
    useStation()
  }
}

function releaseKey(event: KeyboardEvent) {
  pressed.delete(event.key.toLowerCase())
}

function startPointer(event: PointerEvent) {
  if (!playing.value || pointer || event.button !== 0) return
  pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false }
  canvas.value?.setPointerCapture(event.pointerId)
  focusCanvas()
}

function movePointer(event: PointerEvent) {
  if (pointer?.id !== event.pointerId) return
  const x = event.clientX - pointer.x
  const y = event.clientY - pointer.y
  const radius = Math.hypot(x, y)
  if (radius >= 6) pointer.moved = true
  touchDirection = radius < 5 ? { x: 0, y: 0 } : { x: x / Math.max(24, radius), y: y / Math.max(24, radius) }
}

function endPointer(event: PointerEvent) {
  if (pointer?.id !== event.pointerId) return
  const tapped = !pointer.moved && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) < 6
  clearControls()
  const bounds = canvas.value?.getBoundingClientRect()
  if (!tapped || event.type !== 'pointerup' || !bounds?.width || !bounds.height) return

  const view = cameraOrigin(run.player)
  const station = stationAt(run, {
    x: view.x + (event.clientX - bounds.left) * arena.width / bounds.width,
    y: view.y + (event.clientY - bounds.top) * arena.height / bounds.height,
  })
  if (station) useStation(station)
}

function onWindowBlur() {
  clearControls()
  pause(false)
}
const onVisibilityChange = () => { if (document.hidden) onWindowBlur() }

onMounted(() => {
  try {
    const previous = Number(localStorage.getItem(recordKey))
    if (Number.isSafeInteger(previous) && previous > 0) best.value = previous
    research.value = readResearch(localStorage.getItem(researchKey))
    muted.value = localStorage.getItem(soundKey) === 'true'
    audio.setMuted(muted.value)
  } catch {
    // The challenge is still playable when storage is disabled.
  }
  motionPreference = window.matchMedia('(prefers-reduced-motion: reduce)')
  context = canvas.value?.getContext('2d') ?? null
  prepare()
  resizeCanvas()
  if (canvas.value && 'ResizeObserver' in window) {
    canvasResize = new ResizeObserver(resizeCanvas)
    canvasResize.observe(canvas.value)
  }
  window.addEventListener('resize', resizeCanvas)
  if (canvas.value && 'IntersectionObserver' in window) {
    observer = new IntersectionObserver(([entry]) => { if (!entry?.isIntersecting) pause(false) })
    observer.observe(canvas.value)
  }
  window.addEventListener('blur', onWindowBlur)
  window.addEventListener('keydown', onWindowKeyDown)
  window.addEventListener('keyup', releaseKey)
  document.addEventListener('fullscreenchange', updateFullscreen)
  document.addEventListener('visibilitychange', onVisibilityChange)
})

onUnmounted(() => {
  stopLoop()
  audio.dispose()
  observer?.disconnect()
  canvasResize?.disconnect()
  window.removeEventListener('resize', resizeCanvas)
  window.removeEventListener('blur', onWindowBlur)
  window.removeEventListener('keydown', onWindowKeyDown)
  window.removeEventListener('keyup', releaseKey)
  document.removeEventListener('fullscreenchange', updateFullscreen)
  clearStationHint()
  document.removeEventListener('visibilitychange', onVisibilityChange)
})
</script>

<template>
  <div ref="missionLayout" class="mission-layout" :class="{ 'is-fullscreen': fullscreen, 'is-expanded': screenMode === 'expanded' }">
    <section class="missions" aria-labelledby="missions-title">
      <div class="mission-heading">
        <h2 id="missions-title">挑戰路線</h2>
        <span class="best-score">本機最高 <strong>{{ best }}</strong> 關 <a href="#research-tree">技能樹 · {{ research.points }} 點</a></span>
      </div>
      <details class="route-list">
        <summary>第 {{ run.sector }}／{{ stageCount }} 關 · {{ stage.name }} <span>查看地圖</span></summary>
        <ol class="mission-list">
        <li
          v-for="(item, id) in stages"
          :key="id"
          class="mission-marker"
          :style="{ '--unit-color': item.tint }"
          :aria-current="id === run.stage ? 'step' : undefined"
        >
          <span class="mission-index">{{ String(item.order).padStart(2, '0') }}</span>
          <span><strong>{{ item.name }}</strong><small>{{ item.duration }} 秒</small></span>
        </li>
        </ol>
      </details>
    </section>

    <section class="operators" aria-labelledby="operators-title">
      <h2 id="operators-title">選擇機體</h2>
      <div class="operator-list">
        <button
          v-for="(unit, id) in operators"
          :key="id"
          type="button"
          class="operator-button game-action"
          :style="{ '--unit-color': unit.tint }"
          :aria-pressed="id === run.operator"
          :disabled="!canConfigure"
          @click="prepare(id)"
        >
          <GameSprite :sprite="id" />
          <span><small>{{ unit.model }} · {{ unit.role }}</small><strong>{{ unit.name }}</strong></span>
        </button>
      </div>
      <p class="operator-note">{{ operator.description }}</p>
    </section>

    <section class="arena" :class="{ 'is-fullscreen': fullscreen }" :style="{ '--stage-color': stage.tint, '--unit-color': operator.tint }" :aria-label="fullscreen ? '全螢幕遊玩' : '遊戲場地'">
      <div class="game-hud">
        <div v-if="fullscreen" class="play-title">
          <span>第 {{ run.sector }}／{{ stageCount }} 關</span>
          <strong>{{ stage.name }}</strong>
        </div>
        <dl>
          <div :class="{ 'final-seconds': countdown && !countdown.entering }">
            <dt>{{ secondsLeft === 0 && boss ? '通關目標' : '剩餘' }}</dt>
            <dd v-if="secondsLeft === 0 && boss" class="boss-objective">擊破首領</dd>
            <dd v-else>{{ secondsLeft }}<small> 秒</small></dd>
          </div>
          <div :class="{ 'hit-stat': run.hit && !run.hit.blocked }"><dt>機體</dt><dd>{{ integrity }}<small>%</small></dd><progress :value="integrity" max="100" :aria-label="`機體完整度 ${integrity}%`"></progress></div>
          <div><dt>能量</dt><dd>{{ run.xp }}<small> / {{ run.goal }}</small></dd><progress :value="run.xp" :max="run.goal" :aria-label="`升級能量 ${run.xp} / ${run.goal}`"></progress></div>
          <div><dt>擊退</dt><dd>{{ run.kills }}</dd></div>
        </dl>
        <div class="hud-actions">
          <button class="game-action pause-action sound-action" type="button" aria-label="遊戲音效" :aria-pressed="!muted" :title="muted ? '開啟音效' : '關閉音效'" @click="toggleSound">
            <span class="sound-symbol" aria-hidden="true">♫</span><span class="sound-label">{{ muted ? '靜音' : '音效' }}</span>
          </button>
          <button class="game-action pause-action" type="button" :disabled="!playing" @click="pause()">暫停</button>
          <button ref="fullscreenButton" class="game-action pause-action" type="button" :aria-pressed="fullscreen" @click="toggleFullscreen">
            {{ fullscreen ? '退出全螢幕' : '全螢幕' }}
          </button>
        </div>
      </div>
      <section class="combat-info" :aria-label="fullscreen ? '戰況資訊' : undefined">
        <div v-if="fullscreen" class="combat-unit">
          <GameSprite :sprite="run.operator" />
          <div><span>{{ operator.model }} · {{ operator.role }}</span><strong>{{ operator.name }}</strong></div>
        </div>
        <div class="powers-hud">
          <strong v-if="!fullscreen">第 {{ run.sector }}／{{ stageCount }} 關 · {{ stage.name }}</strong>
          <span>已通過 {{ run.cleared }}</span>
          <span v-if="mainBuild && mainBuild.collected < mainBuild.total" class="power-chip" :title="mainBuild.perk" :style="{ '--power-color': mainBuild.tint }">{{ mainBuild.name }} {{ mainBuild.collected }}/{{ mainBuild.total }}</span>
          <span v-for="id in completeSets" :key="id" class="power-chip completed-build" :title="id === run.build ? mainBuild?.perk : undefined" :style="{ '--power-color': builds[id].tint }">
            {{ builds[id].name }}完整體
          </span>
          <span v-for="id in run.specialties" :key="id" class="specialty-chip" :title="specialties[id].effect" :style="{ '--unit-color': builds[id].tint }">
            <BuffIcon :id="id" :tint="builds[id].tint" />{{ specialties[id].name }}
          </span>
          <span v-for="id in synergyIds" :key="id" class="synergy-chip" :title="synergies[id].effect">
            {{ synergies[id].name }}<span v-if="id === 'counterShot' && run.counterReady"> · 已蓄力</span>
            <span class="sr-only">已生效，{{ synergies[id].effect }}</span>
          </span>
          <span v-if="squadEnabled" class="power-chip summon-chip">
            <span class="friendly-mark" aria-hidden="true">+</span>友軍 {{ allyCount }}／{{ summonLimit }}
          </span>
          <span v-for="vehicle in activeVehicles" :key="vehicle.name" class="power-chip" :style="{ '--power-color': vehicle.tint }">{{ vehicle.name }} ×{{ vehicle.count }}</span>
          <span v-if="commander" class="power-chip commander-chip" :style="{ '--power-color': commanderTypes[commander.variant].tint }">
            {{ commanderTypes[commander.variant].name }}
            <span v-if="commander.hp > 0">{{ Math.ceil(commander.hp) }}／{{ commander.maxHp }} HP</span>
            <span v-else>復活倒數 {{ Math.ceil(run.summons.respawnIn) }} 秒</span>
          </span>
          <strong>核心 {{ run.cores }}</strong>
          <strong v-if="empSeconds" class="emp-status">EMP 壓制中 · {{ empSeconds }} 秒</strong>
          <strong v-if="magnetSeconds" class="magnet-status"><BuffIcon class="hud-power-icon" id="magnet" tint="#ffd486" />磁鐵 {{ magnetSeconds }} 秒</strong>
          <span v-if="tier" class="tier-label">武裝 {{ tier }} 階</span>
          <span v-if="eliteStatus" class="elite-status" role="status">{{ eliteStatus }}</span>
          <span v-if="!installedPowers.length && !eliteStatus" class="powers-empty">擊敗裂核精英取得能力</span>
          <span v-for="id in installedPowers" :key="id" class="power-chip" :style="{ '--power-color': powers[id].tint }" :title="powerDescription(id)">
            <BuffIcon class="hud-power-icon" :id="id" :tint="powers[id].tint" />
            {{ powers[id].name }} {{ run.coreRanks[id] }} 級<span v-if="id === 'shield'"> · {{ Math.ceil(run.shield) }}</span>
          </span>
        </div>
        <div v-if="boss" class="boss-hud" :class="{ 'boss-overtime': secondsLeft === 0 }">
          <span>核心指揮機 <small>{{ Math.ceil(boss.hp) }}／{{ boss.maxHp }}</small></span>
          <progress :value="boss.hp" :max="boss.maxHp" aria-label="核心指揮機剩餘護甲"></progress>
          <div class="boss-patterns" aria-label="首領招式"><span v-for="kind in bossAttacks" :key="kind" :style="{ color: bossAttackTypes[kind].tint }">{{ bossAttackTypes[kind].name }}</span></div>
          <strong v-if="secondsLeft === 0" class="overtime-label">倒數已結束，擊破首領才可通關</strong>
        </div>
      </section>
      <div class="play-viewport">
        <div class="game-field" :class="{ 'taking-hit': run.hit && !run.hit.blocked, 'blocking-hit': run.hit?.blocked }">
          <div v-if="lane" class="lane-alert" :class="{ discharging: lane.active }"
            :style="{ '--lane-center': lane.screenX / arena.width * 100 + '%' }">
            <BuffIcon id="bolt" :tint="lane.active ? '#ff8773' : '#ffda78'" />
            <span>{{ lane.active ? '放電中' : '即將放電' }}{{ lane.inside ? '，快離開' : '' }}</span>
            <b>{{ (Math.ceil(lane.remaining * 10) / 10).toFixed(1) }}s</b>
            <i :style="{ transform: 'scaleX(' + (lane.active ? 1 - lane.progress : lane.progress) + ')' }"></i>
          </div>
          <div v-if="countdown" class="sector-countdown" :class="{ 'is-entry': countdown.entering }" role="status">
            <span>{{ countdown.title }}</span>
            <strong>{{ countdown.seconds }}</strong>
            <small v-if="countdown.entering">{{ stage.description }}</small>
          </div>
          <div v-if="mode === 'running' && (run.hit || allyHitName)" class="damage-alerts" aria-hidden="true">
            <span v-if="run.hit" class="hit-notice" :class="{ blocked: run.hit.blocked }">{{ run.hit.blocked ? '護盾吸收' : '機體受擊' }}</span>
            <span v-if="allyHitName" class="hit-notice ally-hit-notice">友軍受擊 · {{ allyHitName }}</span>
          </div>
          <canvas
            ref="canvas"
            :width="arena.width"
            :height="arena.height"
            :tabindex="playing ? 0 : -1"
            :class="{ 'is-playing': playing }"
            aria-label="零號防線遊戲場地"
            aria-describedby="survival-controls"
            @blur="onCanvasBlur"
            @pointerdown="startPointer"
            @pointermove="movePointer"
            @pointerup="endPointer"
            @pointercancel="endPointer"
            @lostpointercapture="endPointer"
          >你的瀏覽器需要支援 Canvas 才能進入遊戲。</canvas>
          <div v-if="playing && buffResumeLeft" class="buff-resume" aria-hidden="true"
            :style="{ '--resume-strength': buffResumeLeft / buffResumeDuration }"><span>{{ upgradeNotice }}</span></div>
          <div v-if="stationPrompt" class="station-action" :style="{ '--station-x': stationPrompt.left, '--station-y': stationPrompt.top, '--unit-color': stationPrompt.spec.tint }">
            <span v-if="stationPrompt.label" class="station-state">
              {{ stationPrompt.spec.name }} · {{ stationPrompt.label }}
            </span>
            <button
              v-else
              type="button"
              class="game-action"
              aria-keyshortcuts="E"
              @click="useStation(stationPrompt.station)"
            >
              <BuffIcon :id="stationPrompt.spec.symbol" :tint="stationPrompt.spec.tint" />
              {{ stationPrompt.spec.name }}<kbd>E</kbd>
            </button>
          </div>
          <span v-if="stationHint || run.lastStation" class="station-feedback" role="status"
            :style="{ color: !stationHint && run.lastStation ? stationTypes[run.lastStation.kind].tint : undefined }"
          >{{ stationHint || (run.lastStation && stationTypes[run.lastStation.kind].outcome) }}</span>
          <Teleport :to="missionLayout ?? 'body'" :disabled="!drafting">
            <div v-if="!playing" ref="overlay" :class="['game-overlay', { drafting }]" :style="{ '--stage-color': stage.tint }" tabindex="-1" aria-labelledby="game-state-title">
              <div class="game-card" :class="{ 'mission-card': mode === 'ready' }">
                <template v-if="run.phase === 'power'">
                  <h3 id="game-state-title">能力核心入手</h3>
                  <p>選擇一種流派核心。可按數字鍵或點選，重複取得會升級。</p>
                  <div class="upgrade-options power-options">
                    <button
                      v-for="(id, index) in powerIds"
                      :key="id"
                      class="game-action"
                      type="button"
                      :style="{ '--unit-color': powers[id].tint }"
                      :aria-keyshortcuts="String(index + 1)"
                      @click="installPower(id)"
                    >
                      <kbd aria-hidden="true">{{ index + 1 }}</kbd>
                      <BuffIcon :id="id" :tint="powers[id].tint" />
                      <small>{{ builds[id].name }}流派</small>
                      <strong>{{ powers[id].name }} · {{ run.coreRanks[id] + 1 }} 級</strong><span>{{ powerDescription(id) }}</span>
                    </button>
                  </div>
                </template>
                <template v-else-if="run.phase === 'upgrade'">
                  <h3 id="game-state-title">{{ mainBuild ? '選一項 Buff' : '選擇主修流派' }}</h3>
                  <p v-if="!mainBuild">按數字鍵或點選卡片決定主修。主修的 Buff 更常出現，集齊同流派 {{ specialtyThreshold }} 種就能解鎖招式。</p>
                  <p v-else>按數字鍵或點選卡片。相同詞條可疊層。</p>
                  <div class="upgrade-options" :class="{ 'first-draft': !mainBuild }">
                    <button v-for="(card, index) in offeredCards" :key="card.id" class="game-action" :style="{ '--unit-color': card.tint }" :aria-keyshortcuts="String(index + 1)" type="button" @click="selectUpgrade(card.id)">
                      <kbd aria-hidden="true">{{ index + 1 }}</kbd>
                      <BuffIcon :id="card.id" :tint="card.tint" />
                      <small>{{ card.group }}</small>
                      <span v-if="card.intro" class="path-intro">{{ card.intro }}</span>
                      <strong>{{ card.name }}</strong><span>{{ card.effect }}</span>
                      <div v-if="card.path && card.progress < specialtyThreshold" class="path-progress"
                        :title="specialties[card.path].effect">
                        <i v-for="n in specialtyThreshold" :key="n" :class="{ filled: n <= card.progress, next: !card.rank && n === card.progress + 1 }"></i>
                        {{ specialties[card.path].name }}
                      </div>
                      <span v-if="card.unlockSpecialty" class="unlock-specialty">解鎖 · {{ card.unlockSpecialty.effect }}</span>
                      <span v-if="card.rank" class="card-stack">疊至 {{ card.rank + 1 }} 層</span>
                      <span v-for="boost in card.unlocks" :key="boost.name" class="card-synergy">啟用{{ boost.name }}。{{ boost.effect }}</span>
                    </button>
                  </div>
                </template>
                <template v-else>
                  <GameSprite v-if="mode === 'ready'" class="mission-preview" :sprite="run.operator" />
                  <h3 id="game-state-title">{{ stateTitle }}</h3>
                  <p v-if="run.phase === 'won' || run.phase === 'lost'">{{ summary }}</p>
                  <p v-if="run.phase === 'won'" class="research-reward">+1 研發點</p>
                  <p v-if="mode === 'ready'">一條命連闖 {{ stageCount }} 關。每關倒數結束並擊破首領後，自動進入下一關。</p>
                  <div class="card-actions">
                    <template v-if="mode === 'paused'">
                      <button ref="action" class="game-action primary" type="button" @click="resume">繼續</button>
                    </template>
                    <template v-else>
                      <button ref="action" class="game-action primary" type="button" @click="start">{{ mode === 'ready' ? '開始挑戰' : '從第一關再戰' }}</button>
                    </template>
                  </div>
                </template>
              </div>
            </div>
          </Teleport>
        </div>
      </div>
      <div class="play-footer">
        <p id="survival-controls" class="game-controls">
          <template v-if="fullscreen">WASD／方向鍵或拖曳探索。碰到補給箱即可拾取，掩體可擋飛彈。靠近設施按 E。</template>
          <template v-else>WASD、方向鍵或拖曳探索。沿途可拾取補給箱，利用掩體擋住敵方飛彈。靠近起點設施後按 E 或點擊圖示。Esc 可暫停。</template>
        </p>
        <ul class="station-legend" aria-label="地圖設施">
          <li v-for="station in stationTypes" :key="station.name" :style="{ color: station.tint }">
            <BuffIcon :id="station.symbol" :tint="station.tint" />{{ station.name }} <span>{{ station.detail }}</span>
          </li>
          <li style="color: #ffe080"><BuffIcon id="charge" tint="#ffe080" />隨機補給箱 <span>回復或能量</span></li>
        </ul>
        <div v-if="collectedBuffs.length" class="buff-inventory">
          <span id="buff-inventory-title">已取得 Buff</span>
          <ul aria-labelledby="buff-inventory-title">
            <li v-for="buff in collectedBuffs" :key="buff.id" :style="{ '--buff-tint': buff.tint }"
              :title="`${buff.name} · ${buff.rank} 層｜${buff.effect}`"
            >
              <BuffIcon :id="buff.id" :tint="buff.tint" />
              <span class="sr-only">{{ buff.name }}，{{ buff.rank }} 層。{{ buff.effect }}</span>
              <small v-if="buff.rank > 1" aria-hidden="true">{{ buff.rank }}</small>
            </li>
          </ul>
        </div>
        <div class="buff-inventory">
          <span id="core-inventory-title">已取得能力核心</span>
          <ul v-if="installedPowers.length" aria-labelledby="core-inventory-title">
            <li v-for="id in installedPowers" :key="id" :style="{ '--buff-tint': powers[id].tint }"
              :title="`${powers[id].name} · ${run.coreRanks[id]} 級｜${powerDescription(id)}`"
            >
              <BuffIcon :id="id" :tint="powers[id].tint" />
              <span class="sr-only">{{ powers[id].name }}，{{ run.coreRanks[id] }} 級。{{ powerDescription(id) }}</span>
              <small aria-hidden="true">{{ run.coreRanks[id] }}</small>
            </li>
          </ul>
          <span v-else>尚未取得</span>
        </div>
      </div>
    </section>

    <aside class="threats" aria-labelledby="threats-title">
      <SurvivalBgm :active="bgmActive" :paused="mode === 'paused'" />
      <h2 id="threats-title">敵情圖鑑</h2>
      <ul>
        <li v-for="(enemy, id) in hostiles" :key="id" :style="{ '--unit-color': enemy.tint }">
          <GameSprite :sprite="id" />
          <div><strong>{{ enemy.name }}</strong><p>{{ enemy.description }}</p></div>
        </li>
      </ul>
    </aside>

    <ResearchTree class="research" :research="research" :available="canConfigure" @buy="buyNode" />

    <section class="build-guide" aria-labelledby="build-guide-title">
      <h2 id="build-guide-title">Buff 圖鑑</h2>
      <p>第一張 Buff 決定主修，之後混搭其他流派仍保留原本的主修效果。同流派集齊 {{ specialtyThreshold }} 種 Buff 解鎖招式，10 種點亮完整體光環。重複詞條最多疊 {{ buildRankLimit }} 層，首領契約與共享火控限一次。</p>
      <details>
        <summary>跨流派戰鬥機制 <span>{{ Object.keys(synergies).length }} 種</span></summary>
        <dl>
          <div v-for="boost in synergies" :key="boost.name">
            <dt>{{ boost.name }} <span>{{ builds[boost.paths[0]].name }} ＋ {{ builds[boost.paths[1]].name }}</span></dt>
            <dd>{{ boost.effect }}</dd>
          </div>
        </dl>
      </details>
      <details v-for="(item, id) in builds" :key="id" :style="{ '--unit-color': item.tint }">
        <summary>{{ item.name }}流派 <span>{{ Object.keys(buildBuffs[id]).length }} 種強化</span></summary>
        <p v-if="mainPerks[id]" class="specialty-guide"><strong>主修</strong>{{ mainPerks[id]?.effect }}</p>
        <p v-if="mainPerks[id]?.core" class="specialty-guide"><strong>主修搭配{{ powers[id].name }}</strong>{{ mainPerks[id]?.core }}</p>
        <p class="specialty-guide"><strong>{{ specialties[id].name }}</strong> {{ specialties[id].effect }}</p>
        <p v-if="id === 'summon'" class="summon-guide">擊敗敵人後，隨機召喚戰車、轟炸機或裝甲車。戰車撞擊敵人，轟炸機每 2 秒轟炸小範圍，裝甲車繞著機體撞敵並每 2 秒射出一發等同機體普攻傷害的子彈。載具和助戰首領只在碰到敵人時受傷。最多 {{ summonLimit }} 隻，含助戰首領。</p>
        <dl>
          <div v-for="(buff, key) in buildBuffs[id]" :key="key">
            <dt><BuffIcon :id="`${id}:${key}`" :tint="item.tint" /> {{ buff.name }}</dt>
            <dd>{{ buff.effect }}</dd>
          </div>
        </dl>
      </details>
    </section>
  </div>
</template>

<style scoped>
.mission-layout {
  display: grid;
  grid-template-columns: minmax(0, 1fr) 286px;
  grid-template-areas: "missions operators" "arena threats" "research research" "guide guide";
  align-items: start;
  gap: 14px 24px;
}
.mission-layout h2 { margin: 0 0 10px; color: var(--ink); font-size: 1rem; }
.missions { grid-area: missions; }
.operators { grid-area: operators; min-width: 0; }
.mission-heading { display: flex; justify-content: space-between; align-items: baseline; gap: 8px; }
.best-score { color: var(--muted); font-size: .82rem; }
.best-score a { margin-left: .6em; color: var(--accent); }
.best-score strong { color: var(--accent); font-family: var(--mono); }
.route-list summary { min-height: 44px; padding: 10px 12px; border: 1px solid var(--line); border-radius: 4px; background: #102235; color: var(--ink); cursor: pointer; }
.route-list summary::marker { color: var(--accent); }
.route-list summary span { margin-left: .5em; color: var(--muted); font-size: .78rem; }
.route-list[open] summary { margin-bottom: 7px; }
.mission-list, .operator-list { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 7px; }
.game-action { min-height: 44px; padding: 7px 12px; border: 1px solid var(--line); border-radius: 4px; color: var(--ink); background: #102235; cursor: pointer; font: inherit; }
.game-action:hover:not(:disabled), .game-action[aria-pressed="true"] { border-color: var(--unit-color, var(--accent)); }
.game-action:disabled { opacity: .56; cursor: default; }
.game-action[aria-pressed="true"] { box-shadow: inset 0 -2px var(--unit-color, var(--accent)); }
.game-action strong, .game-action small { display: block; }
.game-action small { margin-top: 2px; color: var(--muted); font-size: .72rem; }
.mission-list { padding: 0; margin: 0; list-style: none; }
.mission-marker { min-height: 66px; display: flex; align-items: center; gap: 10px; padding: 7px 12px; border: 1px solid var(--line); border-radius: 4px; background: #102235; }
.mission-marker[aria-current="step"] { border-color: var(--unit-color); box-shadow: inset 0 -2px var(--unit-color); }
.mission-marker strong, .mission-marker small { display: block; }
.mission-marker small { margin-top: 3px; color: var(--muted); font-size: .72rem; }
.mission-index { color: var(--unit-color); font: 700 clamp(.85rem, 2.4vw, 1.65rem) / 1 var(--mono); }
.operator-button { min-height: 66px; display: grid; justify-items: center; align-content: center; padding: 4px; }
.operator-button img { max-width: 46px; }
.operator-button small { font-size: .66rem; }
.operator-button strong { font-size: .86rem; }
.operator-note { margin: 6px 0 0; color: var(--muted); font-size: .76rem; }
.arena { grid-area: arena; min-width: 0; border: 1px solid var(--line); background: #091421; }
.game-hud { position: sticky; z-index: 1; top: 0; display: flex; align-items: center; gap: 8px; padding: 9px 13px; border-bottom: 1px solid var(--line); background: #0e1f30; }
.game-hud dl { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; flex: 1; margin: 0; }
.game-hud dt { color: var(--muted); font-size: .75rem; }
.game-hud dd { margin: 0; color: var(--ink); font: 650 clamp(.88rem, 1.65vw, 1.23rem) / 1.2 var(--mono); }
.hit-stat dd { color: #ff99a9; }
.game-hud .final-seconds dd { color: #ffd486; }
.game-hud dd.boss-objective { color: #ffd486; font-size: clamp(.76rem, 1.3vw, 1rem); }
.powers-hud { display: flex; flex-wrap: wrap; gap: 3px 9px; align-items: center; min-height: 29px; padding: 4px 12px; border-bottom: 1px solid var(--line); background: #102033; color: var(--muted); font-size: .72rem; }
.powers-hud strong, .elite-status { color: #ffe080; }
.powers-hud .emp-status { color: #8bdfff; }
.powers-hud .magnet-status { color: #ffd486; }
.tier-label { color: var(--ink); }
.power-chip { color: var(--power-color); }
.summon-chip { color: #a0ffe2; }
.friendly-mark { display: inline-grid; place-items: center; width: 12px; height: 12px; margin-inline-end: 4px; background: #a0ffe2; color: #10283d; font: 900 .78rem / 1 var(--mono); }
.commander-chip span { color: var(--ink); margin-inline-start: .25em; }
.specialty-chip { display: inline-flex; gap: 4px; align-items: center; color: var(--unit-color); font-weight: 700; }
.specialty-chip .buff-icon { --buff-icon-size: 16px; }
.synergy-chip { width: fit-content; padding: 1px 5px; border: 1px solid #469488; border-radius: 4px; color: #b2f6dc; background: #12342e; }
.hud-power-icon { --buff-icon-size: 15px; margin-right: 2px; }
.completed-build { font-weight: 750; }
.game-hud small { color: var(--muted); font-size: .7em; }
progress { display: block; width: min(100%, 68px); height: 4px; border: 0; color: var(--unit-color); accent-color: var(--unit-color); }
.boss-hud { display: flex; flex-wrap: wrap; align-items: center; gap: 6px 12px; padding: 5px 12px; background: #2b1b39; color: #ecc4ff; font-size: .8rem; }
.boss-hud small { color: var(--muted); font-family: var(--mono); }
.boss-hud progress { flex: 1; min-width: 55px; width: auto; --unit-color: #d7a2ff; }
.boss-patterns { display: flex; flex-wrap: wrap; gap: 3px 9px; font-size: .75rem; }
.boss-overtime { box-shadow: inset 3px 0 #ffd486; }
.overtime-label { flex-basis: 100%; color: #ffd486; font-size: .78rem; }
.hud-actions { display: flex; flex: none; gap: 4px; }
.sound-action { display: inline-flex; align-items: center; justify-content: center; gap: 4px; }
.sound-symbol { color: var(--accent); font-size: 1rem; }
.sound-action[aria-pressed="false"] .sound-symbol { color: var(--muted); text-decoration: line-through; }
.pause-action { flex: 0 0 auto; white-space: nowrap; font-size: .83rem; }
.mission-layout.is-fullscreen {
  grid-template-columns: minmax(0, 1fr);
  grid-template-rows: minmax(0, 1fr);
  grid-template-areas: "arena";
  align-items: stretch;
  gap: 0;
  width: 100%;
  height: 100dvh;
  background: #080f19;
  overflow: hidden;
}
.mission-layout.is-expanded { position: fixed; inset: 0; z-index: 50; }
.mission-layout.is-fullscreen > :not(.arena, .drafting) { display: none; }
.threats .bgm-player { margin-bottom: 15px; }
.arena.is-fullscreen {
  display: grid;
  grid-template-columns: minmax(0, 1fr) clamp(192px, 18vw, 270px);
  grid-template-rows: auto minmax(230px, 1fr) auto;
  grid-template-areas: "hud hud" "field intel" "footer footer";
  gap: 12px 16px;
  width: 100%;
  height: 100%;
  padding: max(12px, env(safe-area-inset-top)) max(16px, env(safe-area-inset-right)) max(12px, env(safe-area-inset-bottom)) max(16px, env(safe-area-inset-left));
  border: 0;
  background: #080f19;
  overflow: auto;
  overscroll-behavior: contain;
}
.arena.is-fullscreen .game-hud { grid-area: hud; position: relative; gap: clamp(12px, 3vw, 44px); padding: 10px 15px; border: 1px solid var(--line); border-top-color: var(--stage-color); }
.arena.is-fullscreen .game-hud dl { flex: 0 1 550px; margin-inline: auto; }
.arena.is-fullscreen .game-hud dd { font-size: clamp(1rem, 2vw, 1.65rem); }
.play-title { display: grid; gap: 2px; flex: none; }
.play-title span { color: var(--stage-color); font-size: .75rem; }
.play-title strong { font-size: clamp(.96rem, 1.7vw, 1.45rem); line-height: 1.15; }
.arena.is-fullscreen .combat-info { grid-area: intel; min-width: 0; overflow: auto; border: 1px solid var(--line); background: #0b1725; }
.combat-unit { display: flex; align-items: center; gap: 8px; padding: 12px; border-bottom: 1px solid var(--line); }
.combat-unit img { width: 48px; }
.combat-unit span, .combat-unit strong { display: block; }
.combat-unit span { color: var(--muted); font-size: .75rem; }
.combat-unit strong { color: var(--unit-color); font-size: 1.05rem; }
.arena.is-fullscreen .powers-hud { display: grid; gap: 7px; padding: 12px; background: transparent; font-size: .82rem; }
.arena.is-fullscreen .boss-hud { align-items: start; flex-direction: column; gap: 6px; }
.arena.is-fullscreen .boss-hud progress { width: 100%; flex: none; }
.arena.is-fullscreen .play-viewport { grid-area: field; display: grid; place-items: center; container-type: size; background: #060d16; }
.arena.is-fullscreen .game-field { width: min(100cqw, calc(100cqh * 800 / 460)); outline: 1px solid var(--line); }
.arena.is-fullscreen .game-field > canvas { min-height: 0; }
.arena.is-fullscreen .game-overlay:has(.mission-card) { align-items: center; padding-top: 10px; }
.arena.is-fullscreen .play-footer { grid-area: footer; display: flex; flex-wrap: wrap; align-items: center; gap: 6px 16px; padding: 7px 12px; border: 1px solid var(--line); background: #0b1725; }
.arena.is-fullscreen .play-footer > * { padding: 0; border: 0; }
.arena.is-fullscreen .buff-inventory { min-width: 0; max-height: 70px; overflow: auto; }
.game-field { position: relative; }
.lane-alert {
  --lane-color: #ffcf60;
  --buff-icon-size: 18px;
  position: absolute;
  z-index: 2;
  left: clamp(69px, var(--lane-center), calc(100% - 69px));
  bottom: 8px;
  translate: -50% 0;
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 4px;
  padding: 4px 7px 6px;
  border: 1px solid var(--lane-color);
  color: var(--lane-color);
  background: #241c0df5;
  font-size: 13px;
  font-weight: 750;
  white-space: nowrap;
  pointer-events: none;
}
.lane-alert.discharging { --lane-color: #ff9280; background: #350e1af5; }
.lane-alert b { font: 750 13px var(--mono); color: white; }
.lane-alert i { position: absolute; inset: auto 0 0; height: 3px; background: var(--lane-color); transform-origin: left; }
.buff-resume { position: absolute; z-index: 2; inset: 0; display: grid; place-items: start center; padding-top: 14px; pointer-events: none; opacity: var(--resume-strength); box-shadow: inset 0 0 0 3px #9ef8f5, inset 0 0 34px #7bdce14d; }
.buff-resume span { padding: 4px 12px; border: 1px solid #9ef8f5; background: #10283d; color: #d7fff9; font-size: .85rem; font-weight: 750; }
@media (prefers-reduced-motion: reduce) { .buff-resume { box-shadow: none; } }
.sector-countdown { --count-tint: #ffd486; position: absolute; z-index: 3; top: 12px; left: 50%; translate: -50% 0; display: grid; justify-items: center; gap: 6px; min-width: 116px; width: max-content; max-width: calc(100% - 24px); padding: 8px 17px; border: 1px solid var(--count-tint); border-top-width: 3px; background: #0a1422ec; text-align: center; pointer-events: none; }
.sector-countdown.is-entry { --count-tint: var(--stage-color); top: 50%; translate: -50% -50%; min-width: min(280px, 100%); padding: 12px 21px; }
.sector-countdown span { color: var(--count-tint); font-weight: 700; }
.sector-countdown strong { color: var(--ink); font: 800 clamp(2.3rem, 6vw, 4rem) / .94 var(--mono); font-variant-numeric: tabular-nums; }
.sector-countdown.is-entry strong { font-size: clamp(3rem, 10vw, 7rem); }
.sector-countdown small { color: var(--muted); }
.game-field.taking-hit::after, .game-field.blocking-hit::after { content: ""; position: absolute; z-index: 1; inset: 0; pointer-events: none; box-shadow: inset 0 0 0 4px #ff647d, inset 0 0 38px 6px #ed294b8c; }
.game-field.blocking-hit::after { box-shadow: inset 0 0 0 2px #9dffa2; }
.damage-alerts { position: absolute; z-index: 2; top: 10px; right: 10px; display: grid; justify-items: end; gap: 4px; pointer-events: none; }
.hit-notice { padding: 4px 9px; border: 1px solid #ff9fae; border-radius: 4px; background: #482135; color: #ffe1e6; font-size: .83rem; font-weight: 700; }
.hit-notice.blocked { border-color: #9dffa2; background: #15372f; color: #c3ffc6; }
.ally-hit-notice { border-color: #ffa879; background: #492d27; color: #ffe0ce; }
@media (max-width: 520px) {
  .sound-action { min-width: 34px; }
  .sound-label { display: none; }
  .game-field:has(.sector-countdown) .damage-alerts { top: auto; bottom: 9px; }
}
.station-action { position: absolute; z-index: 2; left: clamp(79px, var(--station-x), calc(100% - 79px)); top: min(var(--station-y), calc(100% - 46px)); translate: -50% 0; white-space: nowrap; }
.station-action button { display: flex; align-items: center; gap: 5px; border-color: var(--unit-color); font-size: .82rem; }
.station-state { display: block; padding: 5px 7px; border: 1px solid var(--unit-color); border-radius: 4px; background: #102235; color: var(--ink); font-size: .77rem; pointer-events: none; }
.station-action .buff-icon, .station-legend .buff-icon { --buff-icon-size: 16px; }
.station-action kbd { padding: 1px 4px; border: 1px solid var(--line); border-radius: 3px; color: var(--muted); font-family: var(--mono); }
.station-feedback { position: absolute; z-index: 1; top: 8px; left: 9px; max-width: calc(100% - 18px); padding: 5px 8px; border: 1px solid var(--line); border-radius: 4px; background: #122438; font-size: .84rem; pointer-events: none; }
.station-legend { display: flex; flex-wrap: wrap; gap: 3px 13px; margin: 0; padding: 0 13px 9px; list-style: none; font-size: .75rem; }
.station-legend li { display: inline-flex; align-items: center; gap: 4px; }
.station-legend li span:not(.buff-icon) { color: var(--muted); }
.game-field > canvas { display: block; width: 100%; height: auto; aspect-ratio: 800 / 460; }
canvas.is-playing { touch-action: none; cursor: crosshair; }
canvas:focus-visible { outline-offset: -4px; }
.game-overlay { position: absolute; inset: 0; display: grid; align-items: center; justify-items: center; overflow: auto; padding: 10px; background: rgb(6 14 25 / 53%); }
.game-overlay.drafting {
  position: fixed;
  z-index: 60;
  padding: max(12px, env(safe-area-inset-top)) 12px max(12px, env(safe-area-inset-bottom));
  background: rgb(4 11 20 / 78%);
  overscroll-behavior: contain;
}
.drafting .game-card { width: min(100%, 740px); }
.game-overlay:has(.mission-card) { align-items: start; padding-top: clamp(18px, 4vw, 54px); }
.game-card { width: min(100%, 448px); padding: clamp(11px, 2vw, 24px); border: 1px solid var(--line); border-top: 2px solid var(--stage-color); border-radius: 4px; background: #102033; text-align: center; }
.game-card h3 { margin: 0; color: var(--ink); font-size: clamp(1.18rem, 3.8vw, 2.05rem); line-height: 1.25; }
.game-card p { margin: 5px 0 10px; color: var(--muted); font-size: .86rem; line-height: 1.45; }
.mission-card { display: grid; grid-template-columns: clamp(52px, 14vw, 96px) minmax(0, 1fr); column-gap: clamp(9px, 2vw, 20px); text-align: left; }
.mission-preview { grid-column: 1; grid-row: 1 / 4; align-self: center; }
.mission-card h3, .mission-card p, .mission-card .card-actions { grid-column: 2; }
.mission-card .card-actions { justify-content: flex-start; }
.card-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; }
.game-action.primary { border-color: var(--stage-color); color: #081625; background: var(--stage-color); font-weight: 700; }
.route-list summary, .game-action, .mission-marker, .game-card { border-radius: 0; }
.game-card { border-top-width: 4px; box-shadow: 4px 4px #060e19, inset 0 0 0 2px #060e19; }
.game-action.primary { box-shadow: inset 0 -4px #08162552, 3px 3px #060e19; }
.upgrade-options { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin-top: 10px; }

.first-draft button { border-top: 2px solid var(--unit-color); }
.first-draft small { font-weight: 750; font-size: .92rem; }
.first-draft .buff-icon { position: absolute; left: 8px; top: 7px; --buff-icon-size: 18px; }
.upgrade-options .path-intro { color: var(--ink); }
.path-progress { margin-top: 4px; display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 3px; color: var(--unit-color); font-size: .72rem; }
.path-progress i { width: 9px; height: 6px; background: #384c61; }
.path-progress i.filled { background: var(--unit-color); }
.path-progress i.next { border: 1px solid var(--unit-color); }
.path-progress i:last-child { margin-right: 3px; }
.upgrade-options .unlock-specialty { color: #ffe196; }
.specialty-guide { margin: 0 0 12px; color: var(--ink); font-size: .85rem; }
.specialty-guide strong { color: var(--unit-color); margin-right: 8px; }
.upgrade-options .buff-icon { margin-bottom: 2px; }
.upgrade-options small { color: var(--unit-color, var(--muted)); }
.upgrade-options button { position: relative; display: grid; align-content: start; gap: 3px; }
.upgrade-options kbd { position: absolute; top: 5px; right: 5px; min-width: 1.3rem; padding: 1px 3px; border: 1px solid var(--unit-color, var(--line)); border-radius: 3px; background: #0a1725; color: var(--ink); font: 700 .78rem / 1.25 var(--mono); }
.power-options { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.power-options strong { color: var(--unit-color); }
@media (max-width: 600px) { .power-options { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.upgrade-options span { color: var(--muted); font-size: .73rem; }
.upgrade-options .card-stack { color: var(--unit-color, var(--accent)); font-weight: 700; }
.upgrade-options .card-synergy { color: #b2f6dc; }
.game-controls { margin: 0; padding: 9px 13px; border-top: 1px solid var(--line); color: var(--muted); font-size: .81rem; line-height: 1.6; }
.buff-inventory { display: flex; align-items: start; gap: 8px; padding: 7px 12px; border-top: 1px solid var(--line); color: var(--muted); font-size: .75rem; }
.buff-inventory > span { flex: none; padding-block: 6px; }
.buff-inventory ul { display: flex; flex-wrap: wrap; gap: 5px; margin: 0; padding: 0; list-style: none; }
.buff-inventory li { position: relative; display: grid; place-items: center; width: 30px; height: 30px; border: 1px solid var(--line); border-bottom-color: var(--buff-tint); border-radius: 4px; background: #132438; }
.buff-inventory .buff-icon { --buff-icon-size: 19px; }
.buff-inventory small { position: absolute; top: 0; right: 0; min-width: 12px; padding: 1px; border-radius: 0 3px 0 4px; color: #081522; background: var(--buff-tint); text-align: center; font: 750 .63rem / 1 var(--mono); }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.threats { grid-area: threats; border-top: 1px solid var(--line); padding-top: 13px; }
.threats ul { display: grid; gap: 0; margin: 0; padding: 0; list-style: none; }
.threats li { display: grid; grid-template-columns: 52px 1fr; align-items: center; gap: 9px; padding: 8px 0; border-bottom: 1px solid var(--line); }
.threats li strong { color: var(--unit-color); font-size: .9rem; }
.threats li p { margin: 2px 0 0; color: var(--muted); font-size: .76rem; line-height: 1.5; }
.research { grid-area: research; }
.game-card .research-reward { color: var(--accent); font-weight: 700; }
.build-guide { grid-area: guide; padding-top: 10px; }
.build-guide > p { margin: 0 0 8px; color: var(--muted); font-size: .82rem; }
.build-guide details { border-bottom: 1px solid var(--line); }
.build-guide summary { padding: 10px 0; min-height: 44px; color: var(--unit-color); cursor: pointer; }
.build-guide summary span { margin-left: 8px; color: var(--muted); font-size: .78rem; }
.build-guide dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 9px 20px; margin: 0; padding: 0 0 13px; }
.summon-guide { color: var(--muted); font-size: .82rem; margin: 0 0 11px; }
.build-guide dt .buff-icon { --buff-icon-size: 19px; }
.build-guide dt { color: var(--ink); font-size: .85rem; font-weight: 650; }
.build-guide dt span { margin-left: 5px; color: #9bdfd0; font-size: .72rem; }
.build-guide dd { margin: 2px 0 0; color: var(--muted); font-size: .78rem; line-height: 1.55; }
@media (max-width: 920px) {
  .arena.is-fullscreen {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: auto clamp(215px, 56vw, 52dvh) auto auto;
    grid-template-areas: "hud" "field" "intel" "footer";
    align-content: start;
    padding-inline: max(8px, env(safe-area-inset-left)) max(8px, env(safe-area-inset-right));
    gap: 8px;
  }
  .arena.is-fullscreen .game-hud { display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 6px 12px; padding: 6px 9px; }
  .arena.is-fullscreen .game-hud dl { grid-area: 2 / 1 / 3 / -1; width: 100%; padding-block: 4px; }
  .arena.is-fullscreen .combat-info { display: grid; grid-template-columns: auto minmax(0, 1fr); align-items: center; }
  .arena.is-fullscreen .combat-unit { padding: 6px; border: 0; }
  .arena.is-fullscreen .powers-hud { display: flex; gap: 3px 8px; padding: 6px; border: 0; }
  .arena.is-fullscreen .boss-hud { grid-column: 1 / -1; }
}
@media (max-width: 920px) and (max-height: 490px) and (orientation: landscape) {
  .arena.is-fullscreen { grid-template-rows: auto max(165px, calc(100dvh - 150px)) auto auto; }
  .arena.is-fullscreen .game-hud { display: flex; gap: 10px; }
}
@media (max-width: 860px) {
  .mission-layout { grid-template-columns: minmax(0, 1fr); grid-template-areas: "missions" "operators" "arena" "threats" "research" "guide"; gap: 16px; }
  .operator-button { grid-template-columns: auto auto; gap: 5px; justify-content: center; text-align: left; }
  .threats ul { grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 0 12px; }
}
@media (max-width: 700px) {
  .first-draft { grid-template-columns: repeat(2, minmax(0, 1fr)); }
  .first-draft .buff-icon { left: 5px; top: 9px; --buff-icon-size: 15px; }
  .upgrade-options:not(.first-draft):not(.power-options) { grid-template-columns: 1fr; }
}
@media (max-width: 360px) {
  .first-draft .buff-icon { display: none; }
  .first-draft small { padding-right: 16px; }
}
@media (max-width: 520px) {
  .mission-marker { min-height: 56px; padding: 5px; gap: 5px; font-size: .78rem; }
  .operator-button { grid-template-columns: 1fr; gap: 0; text-align: center; }
  .operator-button img { max-width: 43px; }
  .game-field > canvas { min-height: 208px; }
  .game-hud { padding-inline: 7px; }
  .game-hud dl { gap: 5px; }
  .pause-action, .upgrade-options button { padding-inline: 5px; }
  .threats li { grid-template-columns: 39px 1fr; gap: 5px; }
}
</style>
