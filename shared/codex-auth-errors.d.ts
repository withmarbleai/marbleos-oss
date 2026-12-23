export const CHATGPT_REAUTH_REQUIRED_ERROR: string

export const CHATGPT_REAUTH_REQUIRED_UI_MESSAGE: string

export function isChatGptReauthRequiredMessage(value: unknown): boolean

export function isAuthUnauthorizedMessage(value: unknown): boolean

export function isChatGptAuthUnauthorizedMessage(value: unknown): boolean

export function isChatGptUrlErrorMessage(value: unknown): boolean
