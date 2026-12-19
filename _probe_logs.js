// Tail das logs do container gangstar-cc (runtime)
const fs = require('fs');
const T = fs.readFileSync(__dirname + '/_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T };
(async () => {
  const r = await fetch('https://api.northflank.com/v1/projects/default/services/gangstar-cc/logs?limit=120', { headers: H });
  const j = await r.json();
  const logs = (j.data || []).slice().reverse(); // API pode vir do mais novo p/ o velho
  for (const l of logs.slice(-90)) {
    console.log((l.ts || '').slice(11, 19), String(l.log || '').replace(/^\S+Z (stderr|stdout) F /, '').slice(0, 160));
  }
})().catch(e => console.error('ERRO:', e.message));