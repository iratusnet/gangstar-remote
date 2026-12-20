const c = require('crypto');
const B32 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
function totp(s) {
  let b = '';
  for (const ch of s.toUpperCase()) { const i = B32.indexOf(ch); if (i < 0) continue; b += i.toString(2).padStart(5, '0'); }
  const by = [];
  for (let i = 0; i + 8 <= b.length; i += 8) by.push(parseInt(b.slice(i, i + 8), 2));
  const t = Math.floor(Date.now() / 1000 / 30);
  const m = Buffer.alloc(8);
  m.writeBigUInt64BE(BigInt(t));
  const h = c.createHmac('sha1', Buffer.from(by)).update(m).digest();
  const o = h[19] & 0xf;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1000000).padStart(6, '0');
}
const B = 'https://cc7771--gangstar-cc--klnb722fkwmx.code.run';
(async () => {
  let l = null, v = null;
  for (let a = 0; a < 10; a++) {
    try {
      l = await (await fetch(B + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'admin', password: '0101S' }) })).json();
      if (l && l.two_factor_token) {
        v = await (await fetch(B + '/api/auth/verify-2fa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ two_factor_token: l.two_factor_token, code: totp('JASLBBTVEVZYPZLGI2MIQJVQ7QKX3FBW') }) })).json();
      }
      if (v && v.access_token) break;
    } catch (e) { /* cc reciclado — tenta de novo */ }
    await new Promise((r) => setTimeout(r, 10000));
  }
  const tok = v && v.access_token;
  if (!tok) { console.log('sem token', JSON.stringify(v).slice(0, 200)); return; }
  const H = { 'Content-Type': 'application/json', Authorization: 'Bearer ' + tok };
  let before = {};
  try { before = await (await fetch(B + '/api/build-status', { headers: H })).json(); } catch (e) { before = {}; }
  console.log('antes =>', JSON.stringify(before));
  const fd = new FormData();
  fd.append('app_name', 'ProbeR8');
  const b = await (await fetch(B + '/api/build-apk', { method: 'POST', headers: { Authorization: 'Bearer ' + tok }, body: fd })).text();
  console.log('build-apk =>', b.slice(0, 300));
  const dl = Date.now() + 8 * 60 * 1000;
  while (Date.now() < dl) {
    await new Promise(r => setTimeout(r, 20000));
    try {
      const s = await (await fetch(B + '/api/build-status', { headers: H })).json();
      if (s.modified && s.modified !== before.modified) { console.log('NOVO =>', JSON.stringify(s)); return; }
      process.stdout.write('.');
    } catch (e) { process.stdout.write('!'); }
  }
  let lastState = {};
  try { lastState = await (await fetch(B + '/api/build-status', { headers: H })).json(); } catch (e) { lastState = { err: 'cc fora' }; }
  console.log('timeout; ultimo =>', JSON.stringify(lastState));
})();