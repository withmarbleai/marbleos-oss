export const WIDGET_DEMO_SURFACES = new Set([
  'talk_custom_widget_builder', 'talk_custom_feed_widget', 'talk_custom_widget_question',
])

export function createWidgetDemoMode({ isPackaged, releaseChannel }) {
  let enabled = false
  let revision = 0
  let instructions = { builder: '', investigation: '' }
  const threadRevisions = new Map()

  function assertDemoAvailable() {
    if (isPackaged() && releaseChannel !== 'staging') {
      throw new Error('Widget demo controls are available only in development and staging apps.')
    }
  }

  return {
    status() { return { enabled, revision, ...instructions } },
    enable() {
      assertDemoAvailable()
      if (!enabled) { enabled = true; revision += 1 }
      return this.status()
    },
    disable() {
      assertDemoAvailable()
      enabled = false
      instructions = { builder: '', investigation: '' }
      revision += 1
      return this.status()
    },
    setInstructions(next) {
      assertDemoAvailable()
      if (!enabled) throw new Error('Enable widget demo mode before setting instructions.')
      for (const key of ['builder', 'investigation']) {
        if (typeof next[key] !== 'string' || next[key].length > 16000) {
          throw new Error(`${key} instructions must be a string of at most 16000 characters.`)
        }
      }
      instructions = { builder: next.builder, investigation: next.investigation }
      revision += 1
      return this.status()
    },
    snapshot(surface) {
      return enabled && WIDGET_DEMO_SURFACES.has(surface)
        ? { revision, instructions: surface === 'talk_custom_widget_question' ? instructions.investigation : instructions.builder }
        : null
    },
    assertCurrent(expectedRevision) {
      if (revision !== expectedRevision) throw new Error('Widget demo settings changed. Start a new widget run.')
    },
    threadId(id) {
      if (!id) return null
      const previousRevision = threadRevisions.get(id)
      return previousRevision === revision || (previousRevision === undefined && revision === 0) ? id : null
    },
    rememberThread(id, runRevision) {
      if (id) threadRevisions.set(id, runRevision)
    },
  }
}
