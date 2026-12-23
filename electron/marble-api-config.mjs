// The children receive a temporary loopback address. Only Electron holds keys.
export const MARBLE_LOCAL_GATEWAY_BASE_URL_ENV_VAR = 'MARBLEOS_LOCAL_API_GATEWAY_BASE_URL'
export const APIFY_RUN_PATH = '/apify/run'
export const IMAGE_GENERATION_PATH = '/v1/images/generations'
export const IMAGE_EDIT_PATH = '/v1/images/edits'
export const ENABLE_GRAPHIC_ARG = '--enable-graphic'

export function getMarbleApiBaseUrl(env = process.env) {
  const base = env[MARBLE_LOCAL_GATEWAY_BASE_URL_ENV_VAR]
  if (!/^http:\/\/127\.0\.0\.1:\d+\/[a-f0-9]{64}$/.test(base)) {
    throw new Error('The local Marble tool server is unavailable.')
  }
  return base
}

export function buildMarbleApiUrl(path, env) {
  return getMarbleApiBaseUrl(env) + path
}

export const getMarbleApifyRunUrl = (env) => buildMarbleApiUrl(APIFY_RUN_PATH, env)
export const getGraphicImageProxyUrl = (env) => buildMarbleApiUrl(IMAGE_GENERATION_PATH, env)
export const getGraphicImageEditProxyUrl = (env) => buildMarbleApiUrl(IMAGE_EDIT_PATH, env)
