<script setup lang="ts">
import { computed, nextTick, onMounted, onUnmounted, ref, shallowRef, triggerRef, useTemplateRef } from 'vue'
import BuffIcon from './BuffIcon.vue'
import GameSprite from './GameSprite.vue'
import SurvivalVolume from './SurvivalVolume.vue'
import PixelIcon from './PixelIcon.vue'
import ResearchTree from './ResearchTree.vue'
import SurvivalBgm from './SurvivalBgm.vue'
import { drawArena } from '../game/drawSurvival.ts'
import { cameraOrigin } from '../game/world.ts'
import { buildRankLimit, isBuildBuff, mainPerks, specialties, specialtyThreshold, synergies } from '../game/builds.ts'
import { bossAttackTypes, bossProfiles } from '../game/bossAttacks.ts'
import { createSurvivalAudio } from '../game/survivalAudio.ts'
import { advanceBuffResume, buffResumeDuration } from '../game/buffResume.ts'
import { commanderTypes, summonLimit, vehicleTypes, type VehicleKind } from '../game/summons.ts'
import { useSurvivalProgress } from '../game/useSurvivalProgress.ts'
import { researchBonuses, type ResearchId } from '../game/research.ts'
import { collectedBuffsFor, offeredCardsFor } from '../game/upgradeCards.ts'
import {
  activateStation, activeSynergies, advanceFrame, arena, buildBuffs, buildProgress, builds,
  chooseBuildBuff, choosePower, chooseUpgrade, completedBuilds, createRun, evolution,
  hasBuildBuff, hostiles, magnetRemaining, nearbyStation, operators, powers, pulseLane,
  stageCount, stages, stationAt, stationBlock, stationTypes,
  type OperatorId, type Point, type PowerId, type Station, type UpgradeId,
} from '../game/survival.ts'

const soundKey = 'factory-survival-sound-muted-v1'
const muted = ref(false)
const audio = createSurvivalAudio()

const phoneQuery = window.matchMedia('(pointer: coarse) and (max-width: 620px), (pointer: coarse) and (max-height: 620px)')
const phone = ref(phoneQuery.matches)
const stickOrigin = ref<Point | null>(null)
const stickOffset = ref({ x: 0, y: 0 })

function updatePhone() {
  phone.value = phoneQuery.matches
  clearPointer()
  void nextTick(resizeCanvas)
}

const movementKeys = new Set(['arrowleft', 'arrowright', 'arrowup', 'arrowdown', 'a', 'd', 'w', 's'])
const powerIds = Object.keys(powers) as PowerId[]
const canvas = useTemplateRef('canvas')
const missionLayout = useTemplateRef('missionLayout')
const screenMode = ref<'normal' | 'native' | 'expanded'>('normal')
const fullscreen = computed(() => screenMode.value !== 'normal')
const stationHint = ref('')
let stationHintTimer = 0
const action = useTemplateRef('action')
const overlay = useTemplateRef('overlay')

type GuideTab = 'route' | 'threats' | 'research' | 'buffs' | 'help'
const guideTabs: { id: GuideTab; label: string }[] = [
  { id: 'route', label: '路線' },
  { id: 'threats', label: '敵情' },
  { id: 'research', label: '技能樹' },
  { id: 'buffs', label: 'Buff' },
  { id: 'help', label: '說明' },
]
const guideTab = ref<GuideTab>('route')
const guideOpen = ref(false)
const guide = useTemplateRef('guide')
const settingsOpen = ref(false)
const settingsButton = useTemplateRef('settingsButton')
const fieldMenu = useTemplateRef('fieldMenu')
const tabButtons = useTemplateRef<HTMLButtonElement[]>('tabButtons')

// Keep simulation entities out of Vue's deep proxy graph. Publish once per
// rendered frame, including after a choice when the animation loop is stopped.
const run = shallowRef(createRun())
// Equipment changes only when starting a run or accepting a card.
const equipment = shallowRef(run.value)
const mainBuild = computed(() => equipment.value.build ? {
  ...builds[equipment.value.build],
  perk: mainPerks[equipment.value.build]?.effect,
  collected: buildProgress(equipment.value, equipment.value.build),
  total: Object.keys(buildBuffs[equipment.value.build]).length,
} : null)
const completeSets = computed(() => completedBuilds(equipment.value))
const synergyIds = computed(() => activeSynergies(equipment.value))
const squadEnabled = computed(() => hasBuildBuff(equipment.value, 'summon') || equipment.value.coreRanks.summon > 0)
const commander = computed(() => run.value.summons.boss)
const allyCount = computed(() => run.value.summons.units.length + Number((commander.value?.hp ?? 0) > 0))
const allyHitName = computed(() => {
  const hit = run.value.summons.lastHit
  if (!hit) return ''
  return hit.kind === 'boss' ? '助戰首領' : vehicleTypes[hit.kind].name
})
const vehicleKinds = Object.keys(vehicleTypes) as VehicleKind[]
const activeVehicles = computed(() => {
  const units = run.value.summons.units
  const vehicles = []
  for (const kind of vehicleKinds) {
    let count = 0
    for (const unit of units) if (unit.kind === kind) count++
    if (count) vehicles.push({ ...vehicleTypes[kind], count })
  }
  return vehicles
})

function powerDescription(id: PowerId) {
  const bonus = run.value.build === id ? mainPerks[id]?.core : undefined
  return powers[id].effect + (bonus ?? '')
}

const offeredCards = computed(() => offeredCardsFor(run.value))
const collectedBuffs = computed(() => collectedBuffsFor(equipment.value))

const mode = ref<'ready' | 'running' | 'paused'>('ready')
const bgmActive = computed(() => mode.value !== 'ready' && run.value.phase !== 'lost' && run.value.phase !== 'won')
const buffResumeLeft = ref(0)
const upgradeNotice = ref('強化完成')
const playing = computed(() => mode.value === 'running' && run.value.phase === 'playing')
const drafting = computed(() => run.value.phase === 'upgrade' || run.value.phase === 'power')
const stage = computed(() => stages[run.value.stage])
const transitioning = computed(() => run.value.loadingRemaining > 0 || run.value.entryRemaining > 0)
const stationInReach = computed(() => playing.value && !transitioning.value && !buffResumeLeft.value ? nearbyStation(run.value) : null)
const stationPrompt = computed(() => {
  const station = stationInReach.value
  if (!station) return null
  const block = stationBlock(run.value, station)
  const label = block === 'used' ? '本關已使用' : block === 'full' ? '機體已滿' : block === 'owned' ? '磁鐵已啟用' : ''
  const view = cameraOrigin(run.value.player)
  return {
    station,
    label,
    spec: stationTypes[station.kind],
    left: `${(station.x - view.x) / arena.width * 100}%`,
    top: `${(station.y - view.y + 40) / arena.height * 100}%`,
  }
})
// Ignore floating-point noise when a deadline is exactly N seconds away.
function displaySeconds(remaining: number) {
  return Math.max(0, Math.ceil(remaining - 1e-9))
}

const empSeconds = computed(() => displaySeconds(run.value.empUntil - run.value.elapsed))
const magnetSeconds = computed(() => displaySeconds(magnetRemaining(run.value)))
const operator = computed(() => operators[run.value.operator])
const canConfigure = computed(() => mode.value === 'ready' || run.value.phase === 'lost' || run.value.phase === 'won')
const secondsLeft = computed(() => displaySeconds(stage.value.duration - run.value.elapsed))
const countdown = computed(() => {
  if (!playing.value) return null
  const entrySeconds = displaySeconds(run.value.entryRemaining)
  if (entrySeconds) return { entering: true, title: `第 ${run.value.sector} 關 · ${stage.value.name}`, seconds: entrySeconds }
  if (secondsLeft.value > 0 && secondsLeft.value <= 3) return { entering: false, title: '生存倒數', seconds: secondsLeft.value }
  return null
})
const lane = computed(() => playing.value ? pulseLane(run.value) : null)
const integrity = computed(() => Math.ceil(run.value.player.hp / run.value.player.maxHp * 100))
const boss = computed(() => run.value.enemies.find(enemy => enemy.kind === 'boss'))
const bossAttacks = computed(() => bossProfiles[run.value.stage].attacks)
const installedPowers = computed(() => powerIds.filter(id => equipment.value.coreRanks[id] > 0))
const eliteStatus = computed(() => {
  if (run.value.powerDrops.length) return '◆ 核心可拾取'
  if (run.value.enemies.some(enemy => enemy.kind === 'elite')) return '精英出現'
  return ''
})
const tier = computed(() => evolution(run.value.cores))
const stateTitle = computed(() => {
  if (run.value.phase === 'won') return `${stageCount} 關全數通過`
  if (run.value.phase === 'lost') return '機體已停機'
  if (mode.value === 'paused') return '已暫停'
  return '一命挑戰'
})
const summary = computed(() => `已通過 ${run.value.cleared} 關，累計擊退 ${run.value.kills} 架無人機。`)

const { best, research, pendingWrites, purchase, recordClear } = useSurvivalProgress(() => {
  if (mode.value === 'ready') prepare()
})

function buyNode(id: ResearchId) {
  if (canConfigure.value) void purchase(id)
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
  stickOrigin.value = null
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
  if (context) drawArena(context, run.value, motionPreference?.matches)
}

function resizeCanvas() {
  const surface = canvas.value
  if (!surface || !context) return
  const { width, height } = surface.getBoundingClientRect()
  if (!width || !height) return

  // Keep the game in logical arena coordinates and size the bitmap for the display.
  const pixelRatio = Math.min(window.devicePixelRatio, (phone.value ? arena.width : arena.width * 2) / width)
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
  const dt = lastFrame ? Math.min((now - lastFrame) / 1000, .25) : 0
  lastFrame = now
  const clearedBefore = run.value.cleared
  const beforeCountdown = countdown.value?.seconds
  const { remaining, combatDelta } = advanceBuffResume(buffResumeLeft.value, dt)
  buffResumeLeft.value = remaining
  const advanced = advanceFrame(run.value, combatDelta, pointer ? touchDirection : {
    x: keyDirection('arrowright', 'arrowleft', 'd', 'a'),
    y: keyDirection('arrowdown', 'arrowup', 's', 'w'),
  })
  if (advanced) triggerRef(run)
  if (run.value.cleared > clearedBefore) {
    clearStationHint()
    void recordClear(run.value.cleared)
    if (run.value.phase === 'won') audio.play('won')
  }
  for (const cue of run.value.cues) audio.play(cue)
  run.value.cues.clear()
  if (countdown.value && !countdown.value.entering && countdown.value.seconds !== beforeCountdown) audio.play('countdown')
  if (run.value.phase === 'lost') audio.play('lost')
  if (advanced && (!run.value.loadingRemaining || run.value.cleared > clearedBefore)) paintArena()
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
  void nextTick(() => {
    if (!playing.value) return
    const field = canvas.value?.parentElement
    if (field && !fullscreen.value) {
      const bounds = field.getBoundingClientRect()
      if (bounds.top < 0 || bounds.bottom > window.innerHeight) {
        const target = bounds.height <= window.innerHeight ? field : canvas.value
        target?.scrollIntoView({ block: 'center', behavior: 'instant' })
      }
    }
    focusCanvas()
    if (!frame) frame = requestAnimationFrame(tick)
  })
}

function prepare(unitId: OperatorId = run.value.operator) {
  stopLoop()
  clearStationHint()
  buffResumeLeft.value = 0
  mode.value = 'ready'
  run.value = createRun('service', unitId, undefined, researchBonuses(research.value))
  equipment.value = run.value
  paintArena()
}

function start() {
  if (mode.value !== 'ready') prepare()
  if (phone.value && !fullscreen.value) void toggleFullscreen()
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
  if (isBuildBuff(upgrade)) chooseBuildBuff(run.value, upgrade)
  else chooseUpgrade(run.value, upgrade)
  triggerRef(run)
  triggerRef(equipment)
  if (run.value.phase !== 'playing') return
  audio.play('upgrade')
  buffResumeLeft.value = buffResumeDuration
  resume()
}

function installPower(power: PowerId) {
  upgradeNotice.value = powers[power].name
  const before = run.value.cores
  choosePower(run.value, power)
  triggerRef(run)
  triggerRef(equipment)
  if (before === run.value.cores) return
  audio.play('upgrade')
  if (run.value.phase === 'playing') {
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

// A second finger does not produce a click while the first is steering.
function touchStation(event: PointerEvent, station: Station) {
  if (!phone.value || event.pointerType !== 'touch') return
  event.preventDefault()
  if (!event.isPrimary) useStation(station)
}

function useStation(station: Station | null = stationInReach.value) {
  if (!playing.value || transitioning.value || buffResumeLeft.value > 0) return
  if (!station) {
    showStationHint('移到地圖上的維修站、磁鐵站或 EMP 圖示旁再按 E。')
    return
  }
  const blocked = stationBlock(run.value, station)
  if (blocked === 'far') showStationHint(`靠近${stationTypes[station.kind].name}後再操作。`)
  else if (blocked === 'used') showStationHint(`${stationTypes[station.kind].name}本關已使用。`)
  else if (blocked === 'full') showStationHint('機體已滿，維修站可以留到稍後使用。')
  else if (blocked === 'owned') showStationHint('這一局已取得磁鐵。')
  else if (activateStation(run.value, station)) {
    triggerRef(run)
    audio.play(station.kind)
    clearStationHint()
    focusCanvas()
  }
}

function selectTab(id: GuideTab, focus = false) {
  guideTab.value = id
  if (focus) void nextTick(() => tabButtons.value?.find(button => button.dataset.tab === id)?.focus())
}

function onTabKey(event: KeyboardEvent, index: number) {
  const last = guideTabs.length - 1
  const target = { ArrowRight: index + 1, ArrowLeft: index - 1, Home: 0, End: last }[event.key]
  if (target === undefined) return
  event.preventDefault()
  selectTab(guideTabs[(target + guideTabs.length) % guideTabs.length]!.id, true)
}

// The manual doubles as the in-game menu: opening it pauses the run and floats it over the arena.
function openGuide(tab?: GuideTab) {
  if (drafting.value) return
  pause(false)
  if (tab) guideTab.value = tab
  guideOpen.value = true
  void nextTick(() => guide.value?.focus({ preventScroll: true }))
}

function closeGuide() {
  if (!guideOpen.value) return
  guideOpen.value = false
  void nextTick(() => (action.value ?? settingsButton.value)?.focus({ preventScroll: true }))
}

function menuAction(task: () => unknown) {
  settingsOpen.value = false
  void task()
}

function closeSettingsOutside(event: PointerEvent) {
  if (settingsOpen.value && !fieldMenu.value?.contains(event.target as Node)) settingsOpen.value = false
}

function updateFullscreen() {
  if (missionLayout.value && document.fullscreenElement === missionLayout.value) screenMode.value = 'native'
  else if (screenMode.value === 'native') screenMode.value = 'normal'
}

async function toggleFullscreen() {
  const element = missionLayout.value
  if (!element) return

  if (screenMode.value === 'native') {
    // The fullscreenchange listener resets the mode; a rejected exit leaves the page fullscreen.
    await document.exitFullscreen().catch(() => updateFullscreen())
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
  else settingsButton.value?.focus({ preventScroll: true })
}

function onWindowKeyDown(event: KeyboardEvent) {
  if (settingsOpen.value && event.key === 'Escape') {
    event.preventDefault()
    settingsOpen.value = false
    settingsButton.value?.focus({ preventScroll: true })
    return
  }
  if (guideOpen.value) {
    if (event.key === 'Escape') {
      event.preventDefault()
      closeGuide()
    }
    return
  }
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
    if (run.value.phase === 'power' && power) installPower(power)
    else if (run.value.phase === 'upgrade' && card) selectUpgrade(card.id)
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
  const field = canvas.value?.parentElement
  if (phone.value && event.pointerType === 'touch' && field) {
    const rect = field.getBoundingClientRect()
    stickOrigin.value = { x: event.clientX - rect.left, y: event.clientY - rect.top }
    stickOffset.value = { x: 0, y: 0 }
  }
  canvas.value?.setPointerCapture(event.pointerId)
  focusCanvas()
}

function movePointer(event: PointerEvent) {
  if (pointer?.id !== event.pointerId) return
  const x = event.clientX - pointer.x
  const y = event.clientY - pointer.y
  const radius = Math.hypot(x, y)
  if (radius >= 6) pointer.moved = true
  if (stickOrigin.value) {
    const scale = Math.min(1, 27 / Math.max(1, radius))
    stickOffset.value = { x: x * scale, y: y * scale }
  }
  touchDirection = radius < 5 ? { x: 0, y: 0 } : { x: x / Math.max(24, radius), y: y / Math.max(24, radius) }
}

function endPointer(event: PointerEvent) {
  if (pointer?.id !== event.pointerId) return
  const tapped = !pointer.moved && Math.hypot(event.clientX - pointer.x, event.clientY - pointer.y) < 6
  clearControls()
  const bounds = canvas.value?.getBoundingClientRect()
  if (!tapped || event.type !== 'pointerup' || !bounds?.width || !bounds.height) return

  const view = cameraOrigin(run.value.player)
  const station = stationAt(run.value, {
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
  phoneQuery.addEventListener('change', updatePhone)
  window.addEventListener('resize', resizeCanvas)
  if (canvas.value && 'IntersectionObserver' in window) {
    observer = new IntersectionObserver(() => {
      // An entry queued before the start card disappeared may already be stale.
      const rect = canvas.value?.getBoundingClientRect()
      if (!rect) return
      const visible = Math.min(rect.bottom, window.innerHeight) - Math.max(0, rect.top)
      if (visible < Math.min(rect.height, window.innerHeight) * .6) pause(false)
    }, { threshold: [0, .6] })
    observer.observe(canvas.value)
  }
  window.addEventListener('blur', onWindowBlur)
  window.addEventListener('keydown', onWindowKeyDown)
  window.addEventListener('keyup', releaseKey)
  window.addEventListener('pointerdown', closeSettingsOutside)
  document.addEventListener('fullscreenchange', updateFullscreen)
  document.addEventListener('visibilitychange', onVisibilityChange)
})

onUnmounted(() => {
  stopLoop()
  audio.dispose()
  observer?.disconnect()
  canvasResize?.disconnect()
  phoneQuery.removeEventListener('change', updatePhone)
  window.removeEventListener('resize', resizeCanvas)
  window.removeEventListener('blur', onWindowBlur)
  window.removeEventListener('keydown', onWindowKeyDown)
  window.removeEventListener('keyup', releaseKey)
  window.removeEventListener('pointerdown', closeSettingsOutside)
  document.removeEventListener('fullscreenchange', updateFullscreen)
  clearStationHint()
  document.removeEventListener('visibilitychange', onVisibilityChange)
})
</script>

<template>
  <div ref="missionLayout" class="mission-layout" :class="{ 'is-phone': phone, 'phone-ready': phone && mode === 'ready' && !fullscreen, 'is-fullscreen': fullscreen, 'is-expanded': screenMode === 'expanded' }">
    <section class="arena" :class="{ 'is-fullscreen': fullscreen }" :style="{ '--stage-color': stage.tint, '--unit-color': operator.tint }" :aria-label="fullscreen ? '全螢幕遊玩' : '遊戲場地'" :inert="guideOpen">
      <div class="play-viewport" :class="{ 'touch-area': phone && playing && fullscreen }"
        @pointerdown.self="phone && fullscreen && startPointer($event)">
        <div class="game-field" :class="{ 'taking-hit': run.hit && !run.hit.blocked, 'blocking-hit': run.hit?.blocked }">
          <section class="field-hud" aria-label="戰況">
            <div class="hud-head">
              <span class="hud-stage"><strong>第 {{ run.sector }} 關</strong><span class="sr-only">{{ stage.name }}，共 {{ stageCount }} 關</span></span>
              <span class="hud-timer" :class="{ 'final-seconds': countdown && !countdown.entering }">
                <template v-if="secondsLeft === 0 && boss"><span class="sr-only">通關目標</span><b class="boss-objective">擊破首領</b></template>
                <template v-else><span class="sr-only">剩餘</span>{{ secondsLeft }}<small>秒</small></template>
              </span>
            </div>
            <dl class="hud-stats">
              <div :class="{ 'hit-stat': run.hit && !run.hit.blocked }"><dt>機體</dt><dd>{{ integrity }}<small>%</small></dd><progress :value="integrity" max="100" :aria-label="`機體完整度 ${integrity}%`"></progress></div>
              <div><dt>能量</dt><dd>{{ run.xp }}<small>/{{ run.goal }}</small></dd><progress :value="run.xp" :max="run.goal" :aria-label="`升級能量 ${run.xp} / ${run.goal}`"></progress></div>
              <div v-if="mode === 'paused'"><dt>擊退</dt><dd>{{ run.kills }}</dd></div>
              <div v-if="mode === 'paused'"><dt>核心</dt><dd>{{ run.cores }}</dd></div>
            </dl>
            <div class="powers-hud">
              <span v-if="mainBuild && mainBuild.collected < mainBuild.total" class="power-chip" :title="mainBuild.perk" :style="{ '--power-color': mainBuild.tint }">{{ mainBuild.name }} {{ mainBuild.collected }}/{{ mainBuild.total }}</span>
              <template v-if="mode === 'paused'">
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
              </template>
              <span v-else-if="run.counterReady" class="synergy-chip">反擊就緒</span>
              <span v-if="squadEnabled" class="power-chip summon-chip">
                <span class="friendly-mark" aria-hidden="true">+</span>友軍 {{ allyCount }}／{{ summonLimit }}
              </span>
              <span v-for="vehicle in mode === 'paused' ? activeVehicles : []" :key="vehicle.name" class="power-chip" :style="{ '--power-color': vehicle.tint }">{{ vehicle.name }} ×{{ vehicle.count }}</span>
              <span v-if="commander" class="power-chip commander-chip" :style="{ '--power-color': commanderTypes[commander.variant].tint }">
                {{ commanderTypes[commander.variant].name }}
                <span v-if="commander.hp > 0">{{ Math.ceil(commander.hp) }}／{{ commander.maxHp }} HP</span>
                <span v-else>復活 {{ displaySeconds(run.summons.respawnIn) }} 秒</span>
              </span>
              <strong v-if="empSeconds" class="emp-status">EMP {{ empSeconds }} 秒</strong>
              <strong v-if="magnetSeconds" class="magnet-status"><BuffIcon class="hud-power-icon" id="magnet" tint="#ffd486" />磁鐵 {{ magnetSeconds }} 秒</strong>
              <span v-if="tier" class="tier-label">武裝 {{ tier }} 階</span>
              <span v-if="eliteStatus" class="elite-status" role="status">{{ eliteStatus }}</span>
              <span v-for="id in installedPowers" :key="id" class="power-chip" :style="{ '--power-color': powers[id].tint }" :title="powerDescription(id)">
                <BuffIcon class="hud-power-icon" :id="id" :tint="powers[id].tint" />
                <span class="sr-only">{{ powers[id].name }}</span>{{ run.coreRanks[id] }}<span v-if="id === 'shield'"> · {{ Math.ceil(run.shield) }}</span>
              </span>
            </div>
            <ul v-if="collectedBuffs.length" v-memo="[collectedBuffs]" class="hud-buffs" aria-label="已取得 Buff">
              <li v-for="buff in collectedBuffs" :key="buff.id" :style="{ '--buff-tint': buff.tint }" :title="`${buff.name} · ${buff.rank} 層｜${buff.effect}`">
                <BuffIcon :id="buff.id" :tint="buff.tint" />
                <span class="sr-only">{{ buff.name }}，{{ buff.rank }} 層。{{ buff.effect }}</span>
                <small v-if="buff.rank > 1" aria-hidden="true">{{ buff.rank }}</small>
              </li>
            </ul>
          </section>
          <div v-if="boss" class="boss-hud" :class="{ 'boss-overtime': secondsLeft === 0 }">
            <span>核心指揮機 <small>{{ Math.ceil(boss.hp) }}／{{ boss.maxHp }}</small></span>
            <progress :value="boss.hp" :max="boss.maxHp" aria-label="核心指揮機剩餘護甲"></progress>
            <div class="boss-patterns" aria-label="首領招式"><span v-for="kind in bossAttacks" :key="kind" :style="{ color: bossAttackTypes[kind].tint }">{{ bossAttackTypes[kind].name }}</span></div>
            <strong v-if="secondsLeft === 0" class="overtime-label">倒數已結束，擊破首領才可通關</strong>
          </div>
          <button v-if="phone && playing && !settingsOpen" class="game-action touch-pause" type="button" aria-label="暫停遊戲" @click="pause()">
            <PixelIcon name="pause" />
          </button>
          <div ref="fieldMenu" class="field-menu">
            <button ref="settingsButton" class="game-action hud-button settings-toggle" type="button" aria-label="設定" aria-controls="settings-menu" :aria-expanded="settingsOpen" title="設定" @click="settingsOpen = !settingsOpen">
              <PixelIcon name="gear" />
            </button>
            <div v-show="settingsOpen" id="settings-menu" class="settings-menu" role="group" aria-label="設定">
              <button class="game-action hud-button" type="button" aria-label="音效" :aria-pressed="!muted" @click="toggleSound">
                <PixelIcon :name="muted ? 'mute' : 'sound'" /><span class="hud-label">音效</span>
              </button>
              <SurvivalVolume channel="sound" label="音效音量" :initial="audio.volume" @volume="audio.setVolume" />
              <SurvivalBgm :active="bgmActive" :paused="mode === 'paused'" />
              <button class="game-action hud-button" type="button" :disabled="!playing" @click="menuAction(() => pause())">
                <PixelIcon name="pause" /><span class="hud-label">暫停</span><kbd>Esc</kbd>
              </button>
              <button class="game-action hud-button" type="button" aria-haspopup="dialog" :disabled="drafting" @click="menuAction(() => openGuide())">
                <PixelIcon name="manual" /><span class="hud-label">作戰手冊</span>
              </button>
              <button class="game-action hud-button" type="button" @click="menuAction(toggleFullscreen)">
                <PixelIcon :name="fullscreen ? 'shrink' : 'expand'" /><span class="hud-label">{{ fullscreen ? '退出全螢幕' : '全螢幕' }}</span>
              </button>
            </div>
          </div>
          <div v-if="lane" class="lane-alert" :class="{ discharging: lane.active }"
            :style="{ '--lane-center': lane.screenX / arena.width * 100 + '%' }">
            <BuffIcon id="bolt" :tint="lane.active ? '#ff8773' : '#ffda78'" />
            <span>{{ lane.active ? '放電中' : '即將放電' }}{{ lane.inside ? '，快離開' : '' }}</span>
            <b>{{ (Math.ceil(lane.remaining * 10) / 10).toFixed(1) }}s</b>
            <i :style="{ transform: 'scaleX(' + (lane.active ? 1 - lane.progress : lane.progress) + ')' }"></i>
          </div>
          <div v-if="playing && run.loadingRemaining" class="sector-countdown is-entry" role="status">
            <span>載入中…</span>
          </div>
          <div v-else-if="countdown" class="sector-countdown" :class="{ 'is-entry': countdown.entering }" role="status">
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
          <div v-if="stickOrigin && playing" class="touch-stick" aria-hidden="true"
            :style="{ left: stickOrigin.x + 'px', top: stickOrigin.y + 'px' }">
            <i :style="{ transform: `translate(${stickOffset.x}px, ${stickOffset.y}px)` }"></i>
          </div>
          <p v-if="phone && playing && fullscreen" class="rotate-tip">橫向握持，戰場更寬</p>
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
              @pointerdown="touchStation($event, stationPrompt.station)"
              @click="useStation(stationPrompt.station)"
            >
              <BuffIcon :id="stationPrompt.spec.symbol" :tint="stationPrompt.spec.tint" />
              {{ stationPrompt.spec.name }}<kbd v-if="!phone">E</kbd>
            </button>
          </div>
          <span v-if="stationHint || run.lastStation" class="station-feedback" role="status"
            :style="{ color: !stationHint && run.lastStation ? stationTypes[run.lastStation.kind].tint : undefined }"
          >{{ stationHint || (run.lastStation && stationTypes[run.lastStation.kind].outcome) }}</span>
          <Teleport :to="missionLayout ?? 'body'" :disabled="!drafting">
            <div v-if="!playing" ref="overlay" :class="['game-overlay', { drafting }]" :style="{ '--stage-color': stage.tint }" tabindex="-1" aria-labelledby="game-state-title">
              <div class="game-card" :class="{ 'mission-card': !drafting && canConfigure }">
                <template v-if="run.phase === 'power'">
                  <h3 id="game-state-title">能力核心入手</h3>
                  <p>選擇一種流派核心。<template v-if="!phone">可按數字鍵或點選，</template>重複取得會升級。</p>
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
                  <p v-if="!mainBuild">{{ phone ? '點選卡片' : '按數字鍵或點選卡片' }}決定主修。主修的 Buff 更常出現，集齊同流派 {{ specialtyThreshold }} 種就能解鎖招式。</p>
                  <p v-else><template v-if="!phone">按數字鍵或點選卡片。</template>相同詞條可疊層。</p>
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
                  <h3 id="game-state-title">{{ stateTitle }}</h3>
                  <p v-if="run.phase === 'won' || run.phase === 'lost'">{{ summary }}</p>
                  <p v-if="run.phase === 'won'" class="research-reward">+1 研發點</p>
                  <p v-if="mode === 'ready'">一條命連闖 {{ stageCount }} 關。每關倒數結束並擊破首領後，自動進入下一關。</p>
                  <div v-if="canConfigure" class="operator-pick" role="group" aria-labelledby="operator-pick-title">
                    <span id="operator-pick-title" class="pick-label">選擇機體</span>
                    <div class="operator-list">
                      <button
                        v-for="(unit, id) in operators"
                        :key="id"
                        type="button"
                        class="operator-button game-action"
                        :style="{ '--unit-color': unit.tint }"
                        :aria-pressed="id === run.operator"
                        @click="prepare(id)"
                      >
                        <GameSprite :sprite="id" />
                        <span><small>{{ unit.model }} · {{ unit.role }}</small><strong>{{ unit.name }}</strong></span>
                      </button>
                    </div>
                    <p class="operator-note">{{ operator.description }}</p>
                  </div>
                  <p v-if="phone && canConfigure" class="touch-tip">建議橫向遊玩 · 按住螢幕即可顯示搖桿</p>
                  <div class="card-actions">
                    <template v-if="mode === 'paused'">
                      <button ref="action" class="game-action primary" type="button" @click="resume">繼續</button>
                      <button class="game-action" type="button" @click="openGuide()">開啟手冊</button>
                    </template>
                    <template v-else>
                      <button ref="action" class="game-action primary" type="button" :disabled="pendingWrites > 0" @click="start">{{ mode === 'ready' ? '開始挑戰' : '從第一關再戰' }}</button>
                      <button class="game-action" type="button" @click="openGuide('research')">技能樹 · {{ research.points }} 點</button>
                    </template>
                  </div>
                  <p v-if="canConfigure" class="record-line">本機最高 <strong>{{ best }}</strong> 關</p>
                </template>
              </div>
            </div>
          </Teleport>
        </div>
      </div>
      <div class="play-footer">
        <p id="survival-controls" class="game-controls">
          <template v-if="phone">按住任一空白處，拖曳搖桿移動，放開即停。靠近設施後點右下按鈕。<span class="install-tip">可從瀏覽器選單或分享選單加入主畫面。</span></template>
          <template v-else-if="fullscreen">WASD／方向鍵或拖曳探索。偶爾會出現補給箱，碰到即可拾取，掩體可擋飛彈。靠近設施按 E。</template>
          <template v-else>WASD、方向鍵或拖曳探索。沿途偶爾會出現補給箱，碰到即可拾取，利用掩體擋住敵方飛彈。靠近起點設施後按 E 或點擊圖示。Esc 可暫停。</template>
        </p>
      </div>
    </section>

    <div v-if="guideOpen" class="guide-backdrop" aria-hidden="true" @click="closeGuide"></div>
    <section
      ref="guide"
      class="guide"
      :class="{ 'is-open': guideOpen }"
      :role="guideOpen ? 'dialog' : undefined"
      :aria-modal="guideOpen ? 'true' : undefined"
      aria-labelledby="guide-title"
      tabindex="-1"
    >
      <div class="guide-bar">
        <h2 id="guide-title">作戰手冊</h2>
        <div class="guide-tabs" role="tablist" aria-labelledby="guide-title">
          <button
            v-for="(tab, index) in guideTabs"
            :id="`guide-tab-${tab.id}`"
            ref="tabButtons"
            :key="tab.id"
            :data-tab="tab.id"
            class="guide-tab"
            type="button"
            role="tab"
            :aria-selected="guideTab === tab.id"
            :aria-controls="`guide-panel-${tab.id}`"
            :tabindex="guideTab === tab.id ? 0 : -1"
            @click="selectTab(tab.id)"
            @keydown="onTabKey($event, index)"
          >{{ tab.label }}<small v-if="tab.id === 'research'">{{ research.points }} 點</small></button>
        </div>
        <button v-if="guideOpen" class="game-action hud-button guide-close" type="button" @click="closeGuide">
          <PixelIcon name="close" />{{ mode === 'paused' ? '回到遊戲' : '關閉' }}
        </button>
      </div>

      <div class="guide-scroll">
        <div v-show="guideTab === 'route'" id="guide-panel-route" class="guide-panel" role="tabpanel" aria-labelledby="guide-tab-route">
          <p class="panel-lead">一條命連闖 {{ stageCount }} 關，目前在第 {{ run.sector }} 關。本機最高紀錄 <strong>{{ best }}</strong> 關。</p>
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
        </div>

        <div v-show="guideTab === 'threats'" id="guide-panel-threats" class="guide-panel" role="tabpanel" aria-labelledby="guide-tab-threats">
          <ul class="threat-list">
            <li v-for="(enemy, id) in hostiles" :key="id" :style="{ '--unit-color': enemy.tint }">
              <GameSprite :sprite="id" />
              <div><strong>{{ enemy.name }}</strong><p>{{ enemy.description }}</p></div>
            </li>
          </ul>
        </div>

        <div v-show="guideTab === 'research'" id="guide-panel-research" class="guide-panel" role="tabpanel" aria-labelledby="guide-tab-research">
          <ResearchTree :research="research" :available="canConfigure && !pendingWrites" @buy="buyNode" />
        </div>

        <div v-show="guideTab === 'buffs'" id="guide-panel-buffs" class="guide-panel build-guide" role="tabpanel" aria-labelledby="guide-tab-buffs">
          <p class="panel-lead">第一張 Buff 決定主修，之後混搭其他流派仍保留原本的主修效果。同流派集齊 {{ specialtyThreshold }} 種 Buff 解鎖招式，10 種點亮完整體光環。重複詞條最多疊 {{ buildRankLimit }} 層，首領契約與共享火控限一次。</p>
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
        </div>

        <div v-show="guideTab === 'help'" id="guide-panel-help" class="guide-panel help-panel" role="tabpanel" aria-labelledby="guide-tab-help">
          <section aria-labelledby="keys-title">
            <h3 id="keys-title">操作</h3>
            <dl v-if="phone" class="key-list">
              <div><dt>移動</dt><dd>按住戰場或周圍空白處顯示搖桿，拖曳移動，放開即停。機體會自動射擊。</dd></div>
              <div><dt>設施</dt><dd>靠近設施後，點右下按鈕啟用。</dd></div>
              <div><dt>升級</dt><dd>點選卡片取得 Buff 或能力核心。</dd></div>
              <div><dt>暫停</dt><dd>點右上暫停鍵，或從齒輪開啟作戰手冊。</dd></div>
            </dl>
            <dl v-else class="key-list">
              <div><dt><kbd>WASD</kbd><kbd>方向鍵</kbd></dt><dd>移動；觸控螢幕可拖曳</dd></div>
              <div><dt><kbd>E</kbd></dt><dd>使用身旁的設施，也可以直接點設施圖示</dd></div>
              <div><dt><kbd>1</kbd>–<kbd>9</kbd></dt><dd>選擇 Buff 或能力核心</dd></div>
              <div><dt><kbd>Esc</kbd></dt><dd>暫停，或關閉手冊</dd></div>
            </dl>
          </section>
          <section aria-labelledby="legend-title">
            <h3 id="legend-title">地圖設施</h3>
            <ul class="station-legend">
              <li v-for="station in stationTypes" :key="station.name" :style="{ '--unit-color': station.tint }">
                <BuffIcon :id="station.symbol" :tint="station.tint" /><strong>{{ station.name }}</strong> <span>{{ station.detail }}</span>
              </li>
              <li :style="{ '--unit-color': '#ffe080' }"><BuffIcon id="charge" tint="#ffe080" /><strong>隨機補給箱</strong> <span>補血、全圖磁鐵 15 秒或 EMP 3 秒</span></li>
            </ul>
          </section>
          <section aria-labelledby="credit-title">
            <h3 id="credit-title">背景音樂</h3>
            <p class="credit">音樂來源 · <a href="https://www.youtube.com/watch?v=TfZrWOOJfyU" target="_blank" rel="noopener">ニーアの伝説 ～8ビットの勇者たち～ — MONACA - Topic（YouTube）</a></p>
          </section>
        </div>
      </div>
    </section>
  </div>
</template>

<style scoped>
.mission-layout { display: grid; gap: 18px; }
.mission-layout h2, .mission-layout h3 { color: var(--ink); letter-spacing: .06em; }
.game-action strong, .game-action small { display: block; }
.game-action small { margin-top: 2px; color: var(--muted); font-size: .72rem; }

/* Arena frame and control bar */
.arena { min-width: 0; border: 2px solid var(--line); background: var(--sunk); box-shadow: var(--px-shadow); }
.hit-stat dd { color: #ff99a9; }
.tier-label { color: var(--ink); }
.power-chip { color: var(--power-color); }
.summon-chip { color: #a0ffe2; }
.friendly-mark { display: inline-grid; place-items: center; width: 12px; height: 12px; margin-inline-end: 4px; background: #a0ffe2; color: #10283d; font: 900 .78rem / 1 var(--mono); }
.commander-chip span { color: var(--ink); margin-inline-start: .25em; }
.specialty-chip { display: inline-flex; gap: 4px; align-items: center; color: var(--unit-color); font-weight: 700; }
.specialty-chip .buff-icon { --buff-icon-size: 16px; }
.synergy-chip { width: fit-content; padding: 1px 5px; border: 1px solid #469488; color: #b2f6dc; background: #12342e; }
.hud-power-icon { --buff-icon-size: 15px; margin-right: 2px; }
.completed-build { font-weight: 750; }

/* Segmented pixel meters */
progress { appearance: none; display: block; width: min(100%, 68px); height: 6px; border: 1px solid var(--shade); background: #0a1522; color: var(--unit-color); }
progress::-webkit-progress-bar { background: #0a1522; }
progress::-webkit-progress-value { background: repeating-linear-gradient(90deg, var(--unit-color) 0 4px, transparent 4px 5px); }
progress::-moz-progress-bar { background: repeating-linear-gradient(90deg, var(--unit-color) 0 4px, transparent 4px 5px); }
.play-viewport { display: grid; justify-items: center; background: #060d16; }
.mission-layout:not(.is-fullscreen) .game-field { width: min(100%, max(320px, calc((100svh - 170px) * 800 / 460))); }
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
.mission-layout.is-fullscreen > :not(.arena, .drafting, .guide.is-open, .guide-backdrop) { display: none; }
.arena.is-fullscreen {
  display: grid;
  grid-template: minmax(0, 1fr) / minmax(0, 1fr);
  width: 100%;
  height: 100%;
  padding: env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left);
  border: 0;
  background: #03070d;
  box-shadow: none;
  overflow: hidden;
}
.arena.is-fullscreen .play-viewport { align-items: center; container-type: size; background: #03070d; }
.arena.is-fullscreen .game-field { width: min(100cqw, calc(100cqh * 800 / 460)); }
.arena.is-fullscreen .play-footer { display: none; }
.arena.is-fullscreen .game-overlay:has(.mission-card) { align-items: center; padding-top: 10px; }
.game-field { position: relative; container-type: inline-size; }

/* Status block embedded in the top-left of the field */
.field-hud { --hud-size: clamp(11px, 1.3cqw, 16px); position: absolute; z-index: 3; top: 8px; left: 8px; width: max-content; max-width: min(44cqw, 420px); padding: .6em .8em .7em; border: 2px solid var(--line); border-top: 3px solid var(--stage-color); background: rgb(6 13 23 / 84%); box-shadow: 3px 3px 0 rgb(3 7 13 / 70%); font-size: var(--hud-size); pointer-events: none; }
.hud-head { display: flex; align-items: center; justify-content: space-between; gap: 1em; }
.hud-stage strong { display: block; color: var(--ink); font-size: 1.3em; line-height: 1.15; letter-spacing: .04em; }
.hud-timer { color: var(--ink); font: 750 2em / 1 var(--mono); font-variant-numeric: tabular-nums; white-space: nowrap; }
.hud-timer small { margin-left: .15em; color: var(--muted); font-size: .42em; }
.hud-timer.final-seconds, .boss-objective { color: #ffd486; }
.boss-objective { font: 800 .6em / 1.2 system-ui, sans-serif; }
.hud-stats { display: grid; grid-template-columns: repeat(2, 1fr); gap: .2em 1em; margin: .55em 0 0; padding-top: .5em; border-top: 2px solid rgb(46 75 101 / 70%); }
.hud-stats dt { color: var(--muted); font-size: .78em; }
.hud-stats dd { margin: 0; color: var(--ink); font: 650 1.08em / 1.2 var(--mono); font-variant-numeric: tabular-nums; }
.hud-stats small { color: var(--muted); font-size: .72em; }
.hit-stat dd { color: #ff99a9; }
.hud-stats progress { width: 5.2em; margin-top: .2em; }
.powers-hud { display: flex; flex-wrap: wrap; gap: .25em .75em; align-items: center; margin-top: .5em; color: var(--muted); font-size: .82em; }
.powers-hud:empty { display: none; }
.powers-hud strong, .elite-status { color: #ffe080; }
.powers-hud .emp-status { color: #8bdfff; }
.powers-hud .magnet-status { color: #ffd486; }

/* Boss bar, top centre */
.boss-hud { position: absolute; z-index: 3; top: 8px; left: 50%; translate: -50% 0; display: grid; gap: .3em; width: min(36cqw, 380px); padding: .5em .8em .6em; border: 2px solid #7b4fa0; background: rgb(32 17 46 / 88%); color: #ecc4ff; font-size: clamp(11px, 1.2cqw, 15px); pointer-events: none; }
.boss-hud small { color: var(--muted); font-family: var(--mono); }
.boss-hud progress { width: 100%; height: 8px; --unit-color: #d7a2ff; }
.boss-patterns { display: flex; flex-wrap: wrap; gap: .2em .8em; font-size: .85em; }
.boss-overtime { border-color: #ffd486; }
.overtime-label { color: #ffd486; font-size: .9em; }
.game-field:has(.boss-hud) .sector-countdown:not(.is-entry) { top: calc(8px + 6.5em); }

/* Settings: one button in the field, everything else behind it */
.field-menu { position: absolute; z-index: 5; top: 8px; right: 8px; display: grid; justify-items: end; gap: 6px; }
.settings-toggle { min-width: 44px; background: rgb(6 13 23 / 84%); }
.settings-toggle[aria-expanded="true"] { border-color: var(--accent); color: var(--accent); }
.settings-menu { display: grid; gap: 4px; width: min(226px, 82vw); max-height: calc(100dvh - 76px); overflow-y: auto; padding: 6px; border: 2px solid var(--line); background: var(--panel); box-shadow: var(--px-shadow); }
/* In fullscreen the 800×460 field is vertically centered in the play viewport. */
.arena.is-fullscreen .settings-menu { max-height: calc(50cqh + 28.75cqw - 72px); }
@media (max-height: 450px) {
  .mission-layout:not(.is-fullscreen) .settings-menu { max-height: calc(100dvh - 110px); }
}
.settings-menu kbd { margin: 0 0 0 auto; }
.damage-alerts { position: absolute; z-index: 2; top: 60px; right: 10px; display: grid; justify-items: end; gap: 4px; pointer-events: none; }
.station-feedback { position: absolute; z-index: 2; bottom: 8px; left: 9px; max-width: min(46%, 420px); padding: 5px 8px; border: 2px solid var(--line); background: var(--raised); font-size: .84rem; pointer-events: none; }
.game-overlay { z-index: 4; }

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
.hit-notice { padding: 4px 9px; border: 2px solid #ff9fae; background: #482135; color: #ffe1e6; font-size: .83rem; font-weight: 700; }
.hit-notice.blocked { border-color: #9dffa2; background: #15372f; color: #c3ffc6; }
.ally-hit-notice { border-color: #ffa879; background: #492d27; color: #ffe0ce; }
.station-action { position: absolute; z-index: 2; left: clamp(79px, var(--station-x), calc(100% - 79px)); top: min(var(--station-y), calc(100% - 46px)); translate: -50% 0; white-space: nowrap; }
.station-action button { display: flex; align-items: center; gap: 5px; border-color: var(--unit-color); font-size: .82rem; background: #0e1f30; }
.station-state { display: block; padding: 5px 7px; border: 2px solid var(--unit-color); background: var(--raised); color: var(--ink); font-size: .77rem; pointer-events: none; }
.station-action .buff-icon, .station-legend .buff-icon { --buff-icon-size: 16px; }
.station-action kbd { padding: 1px 4px; border: 1px solid var(--line); color: var(--muted); font-family: var(--mono); }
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
.game-card { width: min(100%, 448px); padding: clamp(11px, 2vw, 24px); border: 2px solid var(--line); border-top: 4px solid var(--stage-color); background: var(--raised); text-align: center; box-shadow: var(--px-shadow); }
.game-card h3 { margin: 0; color: var(--ink); font-size: clamp(1.18rem, 3.8vw, 2.05rem); line-height: 1.25; letter-spacing: .06em; }
.game-card p { margin: 5px 0 10px; color: var(--muted); font-size: .86rem; line-height: 1.45; }
.mission-card { width: min(100%, 540px); text-align: center; }
.operator-pick { margin: 4px 0 12px; }
.pick-label { display: block; margin-bottom: 6px; color: var(--ink); font-size: .82rem; font-weight: 700; }
.operator-list { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; }
.operator-button { min-height: 66px; display: grid; justify-items: center; align-content: center; padding: 4px 4px 7px; text-align: center; }
.operator-button img { max-width: 46px; }
.operator-button small { font-size: .66rem; }
.operator-button strong { color: var(--unit-color); font-size: .86rem; }
.operator-note { min-height: 2.9em; }
.game-card .operator-note { margin: 6px 0 0; font-size: .78rem; }
.card-actions { display: flex; flex-wrap: wrap; justify-content: center; gap: 6px; }
.mission-card .card-actions { justify-content: center; }
.mission-card .card-actions .primary { min-width: 9em; }
.game-card .record-line { margin: 10px 0 0; font-size: .78rem; }
.record-line strong { color: var(--accent); font-family: var(--mono); }
.upgrade-options { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 6px; margin-top: 10px; }

.first-draft button { border-top: 4px solid var(--unit-color); }
.first-draft small { font-weight: 750; font-size: .92rem; }
.first-draft .buff-icon { position: absolute; left: 8px; top: 7px; --buff-icon-size: 18px; }
.upgrade-options .path-intro { color: var(--ink); }
.path-progress { margin-top: 4px; display: flex; align-items: center; justify-content: center; flex-wrap: wrap; gap: 3px; color: var(--unit-color); font-size: .72rem; }
.path-progress i { width: 9px; height: 6px; background: #384c61; }
.path-progress i.filled { background: var(--unit-color); }
.path-progress i.next { border: 1px solid var(--unit-color); }
.path-progress i:last-child { margin-right: 3px; }
.upgrade-options .unlock-specialty { color: #ffe196; }
.upgrade-options .buff-icon { margin-bottom: 2px; }
.upgrade-options small { color: var(--unit-color, var(--muted)); }
.upgrade-options button { position: relative; display: grid; align-content: start; gap: 3px; }
.upgrade-options kbd { position: absolute; top: 5px; right: 5px; min-width: 1.3rem; padding: 1px 3px; border: 1px solid var(--unit-color, var(--line)); background: #0a1725; color: var(--ink); font: 700 .78rem / 1.25 var(--mono); }
.power-options { grid-template-columns: repeat(3, minmax(0, 1fr)); }
.power-options strong { color: var(--unit-color); }
@media (max-width: 600px) { .power-options { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
.upgrade-options span { color: var(--muted); font-size: .73rem; }
.upgrade-options .card-stack { color: var(--unit-color, var(--accent)); font-weight: 700; }
.upgrade-options .card-synergy { color: #b2f6dc; }
.game-controls { margin: 0; padding: 9px 14px; border-top: 2px solid var(--line); color: var(--muted); font-size: .81rem; line-height: 1.6; }
.hud-buffs { display: flex; flex-wrap: wrap; gap: .3em; margin: .6em 0 0; padding: .55em 0 0; border-top: 2px solid rgb(46 75 101 / 70%); list-style: none; }
.hud-buffs li { position: relative; display: grid; place-items: center; width: 2.1em; height: 2.1em; border: 2px solid var(--line); border-bottom-color: var(--buff-tint); background: var(--raised); pointer-events: auto; }
.hud-buffs .buff-icon { --buff-icon-size: 1.35em; }
.hud-buffs small { position: absolute; top: -2px; right: -2px; min-width: 1.05em; padding: 1px; color: #081522; background: var(--buff-tint); text-align: center; font: 750 .62em / 1 var(--mono); }
.sr-only { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
.game-card .research-reward { color: var(--accent); font-weight: 700; }

/* 作戰手冊: inline below the arena, floats as the in-game menu */
.guide { min-width: 0; border: 2px solid var(--line); background: var(--panel); box-shadow: var(--px-shadow); }
.guide:focus-visible { outline-offset: -4px; }
.guide-bar { display: flex; flex-wrap: wrap; align-items: end; gap: 6px 16px; padding: 10px 14px 0; border-bottom: 2px solid var(--line); background: var(--sunk); }
.guide-bar h2 { margin: 0 0 10px; font-size: 1rem; }
.guide-tabs { display: flex; gap: 4px; margin-bottom: -2px; overflow-x: auto; scrollbar-width: none; }
.guide-tab { flex: none; display: inline-flex; align-items: baseline; gap: 6px; min-height: 42px; padding: 8px 14px; border: 2px solid var(--line); border-bottom: 0; color: var(--muted); background: var(--raised); font: inherit; font-size: .88rem; font-weight: 700; cursor: pointer; }
.guide-tab small { color: var(--accent); font: 700 .72rem var(--mono); }
.guide-tab:hover { color: var(--ink); }
.guide-tab[aria-selected="true"] { color: var(--ink); background: var(--panel); border-top-color: var(--accent); box-shadow: inset 0 2px 0 var(--accent); padding-bottom: 10px; }
.guide-tab:focus-visible { outline-offset: -5px; }
.guide-close { margin: 0 0 8px auto; min-height: 38px; }
.guide-panel { padding: clamp(14px, 2.4vw, 22px); }
.panel-lead { max-width: 62em; margin: 0 0 14px; color: var(--muted); font-size: .84rem; line-height: 1.65; }
.panel-lead strong { color: var(--accent); font-family: var(--mono); }
.guide-backdrop { position: fixed; z-index: 59; inset: 0; background: rgb(4 11 20 / 80%); }
.guide.is-open {
  position: fixed;
  z-index: 60;
  top: 50%;
  left: 50%;
  translate: -50% -50%;
  display: flex;
  flex-direction: column;
  width: min(980px, calc(100% - 24px));
  max-height: calc(100dvh - 24px - env(safe-area-inset-top) - env(safe-area-inset-bottom));
  border-top: 4px solid var(--stage-color, var(--accent));
}
.guide.is-open .guide-scroll { min-height: 0; overflow: auto; overscroll-behavior: contain; }
@media (prefers-reduced-motion: no-preference) {
  .guide.is-open { animation: guide-in 160ms steps(4, end); }
  @keyframes guide-in { from { opacity: 0; translate: -50% calc(-50% + 12px); } }
}

.mission-list { display: grid; grid-template-columns: repeat(5, minmax(0, 1fr)); gap: 6px; margin: 0; padding: 0; list-style: none; }
.mission-marker { min-height: 62px; display: flex; align-items: center; gap: 10px; padding: 7px 12px; border: 2px solid var(--line); background: var(--raised); }
.mission-marker[aria-current="step"] { border-color: var(--unit-color); box-shadow: inset 0 -3px 0 var(--unit-color); }
.mission-marker strong, .mission-marker small { display: block; }
.mission-marker strong { font-size: .86rem; }
.mission-marker small { margin-top: 3px; color: var(--muted); font-size: .72rem; }
.mission-index { color: var(--unit-color); font: 700 clamp(.85rem, 2vw, 1.4rem) / 1 var(--mono); }

.threat-list { display: grid; grid-template-columns: repeat(auto-fill, minmax(250px, 1fr)); gap: 6px; margin: 0; padding: 0; list-style: none; }
.threat-list li { display: grid; grid-template-columns: 52px 1fr; align-items: center; gap: 10px; padding: 8px 10px; border: 2px solid var(--line); background: var(--raised); }
.threat-list strong { color: var(--unit-color); font-size: .9rem; }
.threat-list p { margin: 2px 0 0; color: var(--muted); font-size: .76rem; line-height: 1.5; }

.build-guide details { border: 2px solid var(--line); background: var(--raised); }
.build-guide details + details { margin-top: 6px; }
.build-guide summary { display: flex; align-items: center; gap: 8px; min-height: 44px; padding: 8px 12px; color: var(--unit-color, var(--ink)); font-weight: 700; cursor: pointer; list-style: none; }
.build-guide summary::-webkit-details-marker { display: none; }
.build-guide summary::before { content: ""; width: 8px; height: 8px; background: var(--unit-color, var(--accent)); clip-path: polygon(0 0, 100% 50%, 0 100%); }
.build-guide details[open] summary::before { clip-path: polygon(0 0, 100% 0, 50% 100%); }
.build-guide details[open] summary { border-bottom: 2px solid var(--line); }
.build-guide summary span { color: var(--muted); font-size: .78rem; font-weight: 400; }
.build-guide details > p, .build-guide details > dl { margin-inline: 12px; }
.build-guide details > :nth-child(2) { margin-top: 12px; }
.build-guide dl { display: grid; grid-template-columns: repeat(auto-fit, minmax(190px, 1fr)); gap: 9px 20px; margin-block: 0; padding: 0 0 13px; }
.specialty-guide { margin: 0 0 12px; color: var(--ink); font-size: .85rem; }
.specialty-guide strong { color: var(--unit-color); margin-right: 8px; }
.summon-guide { color: var(--muted); font-size: .82rem; margin: 0 0 11px; }
.build-guide dt .buff-icon { --buff-icon-size: 19px; }
.build-guide dt { color: var(--ink); font-size: .85rem; font-weight: 650; }
.build-guide dt span { margin-left: 5px; color: #9bdfd0; font-size: .72rem; }
.build-guide dd { margin: 2px 0 0; color: var(--muted); font-size: .78rem; line-height: 1.55; }

.help-panel { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 18px 28px; align-items: start; }
.help-panel h3 { margin: 0 0 10px; font-size: .95rem; }
.key-list { display: grid; gap: 8px; margin: 0; }
.key-list div { display: grid; grid-template-columns: 8em 1fr; gap: 10px; align-items: baseline; }
.key-list dt { color: var(--muted); }
.key-list dd { margin: 0; color: var(--ink); font-size: .84rem; line-height: 1.5; }
kbd { display: inline-block; margin-right: 3px; padding: 1px 5px; border: 1px solid var(--line); border-bottom-width: 3px; background: var(--raised); color: var(--ink); font: 700 .76rem / 1.3 var(--mono); }
.station-legend { display: grid; gap: 8px; margin: 0; padding: 0; list-style: none; font-size: .82rem; }
.station-legend li { display: grid; grid-template-columns: 18px auto 1fr; align-items: baseline; gap: 6px; }
.station-legend strong { color: var(--unit-color); }
.station-legend span:not(.buff-icon) { color: var(--muted); }
.station-legend .buff-icon, .station-action .buff-icon { --buff-icon-size: 16px; align-self: center; }
.credit { margin: 0; color: var(--muted); font-size: .8rem; line-height: 1.6; }
.credit a { color: var(--accent); text-underline-offset: 3px; }
@media (max-width: 860px) {
  .mission-list { grid-template-columns: repeat(2, minmax(0, 1fr)); }
}
@media (max-width: 620px) {
  /* A phone-sized field is too small to cover: status and boss bar stack above it. */
  .mission-layout:not(.is-fullscreen) .field-hud { position: static; width: auto; max-width: none; padding-right: 60px; border-width: 0 0 2px; box-shadow: none; font-size: 12px; }
  .mission-layout:not(.is-fullscreen) .boss-hud { position: static; translate: none; width: auto; border-width: 0 0 2px; }
  /* The start card is taller than a phone-sized arena, so it sits under the canvas instead of on it. */
  .mission-layout:not(.is-fullscreen) .game-overlay:has(.mission-card) { position: static; padding: 0; background: none; }
  .mission-layout:not(.is-fullscreen) .mission-card { width: 100%; border-inline: 0; border-bottom: 0; box-shadow: none; }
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
  .operator-button img { max-width: 43px; }
  .guide-bar { padding-inline: 8px; }
  .guide-tab { padding-inline: 10px; }
  .upgrade-options button { padding-inline: 5px; }
  .threat-list li { grid-template-columns: 39px 1fr; gap: 6px; }
  .key-list div { grid-template-columns: 1fr; gap: 2px; }
}

.phone-ready .game-field > :is(canvas, .field-hud) { display: none; }
.phone-ready .game-field .game-overlay:has(.mission-card) { position: static; padding: 0; }
.phone-ready .mission-card { width: 100%; padding: 14px 8px; border: 0; }
.phone-ready .mission-card h3 { padding-inline: 48px; font-size: 1.25rem; }
.phone-ready .mission-card h3 + p { display: none; }
.phone-ready .operator-note { min-height: 0; }
.phone-ready .operator-pick { margin-top: 12px; }
.phone-ready .operator-list { max-width: 540px; margin-inline: auto; }
.phone-ready .game-field .mission-card .card-actions .primary { min-width: 0; }
.phone-ready .record-line { margin-top: 6px; }
/* Touch controls stay inside the safe area of the fullscreen arena. */
.is-phone { -webkit-user-select: none; user-select: none; }
.is-phone .game-card .touch-tip { color: var(--accent); font-size: .8rem; }
.install-tip { display: block; }
@media (display-mode: standalone) { .install-tip { display: none; } }
.touch-pause { position: absolute; z-index: 3; top: 8px; right: 58px; display: grid; place-items: center; width: 44px; padding: 0; background: #081727da; }
.touch-area { touch-action: none; }
.touch-area .rotate-tip { pointer-events: none; }
.touch-stick {
  position: absolute; z-index: 3; translate: -50% -50%; pointer-events: none;
  display: grid; place-items: center; width: 104px; height: 104px;
  border-radius: 50%;
  background: radial-gradient(circle, #08172785 51%, #73dfff80 52% 54%, #08172775 55% 66%, transparent 67%);
}
.touch-stick::before {
  content: ""; position: absolute; inset: 10px;
  background: linear-gradient(var(--accent),var(--accent)) center / 4px 100% no-repeat,
    linear-gradient(var(--accent),var(--accent)) center / 100% 4px no-repeat;
  opacity: .55; border-radius: 50%;
}
.touch-stick i { width: 42px; height: 42px; background: #379ecfc9; border: 3px solid #aff5ff; border-radius: 50%; box-shadow: inset 0 -5px #126196; }
.is-phone .station-action { top: auto; left: auto; right: 16px; bottom: 32px; translate: none; z-index: 3; }
.is-phone .station-action button { min-height: 58px; font-size: .95rem; padding-inline: 16px; touch-action: manipulation; }
.is-phone .station-feedback { left: 50%; translate: -50% 0; width: max-content; text-align: center; }
.is-phone .settings-menu kbd, .is-phone .upgrade-options kbd, .rotate-tip { display: none; }
.is-phone .drafting { padding: max(8px, env(safe-area-inset-top)) max(10px, env(safe-area-inset-right)) max(10px, env(safe-area-inset-bottom)) max(10px, env(safe-area-inset-left)); }
.is-phone .upgrade-options button { min-height: 86px; padding: 10px; font-size: .92rem; }
.is-phone .upgrade-options span { font-size: .8rem; }
.is-phone .game-action { touch-action: manipulation; }
.is-phone .field-hud { font-size: 11px; padding: 5px 8px; }
.is-phone .hud-timer { font-size: 1.55em; }
.is-phone .hud-stats { margin-top: 4px; padding-top: 4px; gap: 3px 9px; }
.is-phone .hud-stats div { display: grid; grid-template-columns: auto auto; align-items: center; gap: 2px 5px; }
.is-phone .hud-stats progress { grid-column: 1 / -1; width: 100%; height: 5px; }
.is-phone .hud-stats dd { text-align: right; }
.is-phone .game-field:has(.is-playing) :is(.hud-buffs, .boss-patterns, .powers-hud .power-chip, .powers-hud .tier-label) { display: none; }
.is-phone .powers-hud { margin-top: 0; font-size: 1em; }
.is-phone .mission-card .card-actions .primary { min-height: 50px; }
.is-phone .game-overlay:has(.mission-card) { padding-top: 8px; }
.is-phone.is-fullscreen .game-overlay:has(.mission-card) { position: fixed; inset: 0; padding: max(12px,env(safe-area-inset-top)) 12px max(12px,env(safe-area-inset-bottom)); }
@media (orientation: landscape) {
  .is-phone.is-fullscreen .station-action { right: max(-56px, calc(50% - 50vw + 16px + env(safe-area-inset-right))); }
  .is-phone:not(.is-fullscreen) .game-field { width: min(100%, 760px); }
  .is-phone:not(.is-fullscreen):not(.phone-ready) .game-overlay:has(.mission-card) { position: absolute; padding: 8px; }
  .is-phone .first-draft button { padding: 6px; gap: 1px; }
  .is-phone .first-draft .buff-icon { position: absolute; top: 6px; left: 6px; --buff-icon-size: 16px; }
  .is-phone .first-draft .path-intro { font-size: .76rem; }
  .is-phone .drafting .game-card:has(.first-draft) > p { display: none; }
  .is-phone .mission-card { padding: 10px; }
  .phone-ready .pick-label, .phone-ready .record-line { display: none; }
  .is-phone .mission-card h3 { font-size: 1.25rem; }
  .is-phone .operator-note { min-height: 0; }
  .is-phone .upgrade-options { grid-template-columns: repeat(3,minmax(0,1fr)); }
  .is-phone .drafting .game-card { padding: 10px; }
  .is-phone .drafting h3 { font-size: 1.25rem; }
}
@media (orientation: portrait) {
  .is-phone.is-fullscreen .field-hud { top: auto; bottom: calc(100% + 10px); max-width: calc(100% - 112px); }
  .is-phone.is-fullscreen :is(.field-menu, .touch-pause) { top: -68px; }
  .is-phone.is-fullscreen .boss-hud { width: 62%; top: 3px; padding: 3px 6px; }
  .is-phone.is-fullscreen .station-action { top: calc(100% + 36px); bottom: auto; }
  .is-phone.is-fullscreen .rotate-tip { display: block; position: absolute; width: 100%; bottom: calc(100% + 96px); margin: 0; text-align: center; color: var(--muted); font-size: .85rem; }
  .is-phone.is-fullscreen .game-overlay:not(.drafting) { position: fixed; inset: 0; }
  .is-phone .first-draft small { padding-right: 0; }
  .is-phone:not(.is-fullscreen) .touch-pause { display: none; }
}
</style>
