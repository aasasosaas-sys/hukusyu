// 端末内の保存（鍵・復習履歴・確認テストの結果）
let dbp;
const db = () => dbp ??= new Promise((ok, ng) => {
  const r = indexedDB.open('kokuban', 1);
  r.onupgradeneeded = () => { r.result.createObjectStore('kv'); r.result.createObjectStore('results'); r.result.createObjectStore('days'); };
  r.onsuccess = () => ok(r.result); r.onerror = () => ng(r.error);
});
const run = async (s, mode, f) => { const t = (await db()).transaction(s, mode), q = f(t.objectStore(s)); return new Promise((ok, ng) => { t.oncomplete = () => ok(q.result); t.onerror = t.onabort = () => ng(t.error); }); };
export const get = (s, k) => run(s, 'readonly', o => o.get(k));
export const put = (s, k, v) => run(s, 'readwrite', o => o.put(v, k));
export const del = (s, k) => run(s, 'readwrite', o => o.delete(k));
export async function all(s) {
  const [ks, vs] = await Promise.all([run(s, 'readonly', o => o.getAllKeys()), run(s, 'readonly', o => o.getAll())]);
  return Object.fromEntries(ks.map((k, i) => [k, vs[i]]));
}
