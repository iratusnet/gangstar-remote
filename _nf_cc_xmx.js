// cc: in-process default + Xmx 256m (mata o OOM aos 11min) + redeploy
const fs = require('fs');
const T = fs.readFileSync('_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json' };
const B = 'https://api.northflank.com/v1/projects/default/services/combined/gangstar-cc';
(async () => {
  const p = await fetch(B, {
    method: 'PATCH', headers: H,
    body: JSON.stringify({
      runtimeEnvironment: {
        DATABASE_URL: 'sqlite:////app/gangstar_local.db',
        BYPASS_URL: 'https://byp8088--gangstar-bypass--klnb722fkwmx.code.run',
        SERVER_URL: 'https://cc7771--gangstar-cc--klnb722fkwmx.code.run',
        SERVER_WS_URL: 'wss://cc7771--gangstar-cc--klnb722fkwmx.code.run/ws',
        GANGSTAR_GRADLE_XMX: '-Xmx256m',
        GANGSTAR_NO_MINIFY: '1',
        GANGSTAR_INTERNAL_TOKEN: 'gangstar-bus-2026',
        GANGSTAR_USE_JOB_QUEUE: '0',
      },
    }),
  });
  console.log('PATCH cc env =>', p.status);
  const b = await fetch('https://api.northflank.com/v1/projects/default/services/gangstar-cc/build', { method: 'POST', headers: H, body: '{}' });
  const bj = await b.json();
  console.log('build =>', b.status, (bj.data || {}).id, (bj.data || {}).sha && bj.data.sha.slice(0, 7));
})();