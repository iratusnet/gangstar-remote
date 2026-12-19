// job: baixa apk_job.py com python urllib (slim não tem wget); cc: USE_JOB_QUEUE=1
const fs = require('fs');
const T = fs.readFileSync('_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json' };
const B = 'https://api.northflank.com/v1/projects/default';
const RAW = 'https://raw.githubusercontent.com/iratusnet/gangstar-remote/main/oooooo/server/apk_job.py';
const CMD = `sh -c "python -c \\"import urllib.request as u; u.urlretrieve('${RAW}','/app/apk_job.py')\\" && python /app/apk_job.py"`;
(async () => {
  const p = await fetch(B + '/jobs/gangstar-apk-builder', { method: 'PATCH', headers: H, body: JSON.stringify({ deployment: { docker: { configType: 'customCommand', customCommand: CMD } } }) });
  console.log('PATCH job cmd urllib =>', p.status);
  const c = await fetch(B + '/services/combined/gangstar-cc', {
    method: 'PATCH', headers: H,
    body: JSON.stringify({
      runtimeEnvironment: {
        DATABASE_URL: 'sqlite:////app/volume/gangstar_local.db',
        BYPASS_URL: 'https://byp8088--gangstar-bypass--klnb722fkwmx.code.run',
        SERVER_URL: 'https://cc7771--gangstar-cc--klnb722fkwmx.code.run',
        SERVER_WS_URL: 'wss://cc7771--gangstar-cc--klnb722fkwmx.code.run/ws',
        GANGSTAR_GRADLE_XMX: '-Xmx384m',
        GANGSTAR_NO_MINIFY: '1',
        GANGSTAR_INTERNAL_TOKEN: 'gangstar-bus-2026',
        GANGSTAR_USE_JOB_QUEUE: '1',
      },
    }),
  });
  console.log('PATCH cc env USE_JOB_QUEUE=1 =>', c.status);
  const rs = await fetch(B + '/jobs/gangstar-apk-builder/runs?limit=4', { headers: H });
  const rj = await rs.json();
  for (const r of (rj.data && rj.data.runs) || []) {
    if (r.status === 'RUNNING' || r.status === 'TASK_STARTING') {
      const d = await fetch(B + '/jobs/gangstar-apk-builder/runs/' + r.id, { method: 'DELETE', headers: H });
      console.log('abort', r.id.slice(0, 8), '=>', d.status);
    }
  }
  const b = await fetch(B + '/services/gangstar-cc/build', { method: 'POST', headers: H, body: '{}' });
  const bj = await b.json();
  console.log('cc build =>', b.status, (bj.data || {}).id);
})();