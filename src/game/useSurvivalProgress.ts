import { onMounted, onUnmounted, ref } from 'vue'
import { buyResearch, createResearch, readResearch, researchKey, rewardClear, type Research, type ResearchId } from './research.ts'

const recordKey = 'factory-survival-best-cleared-v1'

export function useSurvivalProgress(onChange: () => void) {
  const best = ref(0)
  const research = ref(createResearch())
  let sessionOnly = false
  const pendingWrites = ref(0)

  function refreshProgress() {
    if (sessionOnly) return
    try {
      const previous = Number(localStorage.getItem(recordKey))
      if (Number.isSafeInteger(previous)) best.value = Math.max(best.value, previous)
      research.value = readResearch(localStorage.getItem(researchKey))
    } catch {
      sessionOnly = true
    }
  }

  function onStorage(event: StorageEvent) {
    if (event.key !== null && event.key !== researchKey && event.key !== recordKey) return
    refreshProgress()
    onChange()
  }

  // All tabs share the same lock for purchases, rewards and the best record.
  // Read inside the lock, since a storage event may still be waiting for dispatch.
  async function updateProgress(change: (latest: Research) => Research | null, cleared = 0) {
    function commit() {
      refreshProgress()
      const next = change(research.value)
      best.value = Math.max(best.value, cleared)
      if (next) research.value = next
      if (!sessionOnly) {
        try {
          if (next) localStorage.setItem(researchKey, JSON.stringify(next))
          if (cleared) localStorage.setItem(recordKey, String(best.value))
        } catch {
          sessionOnly = true
        }
      }
      onChange()
    }
    pendingWrites.value++
    try {
      if (sessionOnly || !navigator.locks) commit()
      else await navigator.locks.request(researchKey, commit)
    } finally {
      pendingWrites.value--
    }
  }

  onMounted(() => {
    refreshProgress()
    window.addEventListener('storage', onStorage)
  })
  onUnmounted(() => window.removeEventListener('storage', onStorage))

  function purchase(id: ResearchId) {
    if (!pendingWrites.value) return updateProgress(latest => buyResearch(latest, id))
  }

  function recordClear(cleared: number) {
    return updateProgress(rewardClear, cleared)
  }

  return { best, research, pendingWrites, purchase, recordClear }
}
