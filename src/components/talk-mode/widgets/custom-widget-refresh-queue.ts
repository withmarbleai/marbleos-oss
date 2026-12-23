type RefreshCandidate = { id: string; dueAt: number }
type QueueOptions = {
  getCandidates: () => RefreshCandidate[]
  // The caller records the attempt before running, and persists its outcome.
  run: (widgetId: string) => Promise<unknown>
}

export function createCustomWidgetRefreshQueue({
  now = Date.now,
  setTimer = (callback: () => void, delay: number) => setTimeout(callback, delay),
  clearTimer = (timer: ReturnType<typeof setTimeout>) => clearTimeout(timer),
} = {}) {
  let options: QueueOptions | null = null
  let timer: ReturnType<typeof setTimeout> | null = null
  let running = false
  let disposed = false

  function wake() {
    if (timer !== null) {
      clearTimer(timer)
      timer = null
    }
    if (disposed || running || !options) return

    const next = options.getCandidates().sort((a, b) => a.dueAt - b.dueAt)[0]
    if (!next) return
    const delay = next.dueAt - now()
    if (delay > 0) {
      timer = setTimer(wake, Math.min(delay, 2_147_483_647))
      return
    }

    running = true
    void options.run(next.id).catch(() => {
      // The refresh path records failures and pauses that widget.
    }).finally(() => {
      running = false
      wake()
    })
  }

  return {
    update(nextOptions: QueueOptions) {
      options = nextOptions
      wake()
    },
    wake,
    dispose() {
      disposed = true
      if (timer !== null) clearTimer(timer)
      timer = null
    },
  }
}
