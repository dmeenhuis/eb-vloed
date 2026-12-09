// Generates a VAPID key pair (P-256) for Web Push, as base64url strings.
const { publicKey, privateKey } = await crypto.subtle.generateKey({ name: 'ECDSA', namedCurve: 'P-256' }, true, ['sign', 'verify'])

const raw = new Uint8Array(await crypto.subtle.exportKey('raw', publicKey))
const jwk = await crypto.subtle.exportKey('jwk', privateKey)
const base64url = (bytes) => Buffer.from(bytes).toString('base64url')

console.log(`VAPID_PUBLIC_KEY=${base64url(raw)}`)
console.log(`VAPID_PRIVATE_KEY=${jwk.d}`)
