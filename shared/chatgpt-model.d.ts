export type ChatGptModel = string
export type ChatGptModelChoice = { slug: string; displayName: string }
export type ChatGptModels = { choices: ChatGptModelChoice[]; error: string | null }

export function loadChatGptModels(
  resource: string,
  token: string,
  request?: typeof fetch,
): Promise<ChatGptModelChoice[]>

export function selectChatGptModel(
  choices: ChatGptModelChoice[],
  preferred?: string | null,
): ChatGptModel | null
