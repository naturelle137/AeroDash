import { nextTick } from 'vue'
import type { ManualRunwayRecord } from '@/core/logic/manual-runway'
import { useManualRunwayStore } from '../stores/manual-runway.store'

/** Opens a saved runway in the runway form ahead of a jump to one of its fields; a refusal is brought into view. */
export async function openSavedRunway(record: ManualRunwayRecord): Promise<boolean> {
  const opened = useManualRunwayStore().editLibrary(record)
  await nextTick()
  if (!opened) {
    const notice = document.getElementById('manual-runway-notice')
    for (let fold = notice?.closest('details'); fold; fold = fold.parentElement?.closest('details') ?? null) fold.open = true
    notice?.scrollIntoView({ block: 'center' })
  }
  return opened
}
