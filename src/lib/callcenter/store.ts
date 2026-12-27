import { create } from 'zustand'
import type { CallRow, CallTask, Desk } from '../api/callcenter'

/** État partagé du poste du call center (toutes les pages de l'espace « Call center agence »). */
type State = {
  tasks: CallTask[]
  desk: Desk | null
  deskError: string | null
  muted: boolean
  /** Appel terminé qui attend son motif et sa note. */
  wrapUp: CallRow | null
  setTasks: (tasks: CallTask[]) => void
  setDesk: (desk: Desk | null, error?: string | null) => void
  setMuted: (muted: boolean) => void
  setWrapUp: (call: CallRow | null) => void
}

export const useCallCenter = create<State>((set) => ({
  tasks: [],
  desk: null,
  deskError: null,
  muted: false,
  wrapUp: null,
  setTasks: (tasks) => set({ tasks }),
  setDesk: (desk, error = null) => set({ desk, deskError: error }),
  setMuted: (muted) => set({ muted }),
  setWrapUp: (wrapUp) => set({ wrapUp }),
}))

export function hasTask(tasks: CallTask[], task: CallTask) {
  return tasks.includes(task)
}
