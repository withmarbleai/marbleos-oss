export function createManagedComposioOperationQueue() {
  let operationQueue = Promise.resolve()
  let mutationVersion = 0
  let pendingSync = null

  const enqueue = (operation) => {
    const queued = operationQueue.then(operation, operation)
    operationQueue = queued.then(
      () => undefined,
      () => undefined,
    )
    return queued
  }

  return {
    mutate(operation) {
      mutationVersion += 1
      return enqueue(operation)
    },
    sync(operation) {
      if (pendingSync?.mutationVersion === mutationVersion) {
        return pendingSync.promise
      }

      const request = {
        mutationVersion,
        promise: enqueue(operation),
      }
      pendingSync = request
      request.promise.then(
        () => {
          if (pendingSync === request) {
            pendingSync = null
          }
        },
        () => {
          if (pendingSync === request) {
            pendingSync = null
          }
        },
      )
      return request.promise
    },
  }
}
