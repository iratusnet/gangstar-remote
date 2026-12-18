// PUT do runtimeEnvironment (BYPASS_URL real) + poll de builds/deployments até rodar
const fs = require('fs');
const T = fs.readFileSync(__dirname + '/_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json' };
const B = 'https://api.northflank.com/v1/projects/default';
const BYP = 'https://byp8088--gangstar-bypass--klnb722fkwmx.code.run';

const get = async (p) => (await fetch(B + p, { headers: H })).json();

(async () => {
  // 1. PUT do cc com runtimeEnvironment corrigido (pega o corpo atual, troca a env, devolve)
  const cc = (await get('/services/gangstar-cc')).data;
  cc.runtimeEnvironment = {
    DATABASE_URL: 'sqlite:////app/db/gangstar_local.db',
    BYPASS_URL: BYP
  };
  delete cc.appId; delete cc.projectId;
  const r = await fetch(B + '/services/gangstar-cc', { method: 'PUT', headers: H, body: JSON.stringify(cc) });
  const t = await r.text();
  console.log('PUT cc =>', r.status, t.slice(0, 300).replace(/\n/g, ' '));

  // 2. poll: builds + deployments dos dois serviços
  const seen = new Set();
  const deadline = Date.now() + 8 * 60 * 1000;
  while (Date.now() < deadline) {
    let allRunning = true;
    for (const s of ['gangstar-cc', 'gangstar-bypass']) {
      const builds = (await get(`/services/${s}/build`)).data?.builds || [];
      const deps = (await get(`/services/${s}/deployments`)).data?.deployments || [];
      const b = builds[0];
      const d = deps[deps.length - 1];
      const key = s + '|' + (b && b.id) + (b && b.status) + '|' + (d && d.id) + (d && d.status);
      if (!seen.has(key)) {
        seen.add(key);
        console.log(new Date().toISOString().slice(11, 19), s, '| build:', b ? `${b.id} ${b.status}` : '-', '| deploy:', d ? `${d.id} ${d.status}` : '-');
      }
      if (!d || (d.status !== 'RUNNING' && d.status !== 'running')) allRunning = false;
    }
    if (allRunning) { console.log('AMBOS RUNNING'); break; }
    await new Promise(res => setTimeout(res, 20000));
  }
})().catch(e => { console.error('ERRO:', e.message); process.exit(1); });