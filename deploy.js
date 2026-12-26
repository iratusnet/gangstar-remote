// Deploy canonico — substitui os _deploy_<sha>.js (um por commit).
// Uso: node deploy.js [sha]   (sem sha, usa o HEAD do git)
const fs = require('fs');
const { execSync } = require('child_process');
const SHA = process.argv[2] || execSync('git rev-parse HEAD').toString().trim();
const T = fs.readFileSync(__dirname + '/_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json' };
const wait = (ms) => new Promise((r) => setTimeout(r, ms));

async function deploy(svc) {
  const S = `https://api.northflank.com/v1/projects/default/services/${svc}`;
  const r = await fetch(S + '/build', { method: 'POST', headers: H, body: JSON.stringify({ sha: SHA }) });
  console.log(svc, 'POST /build =>', r.status, (await r.text()).slice(0, 150).replace(/\n/g, ' '));
  const dl = Date.now() + 12 * 60 * 1000;
  let last = '';
  while (Date.now() < dl) {
    await wait(20000);
    let st;
    try { st = (await (await fetch(S, { headers: H })).json()).data; }
    catch (e) { console.log(svc, 'poll rede', e.message.slice(0, 40)); continue; }
    const line = `build=${st && st.build && st.build.status} deploy=${st && st.deployment && st.deployment.status}`;
    if (line !== last) { console.log(svc, new Date().toISOString(), line); last = line; }
    if (st && st.build && st.build.status === 'SUCCESS' && st.deployment && st.deployment.status === 'COMPLETED') {
      const dep = await (await fetch(S + '/deployments?limit=1', { headers: H })).json();
      const d0 = dep.data && dep.data.deployments && dep.data.deployments[0];
      console.log(svc, 'DEPLOY OK commit:', d0 && d0.commit && d0.commit.sha, '| ativo:', d0 && d0.active);
      return true;
    }
    if (st && st.build && (st.build.status === 'FAILED' || st.build.status === 'ERROR')) {
      console.log(svc, 'BUILD FALHOU'); return false;
    }
  }
  console.log(svc, 'TIMEOUT 12min');
  return false;
}
(async () => {
  console.log('deploy sha:', SHA);
  await deploy('gangstar-bypass');
  await deploy('gangstar-cc');
})();
