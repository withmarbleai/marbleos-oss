export function cancelHallwayGeneration() {
  void window.marble.cancelHallwayGeneration().catch((error) => {
    console.error('Unable to cancel the active Holding generation.', {
      message: error instanceof Error ? error.message : String(error),
    })
  })
}
