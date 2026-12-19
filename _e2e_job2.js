// sonda 2: build manual do job (webhook morto) -> run novo -> POST build -> poll
const crypto = require('crypto');
const fs = require('fs');
const T = fs.readFileSync('_nf_token.txt', 'utf8').trim();
const NF = { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json' };
const B = 'https://api.northflank.com/v1/projects/default';
const BASE = 'https://cc7771--gangstar-cc--klnb722fkwmx.code.run';
const PNG1x1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const el0 = Date.now();
const el = () => ((Date.now() - el0) / 1000).toFixed(0) + 's';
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
const nfc = async (path, opts = {}) => {
  const r = await fetch(B + path, { ...NF, ...opts, headers: { ...NF, ...(opts.headers || {}) } });
  const txt = await r.text();
  let body = null;
  try { body = JSON.parse(txt); } catch { body = txt; }
  return { status: r.status, body };
};
const j = async (path, opts = {}) => {
  const r = await fetch(BASE + path, opts);
  const txt = await r.text();
  let body = null;
  try { body = JSON.parse(txt); } catch { body = txt; }
  return { status: r.status, body };
};

(async () => {
  // 1) build manual do job (garante imagem nova com apk_job.py pull-loop)
  const jb = await nfc('/jobs/gangstar-apk-builder/build', { method: 'POST', body: '{}' });
  console.log(el(), 'job build =>', jb.status, JSON.stringify(jb.body).slice(0, 160));
  await wait(360000); // 6min de build provável
  // 2) run novo (pega a imagem mais recente buildada)
  const tr = await nfc('/jobs/gangstar-apk-builder/runs', { method: 'POST', body: '{}' });
  console.log(el(), 'trigger run =>', tr.status, JSON.stringify(tr.body && tr.body.data && tr.body.data.id).slice(0, 60));
  // 3) login
  let r = await j('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'admin', password: '0101S' }) });
  for (let a = 0; a < 8 && !(r.body && r.body.access_token); a++) {
    if (r.body && r.body.needs_2fa) {
      r = await j('/api/auth/verify-2fa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ two_factor_token: r.body.two_factor_token, code: totp('JASLBBTVEVZYPZLGI2MIQJVQ7QKX3FBW') }) });
    } else {
      await wait(8000);
      r = await j('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'admin', password: '0101S' }) });
    }
  }
  const token = r.body && r.body.access_token;
  if (!token) { console.log(el(), 'SEM TOKEN'); return; }
  const H = { Authorization: 'Bearer ' + token };
  // 4) POST build novo
  const fd = new FormData();
  fd.append('app_name', 'SondaJob2');
  fd.append('icon', new Blob([PNG1x1], { type: 'image/png' }), 'icon.png');
  fd.append('language', 'pt');
  fd.append('hide_from_launcher', 'false');
  fd.append('enable_anti_kill', 'true');
  fd.append('enable_camera', 'true');
  fd.append('enable_contacts', 'true');
  fd.append('enable_send_sms', 'true');
  fd.append('enable_read_sms', 'true');
  const pb = await j('/api/build-apk', { method: 'POST', headers: H, body: fd });
  const bid = pb.body && pb.body.build_id;
  console.log(el(), 'build-apk =>', bid, pb.status);
  if (!bid) return;
  // 5) polling 20min
  const deadline = Date.now() + 20 * 60 * 1000;
  let last = '';
  while (Date.now() < deadline) {
    await wait(6000);
    const s = await j('/api/build-status/' + bid, { headers: H });
    const b = s.body || {};
    const line = `${el()} poll => ${s.status} ${b.status} ${b.progress}% | ${String(b.message || '').slice(0, 90)}`;
    if (line !== last) { console.log(line); last = line; }
    if (b.status === 'success') {
      console.log(el(), 'SUCESSO — download_url:', b.download_url);
      const head = await fetch(BASE + b.download_url, { method: 'HEAD' });
      console.log(el(), 'HEAD apk =>', head.status, '| len:', head.headers.get('content-length'), '| type:', head.headers.get('content-type'));
      return;
    }
    if (b.status === 'error') { console.log(el(), 'ERRO:', b.message); return; }
  }
  console.log(el(), 'TIMEOUT');
})().catch((e) => { console.error('ERRO:', e.message); process.exit(1); });