import { randomUUID } from 'node:crypto'
import { mkdir, readFile, rename, rm, writeFile } from 'node:fs/promises'
import path from 'node:path'

const providers = ['apify', 'composio', 'openai', 'claude']
let vault
let writes = Promise.resolve()

function requireSecureStorage(safeStorage) {
  if (!safeStorage.isEncryptionAvailable() ||
      safeStorage.getSelectedStorageBackend?.() === 'basic_text') {
    throw new Error('Unlock your system keychain to store or use provider credentials.')
  }
}

export async function initializeProviderCredentials({ safeStorage, userDataPath }) {
  const file = path.join(userDataPath, 'provider-credentials.enc')
  let encrypted
  try {
    encrypted = await readFile(file)
  } catch (error) {
    if (error.code !== 'ENOENT') throw error
  }

  let data = { keys: {}, chatGpt: { hostId: null, activeId: null, accounts: [] } }
  if (encrypted) {
    requireSecureStorage(safeStorage)
    data = JSON.parse(safeStorage.decryptString(encrypted))
  }
  vault = { safeStorage, file, data }
}

// Serializing the whole read-modify-write keeps a rotating refresh token and
// simultaneous API key edits from overwriting one another.
async function updateVault(change) {
  const write = writes.then(async () => {
    const { safeStorage, file, data } = vault
    requireSecureStorage(safeStorage)
    const next = structuredClone(data)
    change(next)
    const encrypted = safeStorage.encryptString(JSON.stringify(next))
    await mkdir(path.dirname(file), { recursive: true })
    const temp = file + '.' + randomUUID()
    try {
      await writeFile(temp, encrypted, { mode: 0o600, flag: 'wx' })
      await rename(temp, file)
      vault.data = next
    } finally {
      await rm(temp, { force: true })
    }
  })
  writes = write.catch(() => {})
  return write
}

export function getProviderKey(provider) {
  if (!providers.includes(provider)) throw new Error('Unknown provider.')
  return vault.data.keys[provider] ?? null
}

export async function setProviderKey(provider, apiKey) {
  if (!providers.includes(provider)) throw new Error('Unknown provider.')
  const key = apiKey.trim()
  if (/\s/.test(key)) throw new Error('API keys cannot contain spaces.')
  await updateVault(({ keys }) => {
    if (key) keys[provider] = key
    else delete keys[provider]
  })
}

export function getChatGptCredentials() {
  return vault.data.chatGpt
}

export async function updateChatGptCredentials(change) {
  await updateVault(({ chatGpt }) => change(chatGpt))
}
