// Métricas do container cc (CPU/mem) + logs recentes
const fs = require('fs');
const T = fs.readFileSync(__dirname + '/_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T };
const B = 'https://api.northflank.com/v1/projects/default/services/gangstar-cc';
(async () => {
  for (const p of ['/metrics', '/containers']) {
    const r = await fetch(B + p, { headers: H });
    const t = await r.text();
    console.log(p, '=>', r.status, '|', t.slice(0, 800).replace(/\n/g, ' '));
  }
  const r2 = await fetch(B + '/logs?limit=30', { headers: H });
  const j2 = await r2.json();
  console.log('LOGS tail:');
  for (const l of (j2.data || []).slice(-15)) {
    console.log(' ', (l.ts || '').slice(11, 19), String(l.log || '').replace(/^\S+Z (stderr|stdout) F /, '').slice(0, 130));
  }
})().catch(e => console.error('ERRO:', e.message));