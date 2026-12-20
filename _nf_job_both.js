// job baixa apk_builder.py E apk_job.py do raw (imagem velha não tem --no-daemon)
const fs = require('fs');
const T = fs.readFileSync('_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json' };
const B = 'https://api.northflank.com/v1/projects/default';
const RAW = 'https://raw.githubusercontent.com/iratusnet/gangstar-remote/main/oooooo/server';
const CMD = `sh -c "python -c \\"import urllib.request as u; u.urlretrieve('${RAW}/apk_builder.py','/app/apk_builder.py'); u.urlretrieve('${RAW}/apk_job.py','/app/apk_job.py')\\" && python /app/apk_job.py"`;
(async () => {
  const p = await fetch(B + '/jobs/gangstar-apk-builder', { method: 'PATCH', headers: H, body: JSON.stringify({ deployment: { docker: { configType: 'customCommand', customCommand: CMD } } }) });
  console.log('PATCH cmd duplo =>', p.status);
  const rs = await fetch(B + '/jobs/gangstar-apk-builder/runs?limit=2', { headers: H });
  const rj = await rs.json();
  for (const r of (rj.data && rj.data.runs) || []) {
    if (r.status === 'RUNNING' || r.status === 'TASK_STARTING') {
      const d = await fetch(B + '/jobs/gangstar-apk-builder/runs/' + r.id, { method: 'DELETE', headers: H });
      console.log('abort', r.id.slice(0, 8), d.status);
    }
  }
  await new Promise((r) => setTimeout(r, 15000));
  const t = await fetch(B + '/jobs/gangstar-apk-builder/runs', { method: 'POST', headers: H, body: '{}' });
  console.log('trigger =>', t.status, (await t.text()).slice(0, 100).replace(/\n/g, ' '));
})();