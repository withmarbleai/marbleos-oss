export const MAX_BROWSER_SCRIPT_DIAGNOSTIC_EVENTS = 1000

export function createBrowserScriptDiagnosticLimiter(
  limit = MAX_BROWSER_SCRIPT_DIAGNOSTIC_EVENTS,
) {
  let count = 0
  let truncated = false

  return {
    tryReserveEvent() {
      if (count >= limit) {
        truncated = true
        return false
      }

      count += 1
      return true
    },
    isTruncated() {
      return truncated
    },
    getCount() {
      return count
    },
  }
}
