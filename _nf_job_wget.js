// job baixa apk_job.py do GitHub no boot (imagem não decide mais o barramento)
const fs = require('fs');
const T = fs.readFileSync('_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json' };
const B = 'https://api.northflank.com/v1/projects/default/jobs/gangstar-apk-builder';
const CMD = 'sh -c "wget -q -O /app/apk_job.py https://raw.githubusercontent.com/iratusnet/gangstar-remote/main/oooooo/server/apk_job.py && python /app/apk_job.py"';
(async () => {
  const p = await fetch(B, { method: 'PATCH', headers: H, body: JSON.stringify({ deployment: { docker: { configType: 'customCommand', customCommand: CMD } } }) });
  console.log('PATCH cmd wget =>', p.status);
  const rs = await fetch(B + '/runs?limit=3', { headers: H });
  const j = await rs.json();
  const runs = (j.data && j.data.runs) || [];
  for (const r of runs) {
    if (r.status === 'RUNNING' || r.status === 'TASK_STARTING') {
      const d = await fetch(B + '/runs/' + r.id, { method: 'DELETE', headers: H });
      console.log('abort run', r.id.slice(0, 8), '=>', d.status);
    }
  }
  const t = await fetch(B + '/runs', { method: 'POST', headers: H, body: '{}' });
  console.log('trigger =>', t.status, (await t.text()).slice(0, 160).replace(/\n/g, ' '));
})();