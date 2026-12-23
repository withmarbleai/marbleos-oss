function readRequiredIdentityValue(value, fieldName) {
  if (typeof value !== 'string' || value.length === 0) {
    throw new Error(
      `${fieldName} is required to resolve the development app identity.`,
    )
  }
  return value
}

export function resolveDevelopmentAppIdentity({ appId, productName }) {
  const baseAppId = readRequiredIdentityValue(appId, 'App ID')

  return {
    appId: `${baseAppId}.dev`,
    productName: resolveDevelopmentProductName(productName),
  }
}

export function resolveDevelopmentProductName(productName) {
  const baseProductName = readRequiredIdentityValue(productName, 'Product name')
  return `${baseProductName} Dev`
}
