// debug login 2FA
const crypto = require('crypto');
const BASE = 'https://cc7771--gangstar-cc--klnb722fkwmx.code.run';
function b32decode(s) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  s = s.replace(/=+$/, '').toUpperCase();
  let bits = '';
  for (const c of s) bits += A.indexOf(c).toString(2).padStart(5, '0');
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}
const totp = (sec) => {
  const c = Math.floor(Date.now() / 1000 / 30);
  const b = Buffer.alloc(8);
  b.writeBigUInt64BE(BigInt(c));
  const h = crypto.createHmac('sha1', b32decode(sec)).update(b).digest();
  const o = h[h.length - 1] & 0xf;
  return ((h.readUInt32BE(o) & 0x7fffffff) % 1000000).toString().padStart(6, '0');
};
(async () => {
  let r = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'admin', password: '0101S' }) });
  const j = await r.json();
  console.log('login', r.status, JSON.stringify(j).slice(0, 200));
  if (!j.two_factor_token) { console.log('sem 2fa token?'); return; }
  const code = totp('JASLBBTVEVZYPZLGI2MIQJVQ7QKX3FBW');
  const r2 = await fetch(BASE + '/api/auth/verify-2fa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ two_factor_token: j.two_factor_token, code }) });
  const t2 = await r2.text();
  console.log('verify', r2.status, '|', t2.slice(0, 260));
})();