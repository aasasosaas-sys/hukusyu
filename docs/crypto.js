// 学習内容の暗号化。書き込み側は公開鍵だけを使い、読むには合言葉が必要。
// ブラウザと Node の両方で動く。
const te = new TextEncoder(), td = new TextDecoder();
export const b64 = b => { let s = ''; const u = new Uint8Array(b); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
export const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
const S = crypto.subtle, RSA = { name: 'RSA-OAEP', hash: 'SHA-256' };
// 入力の揺れ（大文字・空白・ハイフン）は無視する
export const normPass = p => p.normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, '');

async function passKey(pass, salt, iter) {
  const base = await S.importKey('raw', te.encode(normPass(pass)), 'PBKDF2', false, ['deriveKey']);
  return S.deriveKey({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: iter }, base, { name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt']);
}
export async function makeKeys(pass) {
  const kp = await S.generateKey({ ...RSA, modulusLength: 3072, publicExponent: new Uint8Array([1, 0, 1]) }, true, ['encrypt', 'decrypt']);
  const salt = crypto.getRandomValues(new Uint8Array(16)), iv = crypto.getRandomValues(new Uint8Array(12)), iter = 600000;
  const k = await passKey(pass, salt, iter);
  const priv = await S.encrypt({ name: 'AES-GCM', iv }, k, await S.exportKey('pkcs8', kp.privateKey));
  return { v: 1, pub: b64(await S.exportKey('spki', kp.publicKey)), iter, salt: b64(salt), iv: b64(iv), priv: b64(priv) };
}
export async function unlock(keys, pass) { // 合言葉が違えば例外
  const k = await passKey(pass, unb64(keys.salt), keys.iter);
  const raw = await S.decrypt({ name: 'AES-GCM', iv: unb64(keys.iv) }, k, unb64(keys.priv));
  return S.importKey('pkcs8', raw, RSA, false, ['decrypt']);
}
export async function seal(keys, obj) {
  const pub = await S.importKey('spki', unb64(keys.pub), RSA, false, ['encrypt']);
  const k = await S.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = await S.encrypt({ name: 'AES-GCM', iv }, k, te.encode(JSON.stringify(obj)));
  return { v: 1, k: b64(await S.encrypt(RSA, pub, await S.exportKey('raw', k))), iv: b64(iv), ct: b64(ct) };
}
export async function open(priv, box) {
  const k = await S.importKey('raw', await S.decrypt(RSA, priv, unb64(box.k)), 'AES-GCM', false, ['decrypt']);
  return JSON.parse(td.decode(await S.decrypt({ name: 'AES-GCM', iv: unb64(box.iv) }, k, unb64(box.ct))));
}
