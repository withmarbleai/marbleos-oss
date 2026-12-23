export const USER_STOPPED_CODEX_RUN_MESSAGE = 'Codex run stopped by user.'

export const RELOADED_CODEX_RUN_INTERRUPTED_MESSAGE =
  'Run was interrupted before completion. The app was closed or reloaded before Codex returned a final event.'

export const CHATGPT_USAGE_LIMIT_MESSAGE =
  'ChatGPT usage limit reached. Review https://chatgpt.com/settings/usage and reconnect in Settings to resume.'

export function isUserStoppedCodexRunMessage(message) {
  return message === USER_STOPPED_CODEX_RUN_MESSAGE
}

export function isChatGptUsageLimitTurnError(turnError) {
  const code = 'subscription_sharing_usage_limit_exceeded'
  const message = typeof turnError === 'string' ? turnError : turnError?.message
  return turnError?.codexErrorInfo === 'usageLimitExceeded' ||
    turnError?.code === code || (typeof message === 'string' && message.includes(code))
}
