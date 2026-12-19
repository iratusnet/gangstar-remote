// espera o run do job escrever MARK.json no volume e cc enxergar
const crypto = require('crypto');
const BASE = 'https://cc7771--gangstar-cc--klnb722fkwmx.code.run';
function b32d(s) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  s = s.replace(/=+$/, '').toUpperCase();
  let b = '';
  for (const c of s) b += A.indexOf(c).toString(2).padStart(5, '0');
  const o = [];
  for (let i = 0; i + 8 <= b.length; i += 8) o.push(parseInt(b.slice(i, i + 8), 2));
  return Buffer.from(o);
}
const totp = (s) => {
  const c = Math.floor(Date.now() / 30000);
  const x = Buffer.alloc(8);
  x.writeBigUInt64BE(BigInt(c));
  const h = crypto.createHmac('sha1', b32d(s)).update(x).digest();
  const o = h[h.length - 1] & 0xf;
  return ((h.readUInt32BE(o) & 0x7fffffff) % 1000000).toString().padStart(6, '0');
};
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  let r = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'admin', password: '0101S' }) });
  let j = await r.json();
  if (j.needs_2fa) {
    r = await fetch(BASE + '/api/auth/verify-2fa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ two_factor_token: j.two_factor_token, code: totp('JASLBBTVEVZYPZLGI2MIQJVQ7QKX3FBW') }) });
    j = await r.json();
  }
  const A = { Authorization: 'Bearer ' + j.access_token };
  for (let i = 0; i < 24; i++) {
    const s = await fetch(BASE + '/api/build-status/MARK', { headers: A }).catch(() => null);
    const t = s ? (await s.text()).slice(0, 130).replace(/\n/g, ' ') : 'ERR';
    console.log(new Date().toISOString(), s ? s.status : '-', t);
    if (s && s.status === 200) { console.log('MESMO-VOLUME=SIM'); return; }
    await wait(30000);
  }
  console.log('MESMO-VOLUME=NAO (cc nunca viu o MARK)');
})();