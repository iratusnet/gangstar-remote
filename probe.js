// Probe canonico — substitui os _deploy_<sha>.js / _final_proof_*.js:
// um trigger, 409 anexa ao run vivo (GET runs, sem loop de POST 312s),
// um build, poll, logs do job. Uso: node probe.js [app_name]
// O dono unico do build (job_trigger.py) nao deve ser re-provado com loop:
// 409 = run vivo puxando a fila, nao "job indisponivel".
const fs = require('fs');
const BASE = 'https://cc7771--gangstar-cc--klnb722fkwmx.code.run';
const NF = 'https://api.northflank.com/v1/projects/default';
const APP = process.argv[2] || 'Probe';
const sleep = (ms) => new Promise(r => setTimeout(r, ms));
const t0 = Date.now();
const el = () => ((Date.now() - t0) / 1000).toFixed(0) + 's';

async function login() {
  const r = await fetch(BASE + '/api/auth/login', {
    method: 'POST', headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username: 'admin', password: '0101S' })
  });
  const d = await r.json().catch(() => ({}));
  return d.access_token || d.two_factor_token || d.token || d.accessToken || null;
}

(async () => {
  const T = fs.readFileSync(__dirname + '/_nf_token.txt', 'utf8').trim();
  const HNF = { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json' };

  // 1) Trigger UMA vez. 409 -> GET runs e anexa; nao espera 5 min com POST.
  console.log(el(), '--- job run trigger (single POST) ---');
  const r = await fetch(NF + '/jobs/gangstar-apk-builder/runs', { method: 'POST', headers: HNF, body: JSON.stringify({}) });
  console.log(el(), 'POST runs =>', r.status, (await r.text()).slice(0, 200).replace(/\n/g, ' '));
  if (r.status === 409) {
    const runs = await fetch(NF + '/jobs/gangstar-apk-builder/runs', { headers: HNF }).then(x => x.text()).catch(e => 'GET runs ERR ' + e.message);
    console.log(el(), '409 -> run vivo, anexando (GET runs):', String(runs).slice(0, 300).replace(/\n/g, ' '));
  }

  // 2) Um build so.
  let token = await login();
  if (!token) { console.log('NO TOKEN - abort'); return; }
  let H = { Authorization: 'Bearer ' + token };
  const fd = new FormData();
  fd.append('app_name', APP);
  fd.append('language', 'pt');
  const br = await fetch(BASE + '/api/build-apk', { method: 'POST', headers: H, body: fd });
  const bd = await br.json().catch(() => ({}));
  console.log(el(), 'build-apk =>', br.status, JSON.stringify(bd).slice(0, 400));
  const buildId = bd.build_id || bd.id;
  if (!buildId) { console.log('NO build_id'); return; }

  // 3) Poll ate terminal.
  let final = null, lastPct = -999, lastStatus = '', lastMsg = '';
  const deadline = Date.now() + 15 * 60 * 1000;
  while (Date.now() < deadline) {
    await sleep(8000);
    let resp = await fetch(BASE + '/api/build-status/' + buildId, { headers: H });
    if (resp.status === 401) {
      const nt = await login();
      if (nt) { H = { Authorization: 'Bearer ' + nt }; resp = await fetch(BASE + '/api/build-status/' + buildId, { headers: H }); }
    }
    const d = await resp.json().catch(() => ({}));
    if (d.progress !== lastPct || d.status !== lastStatus || String(d.message) !== lastMsg || resp.status !== 200) {
      console.log(el(), 'poll http=' + resp.status, 'progress=' + d.progress, 'status=' + d.status, '|', String(d.message || '').slice(0, 200));
      lastPct = d.progress; lastStatus = d.status; lastMsg = String(d.message || '');
    }
    if (d.progress >= 100 || ['success', 'completed', 'done', 'error', 'failed', 'failure'].includes(String(d.status || '').toLowerCase())) {
      final = d; console.log(el(), 'TERMINOU ->', JSON.stringify(d).slice(0, 500)); break;
    }
  }
  if (!final) console.log(el(), 'POLL TIMEOUT 15min');

  // 4) Logs do job: texto completo, nao so a 1a linha JSON (bug do proof antigo).
  console.log(el(), '--- job logs ---');
  try {
    const lr = await fetch(NF + '/jobs/gangstar-apk-builder/logs?limit=250', { headers: HNF });
    const txt = await lr.text();
    let logText = txt;
    try {
      const j = JSON.parse(txt);
      const arr = (j.data && (j.data.logs || j.data.items || j.data.entries)) || j.logs || j.data || [];
      if (Array.isArray(arr)) logText = arr.map(e => typeof e === 'string' ? e : (e.log || JSON.stringify(e))).join('\n');
    } catch {}
    console.log(el(), 'GET logs =>', lr.status, 'len=', logText.length);
    console.log('contains "retry online":', /retry online/i.test(logText));
    console.log('contains "[GRADLE]" (decisao offline/online):', /\[GRADLE\]/i.test(logText));
    console.log('contains "com.android.application 8.2.0":', /com\.android\.application.*8\.2\.0|8\.2\.0.*com\.android\.application/i.test(logText));
    for (const l of logText.split(/\r?\n/).slice(-40)) console.log(l.slice(0, 220));
  } catch (e) { console.log(el(), 'logs ERR', e.message); }

  console.log('=== FINAL REPORT ===');
  console.log('build_id:', buildId);
  console.log('final status:', final ? final.status + ' progress=' + final.progress : 'timeout/no-final');
  console.log('time-to-finish:', ((Date.now() - t0) / 1000).toFixed(0) + 's');
  console.log('message:', String((final && final.message) || '').slice(0, 300));
})().catch(e => { console.error('FATAL', e); process.exit(1); });
