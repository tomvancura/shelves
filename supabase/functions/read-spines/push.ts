// Sends one notification to a phone or computer, encrypted so that only it can read it (RFC 8291) and signed so that its
// push service knows who it is from (RFC 8292).

export interface Subscription { endpoint: string; keys: { p256dh: string; auth: string } }
export interface Keys { public: string; private: JsonWebKey }

// Only the push services of the browsers themselves, so that nobody can make the function call another address.
const SERVICES = /^https:\/\/([\w-]+\.)*(push\.apple\.com|fcm\.googleapis\.com|push\.services\.mozilla\.com|notify\.windows\.com)\//;
export const isSubscription = (s: unknown): s is Subscription => {
  const { endpoint, keys } = (s ?? {}) as Partial<Subscription>;
  return typeof endpoint === "string" && endpoint.length < 2000 && SERVICES.test(endpoint) && [keys?.p256dh, keys?.auth].every((k) => typeof k === "string" && k.length < 200);
};

type Bytes = Uint8Array<ArrayBuffer>;
const utf8 = (s: string): Bytes => new TextEncoder().encode(s);
const join = (...parts: Bytes[]): Bytes => {
  const all = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  let at = 0;
  for (const p of parts) { all.set(p, at); at += p.length; }
  return all;
};
const encode = (b: Bytes | ArrayBuffer) => btoa(String.fromCharCode(...new Uint8Array(b))).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const decode = (s: string): Bytes => Uint8Array.from(atob(s.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));

const SIGN = { name: "ECDSA", namedCurve: "P-256" }, AGREE = { name: "ECDH", namedCurve: "P-256" };
const raw = async (key: CryptoKey): Promise<Bytes> => new Uint8Array(await crypto.subtle.exportKey("raw", key));
export async function makeKeys(): Promise<Keys> {
  const pair = await crypto.subtle.generateKey(SIGN, true, ["sign", "verify"]);
  return { public: encode(await raw(pair.publicKey)), private: await crypto.subtle.exportKey("jwk", pair.privateKey) };
}

async function derive(secret: Bytes, salt: Bytes, info: Bytes, length: number): Promise<Bytes> {
  const key = await crypto.subtle.importKey("raw", secret, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8));
}
async function encrypt(text: string, { p256dh, auth }: Subscription["keys"]) {
  const theirs = decode(p256dh), once = await crypto.subtle.generateKey(AGREE, true, ["deriveBits"]), ours = await raw(once.publicKey);
  const shared = await crypto.subtle.deriveBits({ name: "ECDH", public: await crypto.subtle.importKey("raw", theirs, AGREE, false, []) }, once.privateKey, 256);
  const secret = await derive(new Uint8Array(shared), decode(auth), join(utf8("WebPush: info\0"), theirs, ours), 32);
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await derive(secret, salt, utf8("Content-Encoding: aes128gcm\0"), 16), iv = await derive(secret, salt, utf8("Content-Encoding: nonce\0"), 12);
  const sealed = await crypto.subtle.encrypt({ name: "AES-GCM", iv }, await crypto.subtle.importKey("raw", key, "AES-GCM", false, ["encrypt"]), join(utf8(text), new Uint8Array([2])));
  return join(salt, new Uint8Array([0, 0, 16, 0, ours.length]), ours, new Uint8Array(sealed)); // 4096, the size of a record
}

// "from" is an address that says who sends it, which Apple requires.
export async function push(to: Subscription, message: { title: string; body: string }, keys: Keys, from: string) {
  const claims = { aud: new URL(to.endpoint).origin, exp: Math.floor(Date.now() / 1000) + 12 * 3600, sub: from };
  const unsigned = [{ typ: "JWT", alg: "ES256" }, claims].map((part) => encode(utf8(JSON.stringify(part)))).join(".");
  const signature = await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, await crypto.subtle.importKey("jwk", keys.private, SIGN, false, ["sign"]), utf8(unsigned));
  const res = await fetch(to.endpoint, {
    method: "POST",
    signal: AbortSignal.timeout(10_000),
    headers: {
      Authorization: `vapid t=${unsigned}.${encode(signature)}, k=${keys.public}`,
      "Content-Encoding": "aes128gcm", "Content-Type": "application/octet-stream", TTL: "86400", Urgency: "high",
    },
    body: await encrypt(JSON.stringify(message), to.keys),
  });
  if (!res.ok) throw new Error(`${res.status} ${await res.text()}`);
}
