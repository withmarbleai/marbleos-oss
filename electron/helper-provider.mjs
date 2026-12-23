import { isChatGptUsageLimitTurnError } from '../shared/codex-run-events.js'
import { getChatGptAccessToken, recordChatGptUsageLimit } from './chatgpt-plan.mjs'
import { getProviderKey } from './provider-credentials.mjs'
import { requestProviderCompletion } from './helper-completion.mjs'

let readConnection

export function configureHelperProvider(getConnection) {
  readConnection = getConnection
}

export function getHelperConnection() {
  if (!readConnection) throw new Error('AI helpers have not been configured.')
  const { providerId, model } = readConnection()
  if (!providerId || !model) throw new Error('Select an AI provider and model in Settings.')
  return { providerId, model }
}

export async function requestHelperCompletion({ providerId, model }, request) {
  request.signal?.throwIfAborted()
  const credential = providerId === 'marble'
    ? await getChatGptAccessToken()
    : getProviderKey(providerId)
  try {
    return await requestProviderCompletion({ providerId, model, credential }, request)
  } catch (error) {
    if (providerId === 'marble' && isChatGptUsageLimitTurnError(error)) {
      recordChatGptUsageLimit(credential)
    }
    throw error
  }
}
