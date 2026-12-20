// vigia os builds até terminal e prova a cadeia completa:
// status + file_exists + download 200 (studio) + download 200 (fallback volume)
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
const j = async (path, opts = {}) => {
  const r = await fetch(BASE + path, opts);
  const txt = await r.text();
  let body = null;
  try { body = JSON.parse(txt); } catch { body = txt; }
  return { status: r.status, body, text: txt };
};
(async () => {
  let r = await j('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'admin', password: '0101S' }) });
  for (let a = 0; a < 8 && !(r.body && r.body.access_token); a++) {
    if (r.body && r.body.needs_2fa) {
      r = await j('/api/auth/verify-2fa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ two_factor_token: r.body.two_factor_token, code: totp('JASLBBTVEVZYPZLGI2MIQJVQ7QKX3FBW') }) });
    } else {
      await new Promise((res) => setTimeout(res, 8000));
      r = await j('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'admin', password: '0101S' }) });
    }
  }
  const token = r.body && r.body.access_token;
  if (!token) { console.log('SEM TOKEN'); return; }
  const H = { Authorization: 'Bearer ' + token };

  const deadline = Date.now() + 25 * 60 * 1000;
  const startedAt = Date.now();
  let last = '';
  while (Date.now() < deadline) {
    const list = await j('/api/apk-studio/builds', { headers: H });
    const items = Array.isArray(list.body) ? list.body : [];
    const line = items.map((it) => `${it.build_id}:${it.status}:${it.file_exists ? 'F' : '-'}:${it.size}B`).join(' | ') || '(vazio)';
    if (line !== last) { console.log(new Date().toISOString().slice(11, 19), line); last = line; }
    // Só quebra em terminal depois de 3min — dá tempo o boot refilar e as
    // linhas fliparem de error para building (rebuild com o env novo).
    const terminal = items.length > 0 && items.every((it) => it.status === 'done' || it.status === 'error') && Date.now() - startedAt > 3 * 60 * 1000;
    if (terminal) { console.log('=> todos em estado terminal'); break; }
    await new Promise((res) => setTimeout(res, 20000));
  }

  const list = await j('/api/apk-studio/builds', { headers: H });
  const items = Array.isArray(list.body) ? list.body : [];
  console.log('=== PROVA FINAL (', items.length, 'apps ) ===');
  for (const it of items) {
    const dl = await j('/api/apk-studio/download/' + encodeURIComponent(it.filename) + '?token=' + token);
    const dv = await j('/api/download-apk/' + encodeURIComponent(it.filename));
    console.log(
      it.build_id, '|', it.appName, '|', it.status, (it.progress || 0) + '%',
      '| file:', it.file_exists ? 'SIM' : 'NAO', it.size + 'B',
      '| studio:', dl.status, '| volume:', dv.status,
      '|', (it.message || '').replace(/\n/g, ' ').slice(0, 70)
    );
  }
})().catch((e) => { console.error('ERRO:', e.message); process.exit(1); });