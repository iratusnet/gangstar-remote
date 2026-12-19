// PUT runtimeEnvironment (SERVER_URL/WS pro domínio real + XMX do gradle) + compute pro build caber
const fs = require('fs');
const T = fs.readFileSync(__dirname + '/_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json' };
const B = 'https://api.northflank.com/v1/projects/default';
const CC = 'https://cc7771--gangstar-cc--klnb722fkwmx.code.run';

(async () => {
  const cc = (await (await fetch(B + '/services/gangstar-cc', { headers: H })).json()).data;
  cc.runtimeEnvironment = {
    DATABASE_URL: 'sqlite:////app/gangstar_local.db',
    BYPASS_URL: 'https://byp8088--gangstar-bypass--klnb722fkwmx.code.run',
    // C&C público — o APK gerado pelo Modo Rápido aponta o device pra cá (era a VPS morta via .env)
    SERVER_URL: CC,
    SERVER_WS_URL: CC.replace('https://', 'wss://') + '/ws',
    // Heap do gradle no contêiner (nf-compute-100 = 1vCPU/4GB; sobra p/ JVM+python)
    GANGSTAR_GRADLE_XMX: '-Xmx1536m'
  };
  cc.billing = Object.assign({}, cc.billing, { deploymentPlan: 'nf-compute-100' });
  delete cc.appId; delete cc.projectId;
  const r = await fetch(B + '/services/gangstar-cc', { method: 'PUT', headers: H, body: JSON.stringify(cc) });
  const t = await r.text();
  console.log('PUT cc =>', r.status, t.slice(0, 400).replace(/\n/g, ' '));
})().catch(e => { console.error('ERRO:', e.message); process.exit(1); });