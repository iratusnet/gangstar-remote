// Checa status de builds antigos na produção (persistência do fallback do banco)
const crypto = require('crypto');
function b32d(s) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  s = s.replace(/=+$/, '').toUpperCase();
  let b = '';
  for (const c of s) b += A.indexOf(c).toString(2).padStart(5, '0');
  const o = [];
  for (let i = 0; i + 8 <= b.length; i += 8) o.push(parseInt(b.slice(i, i + 8), 2));
  return Buffer.from(o);
}
function totp(s) {
  const c = Math.floor(Date.now() / 1000 / 30);
  const bf = Buffer.alloc(8);
  bf.writeBigUInt64BE(BigInt(c));
  const h = crypto.createHmac('sha1', b32d(s)).update(bf).digest();
  const o = h[h.length - 1] & 0xf;
  return ((h.readUInt32BE(o) & 0x7fffffff) % 1000000).toString().padStart(6, '0');
}
const BASE = 'https://cc7771--gangstar-cc--klnb722fkwmx.code.run';
(async () => {
  let r = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'admin', password: '0101S' }) }).then(x => x.json());
  if (r.needs_2fa) {
    r = await fetch(BASE + '/api/auth/verify-2fa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ two_factor_token: r.two_factor_token, code: totp('JASLBBTVEVZYPZLGI2MIQJVQ7QKX3FBW') }) }).then(x => x.json());
  }
  const H = { Authorization: 'Bearer ' + r.access_token };
  for (const id of ['E464E76F', '49D36AF0', 'AF727285', '465D790D', '4C69854F', 'BC4FCC66', '9CA07E4F']) {
    const s = await fetch(BASE + '/api/build-status/' + id, { headers: H });
    const t = await s.text();
    console.log(id, '=>', s.status, t.slice(0, 130));
  }
})().catch(e => console.error('ERRO:', e.message));