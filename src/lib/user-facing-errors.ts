const OPENAI_API_KEY_CREDITS_ERROR =
  'Your OpenAI API key has run out of credits. Check your OpenAI billing page to add more.'

const OPENAI_QUOTA_ERROR_PATTERNS = [
  /\bQuota exceeded\. Check your plan and billing details\.?/i,
  /\bYou exceeded your current quota, please check your plan and billing details\.?/i,
  /\binsufficient_quota\b/i,
]

export function formatUserFacingErrorMessage(message: string) {
  const trimmed = message.trim()
  if (!trimmed) {
    return ''
  }

  if (OPENAI_QUOTA_ERROR_PATTERNS.some((pattern) => pattern.test(trimmed))) {
    return OPENAI_API_KEY_CREDITS_ERROR
  }

  return trimmed
}
