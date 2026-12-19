// e2e final: deploy cc 6dc1808 -> job build novo -> run do job -> POST build -> polling -> HEAD download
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
const j = async (path, opts = {}) => {
  const r = await fetch(BASE + path, opts);
  const txt = await r.text();
  let body = null;
  try { body = JSON.parse(txt); } catch { body = txt; }
  return { status: r.status, body };
};
const nfc = async (path, opts = {}) => {
  const r = await fetch(B + path, { ...NF, ...opts, headers: { ...NF, ...(opts.headers || {}) } });
  const txt = await r.text();
  let body = null;
  try { body = JSON.parse(txt); } catch { body = txt; }
  return { status: r.status, body };
};

(async () => {
  // 1) cc deploy do 6dc1808
  for (let i = 0; i < 20; i++) {
    const { body } = await nfc('/services/gangstar-cc/deployments?limit=1');
    const arr = (body.data && (body.data.deployments || body.data.items)) || [];
    const x = arr[0] || {};
    const sha = (x.commit && x.commit.sha || '').slice(0, 7);
    console.log(el(), 'cc deploy', sha);
    if (sha === '6dc1808') break;
    await wait(45000);
  }
  // 2) job build do 6dc1808 (só loga; o CI do job builda sozinho no push)
  {
    const { body } = await nfc('/jobs/gangstar-apk-builder/builds?limit=3');
    const arr = (body.data && (body.data.builds || body.data.items)) || (Array.isArray(body.data) ? body.data : []);
    console.log(el(), 'job builds:', arr.map((b) => ((b.commitSha || b.sha || '').slice(0, 7) + ':' + b.status)).join(',') || '(route sem lista — seguindo sem gate)');
  }
  // 3) liga o run do job
  const tr = await nfc('/jobs/gangstar-apk-builder/runs', { method: 'POST', body: '{}' });
  console.log(el(), 'trigger run =>', tr.status, JSON.stringify(tr.body).slice(0, 140));
  // 4) login
  let r = await j('/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'admin', password: '0101S' }) });
  if (r.body && r.body.needs_2fa) {
    r = await j('/api/auth/verify-2fa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ two_factor_token: r.body.two_factor_token, code: totp('JASLBBTVEVZYPZLGI2MIQJVQ7QKX3FBW') }) });
  }
  const token = r.body && r.body.access_token;
  if (!token) { console.log(el(), 'SEM TOKEN'); return; }
  const H = { Authorization: 'Bearer ' + token };
  // 5) POST build novo
  const fd = new FormData();
  fd.append('app_name', 'SondaJobFinal');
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
  // 6) polling até success/error (35min)
  const deadline = Date.now() + 35 * 60 * 1000;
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