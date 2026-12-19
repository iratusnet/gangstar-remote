// Containers (motivo de morte) + tail de logs do container atual
const fs = require('fs');
const T = fs.readFileSync(__dirname + '/_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T };
const B = 'https://api.northflank.com/v1/projects/default/services/gangstar-cc';
(async () => {
  const conts = (await (await fetch(B + '/containers', { headers: H })).json()).data.containers;
  console.log('CONTAINERS (mais novos primeiro):');
  for (const c of conts.slice(0, 4)) {
    console.log(' ', JSON.stringify(c).slice(0, 300));
  }
  const r = await fetch(B + '/logs?limit=80', { headers: H });
  const j = await r.json();
  const logs = (j.data || []).slice(-60);
  console.log('LOGS (últimas 60, container mais novo):');
  for (const l of logs) {
    const s = String(l.log || '').replace(/^\S+Z (stderr|stdout) F /, '');
    if (/terminated|entrypoint|WATCHDOG|OOM|oom|Killed|killed|GRADLE|gradle|BUILD|Exception|error/i.test(s)) {
      console.log(' ', (l.ts || '').slice(11, 19), s.slice(0, 150));
    }
  }
})().catch(e => console.error('ERRO:', e.message));