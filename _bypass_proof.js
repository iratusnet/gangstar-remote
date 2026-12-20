// Prova de fogo do Motor Bypass — matriz de configs, ponta a ponta, local.
// Pra cada config: auto-login (/painel?user=&role=) → POST /upload → poll /status
// → GET /download → valida APK (magic PK) → confere o PRUNE (artefatos de trabalho
// removidos, só o APK final sobrevive em outputs/). Fetch com retry (blip de
// conexão não derruba a corrida toda).
// Uso: node _bypass_proof.js [caminho-do-apk-entrada]
// Env: BYPASS_URL (default http://localhost:8088) | PROOF_ONLY=<label> roda só 1 config
const fs = require('fs');
const path = require('path');
const BASE = process.env.BYPASS_URL || 'http://localhost:8088';
const LOCAL = BASE.includes('localhost');
const APK_IN = path.resolve(process.argv[2] || 'oooooo/server/downloads/google-play-services.apk');
const OUTDIR = path.join(process.env.TEMP || '.', 'opencode');
const BYPASS = 'oooooo/server/projeto_bypass';

const CONFIGS = [
  { label: 'default',      cfg: '{}' },
  { label: 'perm-battery', cfg: '{"permission_type":"battery"}' },
  { label: 'perm-none',    cfg: '{"permission_type":"none"}' },
  { label: 'perm-vpn',     cfg: '{"permission_type":"vpn"}' },
  { label: 'junk',         cfg: '{"junk_bloating":true}' },
  { label: 'webrtc',       cfg: '{"webrtc_enabled":true,"webrtc_camera":true,"webrtc_microphone":true}' },
  { label: 'playstore',    cfg: '{"interface_style":"playstore"}' },
];

const cookieOf = (res) => {
  const sc = (res.headers.getSetCookie ? res.headers.getSetCookie() : [res.headers.get('set-cookie')]) || [];
  return sc.filter(Boolean).map((c) => c.split(';')[0]).join('; ');
};

async function jfetch(url, opts, tries = 4) {
  let last;
  for (let i = 0; i < tries; i++) {
    try { return await fetch(url, opts); } catch (e) { last = e; await new Promise((r) => setTimeout(r, 700)); }
  }
  throw last;
}

async function runOne(label, cfg) {
  const r0 = await jfetch(BASE + '/painel?user=admin&role=admin', { redirect: 'manual' });
  const cookie = cookieOf(r0);
  const buf = fs.readFileSync(APK_IN);
  const fd = new FormData();
  fd.append('file', new Blob([buf], { type: 'application/vnd.android.package-archive' }), 'google-play-services.apk');
  fd.append('app_name', 'Proof ' + label);
  fd.append('interface_config', cfg);
  const r1 = await jfetch(BASE + '/upload', { method: 'POST', headers: { Cookie: cookie }, body: fd });
  const j1 = await r1.json().catch(() => ({}));
  if (!j1.build_id) { console.log('x', label.padEnd(13), '| UPLOAD FAIL', JSON.stringify(j1).slice(0, 120)); return { label, ok: false }; }
  const bid = j1.build_id;
  const deadline = Date.now() + 5 * 60 * 1000;
  let st = {};
  while (Date.now() < deadline) {
    const r2 = await jfetch(BASE + '/status/' + bid, { headers: { Cookie: cookie } });
    st = await r2.json().catch(() => ({}));
    if ((st.progress === 100 && st.output_file) || st.error) break;
    await new Promise((r) => setTimeout(r, 3000));
  }
  const r3 = await jfetch(BASE + '/download/' + bid, { headers: { Cookie: cookie } });
  let size = 0, magic = '';
  if (r3.status === 200) {
    const ab = await r3.arrayBuffer();
    size = ab.byteLength;
    magic = Buffer.from(ab.slice(0, 2)).toString('ascii');
    fs.writeFileSync(path.join(OUTDIR, 'bypass_proof_' + label + '.apk'), Buffer.from(ab));
  }
  // PRUNE: artefatos de trabalho têm que ter sumido; só o APK final sobrevive.
  // (O prune roda ANTES do status 100, então aqui já está estável.)
  // Só checa o disco local — em produção os artefatos vivem no servidor.
  let pruned = true, finalExists = true;
  if (LOCAL) {
    const up = path.join(BYPASS, 'uploads');
    const out = path.join(BYPASS, 'outputs');
    pruned = !fs.existsSync(path.join(up, bid + '_dropper'))
      && !fs.existsSync(path.join(up, bid + '_extracted'))
      && !fs.existsSync(path.join(up, bid + '_orig.apk'))
      && !fs.existsSync(path.join(out, bid + '_unsigned.apk'))
      && !fs.existsSync(path.join(out, bid));
    finalExists = fs.readdirSync(out).some((f) => f.includes(bid) && f.endsWith('.apk'));
  }
  const ok = st.progress === 100 && r3.status === 200 && magic === 'PK' && pruned && finalExists;
  console.log((ok ? '✓' : '✗'), label.padEnd(13), '|', String(st.status || '?').padEnd(10), (st.progress || 0) + '%',
    '| dl', r3.status, (size / 1048576).toFixed(2) + 'MB', magic,
    '| prune', pruned ? 'ok' : 'LEAK', '| final', finalExists ? 'ok' : 'GONE');
  return { label, ok, bid, size };
}

(async () => {
  fs.mkdirSync(OUTDIR, { recursive: true });
  const results = [];
  const ONLY = process.env.PROOF_ONLY;
  const CFGS = ONLY ? CONFIGS.filter((c) => c.label === ONLY) : CONFIGS;
  for (const c of CFGS) results.push(await runOne(c.label, c.cfg));
  const pass = results.filter((r) => r.ok).length;
  console.log('\n=== ' + pass + '/' + results.length + ' configs OK ===');
  process.exit(pass === results.length ? 0 : 1);
})().catch((e) => { console.error('ERRO:', e.message); process.exit(1); });