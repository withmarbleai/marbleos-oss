export async function loadChatGptModels(resource, token, request = fetch) {
  const response = await request(`${resource}/models`, {
    headers: { Authorization: `Bearer ${token}` },
    redirect: 'error',
    signal: AbortSignal.timeout(10000),
  })
  if (!response.ok) {
    throw new Error(`Unable to load ChatGPT models (HTTP ${response.status}).`)
  }
  const { models } = await response.json()
  if (!Array.isArray(models)) throw new Error('ChatGPT returned an invalid model list.')
  const choices = models
    .filter(model => model?.visibility === 'list')
    .map(({ slug, display_name }) => {
      if (typeof slug !== 'string' || !slug || typeof display_name !== 'string' || !display_name) {
        throw new Error('ChatGPT returned an incomplete model choice.')
      }
      return { slug, displayName: display_name }
    })
  if (!choices.length) throw new Error('No models are available for this ChatGPT account.')
  return choices
}

export function selectChatGptModel(choices, preferred) {
  if (preferred == null) return choices[0]?.slug ?? null
  return choices.some(choice => choice.slug === preferred) ? preferred : null
}
