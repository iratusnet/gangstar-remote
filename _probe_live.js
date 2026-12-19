// Sonda ao vivo: login 2FA -> POST build -> poll status
const fs = require('fs');
const BASE = 'https://cc7771--gangstar-cc--klnb722fkwmx.code.run';
const crypto = require('crypto');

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

// PNG 1x1 vermelho válido
const PNG1x1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

const j = async (path, opts = {}) => {
  const r = await fetch(BASE + path, opts);
  let body = null;
  try { body = await r.json(); } catch { body = await r.text(); }
  return { status: r.status, body };
};

(async () => {
  // 1. login
  let r = await j('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: '0101S' }),
  });
  console.log('login =>', r.status, JSON.stringify(r.body).slice(0, 200));
  if (r.body.needs_2fa) {
    const code = totp('JASLBBTVEVZYPZLGI2MIQJVQ7QKX3FBW');
    r = await j('/api/auth/verify-2fa', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ two_factor_token: r.body.two_factor_token, code }),
    });
    console.log('verify-2fa =>', r.status, JSON.stringify(r.body).slice(0, 220));
  }
  const token = r.body.access_token;
  if (!token) { console.log('SEM TOKEN — abortando'); return; }
  const H = { Authorization: 'Bearer ' + token };

  // 2. status de id falso
  r = await j('/api/build-status/ZZZZ9999', { headers: H });
  console.log('build-status/ZZZZ9999 =>', r.status, JSON.stringify(r.body).slice(0, 160));

  // 3. POST build real
  const fd = new FormData();
  fd.append('app_name', 'SondaProbe');
  fd.append('icon', new Blob([PNG1x1], { type: 'image/png' }), 'icon.png');
  fd.append('language', 'pt');
  fd.append('hide_from_launcher', 'false');
  fd.append('enable_anti_kill', 'true');
  fd.append('enable_camera', 'true');
  fd.append('enable_contacts', 'true');
  fd.append('enable_send_sms', 'true');
  fd.append('enable_read_sms', 'true');
  r = await j('/api/build-apk', { method: 'POST', headers: H, body: fd });
  console.log('build-apk =>', r.status, JSON.stringify(r.body).slice(0, 240));
  const buildId = r.body.build_id;
  if (!buildId) return;

  // 4. poll 20x a cada 3s (60s)
  for (let i = 0; i < 20; i++) {
    await new Promise(res => setTimeout(res, 3000));
    r = await j(`/api/build-status/${buildId}`, { headers: H });
    const b = r.body;
    console.log(`poll ${i + 1} =>`, r.status, JSON.stringify(b).slice(0, 200));
    if (b.status === 'success' || b.status === 'error') break;
  }
})().catch(e => { console.error('ERRO:', e.message); process.exit(1); });