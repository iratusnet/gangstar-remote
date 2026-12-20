// dispara build do gangstar-bypass (webhook do NF está mudo) e police até deploy COMPLETED
const fs = require('fs');
const T = fs.readFileSync(__dirname + '/_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json' };
const SVC = 'https://api.northflank.com/v1/projects/default/services/gangstar-bypass';
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
(async () => {
  const r = await fetch(SVC + '/build', { method: 'POST', headers: H, body: '{}' });
  const t = await r.text();
  console.log('POST /build =>', r.status, t.slice(0, 200).replace(/\n/g, ' '));
  const dl = Date.now() + 12 * 60 * 1000;
  let last = '';
  while (Date.now() < dl) {
    await wait(20000);
    let st;
    try {
      const d = await (await fetch(SVC, { headers: H })).json();
      st = d.data && d.data.status;
    } catch (e) { console.log('poll: rede', e.message.slice(0, 40)); continue; }
    const line = `build=${st && st.build && st.build.status} deploy=${st && st.deployment && st.deployment.status}`;
    if (line !== last) { console.log(new Date().toISOString(), line); last = line; }
    if (st && st.build && st.build.status === 'SUCCESS' && st.deployment && st.deployment.status === 'COMPLETED') {
      const dep = await (await fetch(SVC + '/deployments?limit=1', { headers: H })).json();
      const d0 = dep.data && dep.data.deployments && dep.data.deployments[0];
      console.log('DEPLOY OK -> commit:', d0 && d0.commit && d0.commit.sha, '| ativo:', d0 && d0.active);
      return;
    }
    if (st && st.build && (st.build.status === 'FAILED' || st.build.status === 'ERROR')) { console.log('BUILD FALHOU'); return; }
  }
  console.log('TIMEOUT 12min');
})().catch((e) => { console.error('ERRO:', e.message); process.exit(1); });