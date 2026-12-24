// 合言葉を決め直す（過去の分は読めなくなる）: node kit/newkey.mjs 合言葉
import fs from 'fs'; import { makeKeys, normPass } from '../docs/crypto.js';
if (normPass(process.argv[2] || '').length < 16) { console.log('英数字16文字以上にしてください'); process.exit(1); }
fs.writeFileSync(new URL('../docs/data/key.json', import.meta.url), JSON.stringify(await makeKeys(process.argv[2])));
