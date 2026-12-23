import { lookup } from 'node:dns'
import http from 'node:http'
import https from 'node:https'
import { BlockList, isIP } from 'node:net'

const privateAddresses = new BlockList()
for (const [address, prefix] of [
  ['0.0.0.0', 8],
  ['10.0.0.0', 8],
  ['100.64.0.0', 10],
  ['127.0.0.0', 8],
  ['169.254.0.0', 16],
  ['172.16.0.0', 12],
  ['192.0.0.0', 24],
  ['192.0.2.0', 24],
  ['192.88.99.0', 24],
  ['192.168.0.0', 16],
  ['198.18.0.0', 15],
  ['198.51.100.0', 24],
  ['203.0.113.0', 24],
  ['224.0.0.0', 3],
]) {
  privateAddresses.addSubnet(address, prefix)
}
const publicIpv6 = new BlockList()
publicIpv6.addSubnet('2000::', 3, 'ipv6')
privateAddresses.addSubnet('2001::', 23, 'ipv6')
privateAddresses.addSubnet('2001:db8::', 32, 'ipv6')
privateAddresses.addSubnet('2002::', 16, 'ipv6')

export function isPublicMcpAddress(address) {
  if (isIP(address) === 6) {
    return publicIpv6.check(address, 'ipv6') && !privateAddresses.check(address, 'ipv6')
  }
  return isIP(address) === 4 && !privateAddresses.check(address)
}

function destinationError() {
  return new Error('Use a public web page without embedded credentials.')
}

// Check the actual addresses supplied to the socket. A separate DNS preflight
// would allow a second lookup to resolve to a different, private address.
function lookupPublicAddress(hostname, options, callback) {
  lookup(hostname, options, (error, result, family) => {
    if (error) {
      callback(error)
      return
    }
    const addresses = options.all ? result.map((entry) => entry.address) : [result]
    if (!addresses.every(isPublicMcpAddress)) {
      callback(destinationError())
      return
    }
    callback(null, result, family)
  })
}

function requestPage(url, options) {
  const client = url.protocol === 'https:' ? https : http
  return new Promise((resolve, reject) => {
    client.get(url, options, resolve).on('error', reject)
  })
}

export async function readPublicMcpResource(
  sourceUrl,
  { maxBytes, signal, accept, request = requestPage },
) {
  let url = new URL(sourceUrl)
  const requireHttps = url.protocol === 'https:'
  for (let redirects = 0; redirects <= 5; redirects++) {
    const host = url.hostname.replace(/^\[|\]$/g, '')
    if (
      (url.protocol !== 'https:' && (requireHttps || url.protocol !== 'http:')) ||
      url.username || url.password ||
      (isIP(host) && !isPublicMcpAddress(host)) ||
      /(^|\.)(localhost|local|internal)\.?$/i.test(host)
    ) {
      throw destinationError()
    }

    const response = await request(url, {
      signal,
      agent: false,
      lookup: lookupPublicAddress,
      headers: { Accept: accept, 'Accept-Encoding': 'identity' },
    })
    const { statusCode, headers } = response
    if ([301, 302, 303, 307, 308].includes(statusCode) && headers.location) {
      response.destroy()
      url = new URL(headers.location, url)
      continue
    }
    if (statusCode !== 200) {
      response.destroy()
      throw new Error(`Unable to read that page (${statusCode}).`)
    }
    const chunks = []
    let size = 0
    for await (const chunk of response) {
      size += chunk.length
      if (size > maxBytes) {
        throw new Error('That page is too large. Try a more focused documentation page.')
      }
      chunks.push(chunk)
    }
    return {
      finalUrl: url.href,
      bytes: Buffer.concat(chunks),
      contentType: headers['content-type']?.split(';')[0].trim().toLowerCase(),
    }
  }
  throw new Error('That page redirected too many times.')
}
