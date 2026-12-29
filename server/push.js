// Web Push without a library: signs each message (VAPID, RFC 8292) and encrypts it for one phone (RFC 8291).
// Apple or Google carries the message, but cannot read it. Only the phone has the key.
import { createECDH, createCipheriv, createPrivateKey, generateKeyPairSync, hkdfSync, randomBytes, sign } from 'node:crypto';

const b64 = (x) => Buffer.from(x).toString('base64url');
const raw = (s) => Buffer.from(String(s || ''), 'base64url');
const hkdf = (secret, salt, info, n) => Buffer.from(hkdfSync('sha256', secret, salt, info, n));

// Messages go only to the push services of the browsers, never to another address.
const SERVICES = [/^web\.push\.apple\.com$/, /^fcm\.googleapis\.com$/, /^updates\.push\.services\.mozilla\.com$/, /\.notify\.windows\.com$/];
export function validSubscription(s) {
  let url;
  try { url = new URL(s.endpoint); } catch { return false; }
  return url.protocol === 'https:' && !url.port && SERVICES.some((r) => r.test(url.hostname)) && raw(s.keys?.p256dh).length === 65 && raw(s.keys?.auth).length === 16;
}

export function makeKeys() {
  const { privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const jwk = privateKey.export({ format: 'jwk' });
  return { jwk, publicKey: b64(Buffer.concat([Buffer.from([4]), raw(jwk.x), raw(jwk.y)])) };
}

export function encrypt(text, keys, { salt = randomBytes(16), secret = null } = {}) {
  const me = createECDH('prime256v1');
  if (secret) me.setPrivateKey(secret); else me.generateKeys();
  const phone = raw(keys.p256dh);
  const mine = me.getPublicKey();
  const ikm = hkdf(me.computeSecret(phone), raw(keys.auth), Buffer.concat([Buffer.from('WebPush: info\0'), phone, mine]), 32);
  const key = hkdf(ikm, salt, 'Content-Encoding: aes128gcm\0', 16);
  const nonce = hkdf(ikm, salt, 'Content-Encoding: nonce\0', 12);
  const c = createCipheriv('aes-128-gcm', key, nonce);
  const body = Buffer.concat([c.update(Buffer.concat([Buffer.from(text), Buffer.from([2])])), c.final(), c.getAuthTag()]);
  const size = Buffer.alloc(4);
  size.writeUInt32BE(4096);
  return Buffer.concat([salt, size, Buffer.from([mine.length]), mine, body]);
}

export function vapid(endpoint, keys) {
  const part = (o) => b64(JSON.stringify(o));
  // The push service wants a contact address. This one is a neutral placeholder, so nothing about you leaves the Mac.
  const head = `${part({ typ: 'JWT', alg: 'ES256' })}.${part({ aud: new URL(endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: 'mailto:admin@example.com' })}`;
  const sig = sign('sha256', Buffer.from(head), { key: createPrivateKey({ key: keys.jwk, format: 'jwk' }), dsaEncoding: 'ieee-p1363' });
  return `vapid t=${head}.${b64(sig)}, k=${keys.publicKey}`;
}

// -> { ok, gone, status, reason }. gone = this phone took the permission away.
export async function sendPush(sub, message, keys, { ttl = 3600, fetcher = fetch } = {}) {
  const r = await fetcher(sub.endpoint, {
    method: 'POST',
    headers: { Authorization: vapid(sub.endpoint, keys), 'Content-Encoding': 'aes128gcm', 'Content-Type': 'application/octet-stream', TTL: String(Math.max(60, Math.round(ttl))), Urgency: 'high' },
    body: encrypt(JSON.stringify(message), sub.keys),
    signal: AbortSignal.timeout(15000),
    redirect: 'error',
  });
  const reason = r.ok ? '' : (await r.text().catch(() => '')).slice(0, 200);
  return { ok: r.ok, gone: r.status === 404 || r.status === 410, status: r.status, reason };
}
