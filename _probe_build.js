// Sonda final: login 2FA -> POST /api/build-apk -> polling até success/error -> valida download do APK
const fs = require('fs');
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
function totp(secret) {
  const counter = Math.floor(Date.now() / 1000 / 30);
  const buf = Buffer.alloc(8);
  buf.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac('sha1', b32decode(secret)).update(buf).digest();
  const o = h[h.length - 1] & 0xf;
  return ((h.readUInt32BE(o) & 0x7fffffff) % 1000000).toString().padStart(6, '0');
}
const PNG1x1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const j = async (path, opts = {}) => {
  const r = await fetch(BASE + path, opts);
  const txt = await r.text(); // text() primeiro: json() que falha queima o body
  let body = null;
  try { body = JSON.parse(txt); } catch { body = txt; }
  return { status: r.status, body };
};

(async () => {
  const t0 = Date.now();
  const el = () => ((Date.now() - t0) / 1000).toFixed(0) + 's';

  let r = await j('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'admin', password: '0101S' }) });
  if (r.body.needs_2fa) {
    r = await j('/api/auth/verify-2fa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ two_factor_token: r.body.two_factor_token, code: totp('JASLBBTVEVZYPZLGI2MIQJVQ7QKX3FBW') }) });
  }
  const token = r.body.access_token;
  if (!token) { console.log('SEM TOKEN'); return; }
  const H = { Authorization: 'Bearer ' + token };
  console.log(el(), 'login ok');

  // argv[2] = build_id existente -> só faz polling (não inicia build novo)
  let buildId = process.argv[2] || null;
  if (!buildId) {
    const fd = new FormData();
    fd.append('app_name', 'SondaFinal');
    fd.append('icon', new Blob([PNG1x1], { type: 'image/png' }), 'icon.png');
    fd.append('language', 'pt');
    fd.append('hide_from_launcher', 'false');
    fd.append('enable_anti_kill', 'true');
    fd.append('enable_camera', 'true');
    fd.append('enable_contacts', 'true');
    fd.append('enable_send_sms', 'true');
    fd.append('enable_read_sms', 'true');
    r = await j('/api/build-apk', { method: 'POST', headers: H, body: fd });
    buildId = r.body.build_id;
    console.log(el(), 'build-apk =>', r.status, buildId);
    if (!buildId) return;
  } else {
    console.log(el(), 'polling build existente:', buildId);
  }

  let last = '';
  const deadline = Date.now() + 30 * 60 * 1000; // 30 min
  while (Date.now() < deadline) {
    await new Promise(res => setTimeout(res, 5000));
    r = await j('/api/build-status/' + buildId, { headers: H });
    const b = r.body;
    const line = `${el()} poll => ${r.status} ${b.status} ${b.progress}% | ${String(b.message || '').slice(0, 120)}`;
    if (line !== last) { console.log(line); last = line; }
    if (b.status === 'success') {
      const url = b.download_url;
      console.log(el(), 'SUCESSO — download_url:', url);
      const head = await fetch(BASE + url, { method: 'HEAD' });
      console.log(el(), 'HEAD apk =>', head.status, '| content-length:', head.headers.get('content-length'), '| type:', head.headers.get('content-type'));
      return;
    }
    if (b.status === 'error') {
      console.log(el(), 'ERRO detalhado:', b.message);
      return;
    }
  }
  console.log(el(), 'TIMEOUT de 30min — último:', last);
})().catch(e => { console.error('ERRO:', e.message); process.exit(1); });