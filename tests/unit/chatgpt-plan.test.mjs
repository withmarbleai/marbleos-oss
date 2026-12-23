import assert from 'node:assert/strict'
import { createHash, generateKeyPairSync, sign } from 'node:crypto'
import { mkdtemp, readFile, rm, stat } from 'node:fs/promises'
import os from 'node:os'
import path from 'node:path'
import test from 'node:test'
import {
  getProviderKey,
  initializeProviderCredentials,
  setProviderKey,
  updateChatGptCredentials,
} from '../../electron/provider-credentials.mjs'
import {
  cancelChatGptLogin,
  getChatGptAccessToken,
  getChatGptModelAccessToken,
  getChatGptStatus,
  isChatGptConnected,
  recordChatGptUsageLimit,
  signOutChatGpt,
  startChatGptLogin,
} from '../../electron/chatgpt-plan.mjs'

async function setup(t) {
  const userDataPath = await mkdtemp(path.join(os.tmpdir(), 'marble-credentials-'))
  const safeStorage = {
    isEncryptionAvailable: () => true,
    getSelectedStorageBackend: () => 'test',
    encryptString: value => Buffer.from(Buffer.from(value).toString('base64')),
    decryptString: bytes => Buffer.from(bytes.toString(), 'base64').toString(),
  }
  t.after(async () => {
    cancelChatGptLogin()
    await rm(userDataPath, { recursive: true, force: true })
  })
  const reopen = () => initializeProviderCredentials({ safeStorage, userDataPath })
  await reopen()
  return { safeStorage, reopen, file: path.join(userDataPath, 'provider-credentials.enc') }
}

test('a locked keychain never replaces the vault and unlocking restores saved keys', async t => {
  const { safeStorage, file, reopen } = await setup(t)
  await setProviderKey('openai', 'previously-saved')
  const before = await readFile(file)
  safeStorage.isEncryptionAvailable = () => false
  await assert.rejects(reopen(), /keychain/)
  assert.deepEqual(await readFile(file), before)
  safeStorage.isEncryptionAvailable = () => true
  await reopen()
  assert.equal(getProviderKey('openai'), 'previously-saved')
})

test('concurrent provider edits persist separately and weak storage cannot overwrite keys', async t => {
  const { safeStorage, file, reopen } = await setup(t)
  await Promise.all([setProviderKey('openai', 'fixture-key'), setProviderKey('apify', 'actor-key')])
  assert.equal((await readFile(file, 'utf8')).includes('fixture-key'), false)
  if (process.platform !== 'win32') assert.equal((await stat(file)).mode & 0o777, 0o600)
  await reopen()
  assert.equal(getProviderKey('openai'), 'fixture-key')
  assert.equal(getProviderKey('apify'), 'actor-key')
  safeStorage.getSelectedStorageBackend = () => 'basic_text'
  await assert.rejects(setProviderKey('openai', 'new-key'), /keychain/)
  assert.equal(getProviderKey('openai'), 'fixture-key')
  safeStorage.getSelectedStorageBackend = () => 'test'
  await setProviderKey('openai', '')
  await reopen()
  assert.equal(getProviderKey('openai'), null)
  assert.equal(getProviderKey('apify'), 'actor-key')
})

const { privateKey, publicKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
const clientId = 'oaiapp_fixture'
const issuer = 'https://auth.openai.com'
const granted = 'openid email offline_access resource.invoke chatgpt.tokens.use.direct'

function identityToken(nonce) {
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url')
  const header = encode({ alg: 'RS256', kid: 'fixture' })
  const claims = encode({
    sub: 'fixture-user', email: 'fixture@example.com', iss: issuer, aud: clientId,
    exp: Math.floor(Date.now() / 1000) + 60, nonce,
  })
  const unsigned = header + '.' + claims
  return unsigned + '.' + sign('RSA-SHA256', Buffer.from(unsigned), privateKey).toString('base64url')
}

async function signIn(t, { grant = granted, invalidNonce = false } = {}) {
  const { reopen } = await setup(t)
  let auth
  const openBrowser = async url => { auth = new URL(url).searchParams }
  const open = input => startChatGptLogin({ openBrowser, onConnected: async () => {}, ...input })
  const localFetch = globalThis.fetch
  const exchanges = []
  t.mock.method(globalThis, 'fetch', async (url, options) => {
    if (url === issuer + '/.well-known/jwks.json') {
      return Response.json({ keys: [{ ...publicKey.export({ format: 'jwk' }), kid: 'fixture' }] })
    }
    const params = Object.fromEntries(options.body)
    exchanges.push(params)
    if (url === issuer + '/api/accounts/oauth/revoke') return new Response('')
    assert.equal(url, issuer + '/api/accounts/oauth/token')
    return Response.json({
      scope: grant, token_type: 'Bearer', expires_in: 3600,
      access_token: 'access-' + exchanges.length, refresh_token: 'refresh-' + exchanges.length,
      id_token: identityToken(invalidNonce ? 'other' : auth.get('nonce')),
    })
  })
  const callback = async overrides => {
    const url = new URL(auth.get('redirect_uri'))
    assert.equal(url.hostname, '127.0.0.1')
    url.search = new URLSearchParams({ state: auth.get('state'), code: 'code', client_id: clientId, ...overrides })
    const res = await localFetch(url)
    await res.text()
    return res.status
  }
  const result = await open()
  assert.deepEqual(Object.keys(result), ['loginId'])
  assert.equal(auth.get('client_id'), 'dynamic_agent_client')
  assert.ok(auth.get('scope').split(' ').includes('chatgpt.tokens.use.direct'))
  assert.match(auth.get('ext_agent_host_id'), /^urn:uuid:/)
  assert.equal(await callback({ state: 'wrong' }), 400)
  assert.equal(exchanges.length, 0)
  const status = await callback()
  assert.equal(exchanges[0].client_id, clientId)
  assert.equal(exchanges[0].redirect_uri, auth.get('redirect_uri'))
  assert.equal(createHash('sha256').update(exchanges[0].code_verifier).digest('base64url'), auth.get('code_challenge'))
  return { status, exchanges, reopen, open, callback, auth: () => auth }
}

test('ChatGPT login, renewal, pause and logout use the same registration across launches', async t => {
  const { status, exchanges, reopen, open, callback, auth } = await signIn(t)
  assert.equal(status, 200)
  const host = auth().get('ext_agent_host_id')
  await reopen()
  assert.equal(isChatGptConnected(), true)
  assert.equal(await getChatGptAccessToken(), 'access-1')
  assert.equal(JSON.stringify(getChatGptStatus()).includes('access-1'), false)
  await updateChatGptCredentials(data => { data.accounts[0].tokens.expiresAt = Date.now() })
  const requests = [getChatGptAccessToken(), getChatGptAccessToken()]
  assert.deepEqual(await Promise.all(requests), ['access-2', 'access-2'])
  assert.equal(exchanges.length, 2)
  assert.equal(exchanges[1].refresh_token, 'refresh-1')
  assert.equal(exchanges[1].scope, undefined)
  recordChatGptUsageLimit('access-2')
  await assert.rejects(getChatGptAccessToken(), /usage limit/)
  assert.equal(await getChatGptModelAccessToken(), 'access-2')
  assert.deepEqual(await signOutChatGpt(async () => {}), { revoked: true })
  assert.equal(exchanges[2].token, 'refresh-2')
  await reopen()
  assert.equal(isChatGptConnected(), false)
  await open({ clientId })
  assert.equal(auth().get('client_id'), clientId)
  assert.equal(auth().get('ext_agent_host_id'), host)
  assert.equal(auth().has('agent_name_hint'), false)
  assert.equal(auth().has('id_token_hint'), false)
  assert.equal(await callback({ client_id: 'other' }), 400)
  assert.equal(exchanges.length, 3)
  await open({ clientId })
  assert.equal(await callback(), 200)
  assert.equal(await getChatGptAccessToken(), 'access-4')
})

test('a verified identity without plan consent cannot authorize inference', async t => {
  const { status, open, auth } = await signIn(t, { grant: 'openid email' })
  assert.equal(status, 400)
  await assert.rejects(getChatGptAccessToken(), /Sign in/)
  await open({ clientId })
  assert.equal(auth().get('prompt'), 'consent')
})

test('a correctly signed token for a different nonce cannot replace credentials', async t => {
  const { status } = await signIn(t, { invalidNonce: true })
  assert.equal(status, 400)
  assert.deepEqual(getChatGptStatus().chatGptAccounts, [])
  assert.equal(isChatGptConnected(), false)
})
