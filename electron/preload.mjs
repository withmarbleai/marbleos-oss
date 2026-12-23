import { contextBridge, ipcRenderer, webUtils } from 'electron'
import {
  buildInvokePayload,
  marbleEventContracts,
  marbleInvokeContracts,
  marbleSendContracts,
} from './ipc-contracts.mjs'

function forwardPreloadError(message, error, context = {}) {
  try {
    ipcRenderer.send('renderer:log', {
      process: 'preload',
      level: 'error',
      message,
      context: {
        ...context,
        error:
          error instanceof Error
            ? { name: error.name, message: error.message, stack: error.stack }
            : String(error),
      },
      timestamp: new Date().toISOString(),
    })
  } catch {
    // Ignore preload reporting failures; there is no safer fallback here.
  }
}

function subscribe(channel, listener) {
  const wrappedListener = (_event, payload) => {
    try {
      listener(payload)
    } catch (error) {
      forwardPreloadError('Preload event listener failed.', error, { channel })
      throw error
    }
  }

  ipcRenderer.on(channel, wrappedListener)

  return () => {
    ipcRenderer.removeListener(channel, wrappedListener)
  }
}

const marbleApi = {}

for (const contract of marbleSendContracts) {
  marbleApi[contract.renderer.method] = (...args) => {
    try {
      const payload = buildInvokePayload(contract, args)
      if (typeof payload === 'undefined') {
        ipcRenderer.send(contract.channel)
        return
      }

      ipcRenderer.send(contract.channel, payload)
    } catch (error) {
      forwardPreloadError('Preload send API failed.', error, {
        channel: contract.channel,
        method: contract.renderer.method,
      })
      throw error
    }
  }
}

for (const contract of marbleInvokeContracts) {
  marbleApi[contract.renderer.method] = (...args) => {
    try {
      const payload = buildInvokePayload(contract, args)
      if (typeof payload === 'undefined') {
        return ipcRenderer.invoke(contract.channel)
      }

      return ipcRenderer.invoke(contract.channel, payload)
    } catch (error) {
      forwardPreloadError('Preload invoke API failed.', error, {
        channel: contract.channel,
        method: contract.renderer.method,
      })
      throw error
    }
  }
}

for (const contract of marbleEventContracts) {
  marbleApi[contract.renderer.method] = (listener) => subscribe(contract.channel, listener)
}

marbleApi.getPathForFile = (file) => {
  try {
    return webUtils.getPathForFile(file)
  } catch (error) {
    forwardPreloadError('Preload file path lookup failed.', error)
    return ''
  }
}

try {
  contextBridge.exposeInMainWorld('marble', marbleApi)
} catch (error) {
  forwardPreloadError('Preload API exposure failed.', error)
  throw error
}
