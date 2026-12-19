// Força heartbeat/compact e espera 4 min (drain atrasado) antes de ler. Não reverte.
const fs = require('fs');
const T = fs.readFileSync(__dirname + '/_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json' };
const BYP = 'https://byp8088--gangstar-bypass--klnb722fkwmx.code.run';
const base = { DATABASE_URL: 'sqlite:////app/gangstar_local.db', BYPASS_URL: BYP };

(async () => {
  const p1 = await fetch('https://api.northflank.com/v1/projects/default/services/combined/gangstar-cc', {
    method: 'PATCH', headers: H,
    body: JSON.stringify({ runtimeEnvironment: { ...base, WATCHDOG_GRACE_LOOPS: '1', WATCHDOG_HEARTBEAT_LOOPS: '2', WATCHDOG_COMPACT_LOOPS: '2' } })
  });
  console.log('patch forcado =>', p1.status, new Date().toISOString().slice(11, 19));
  await new Promise(r => setTimeout(r, 240));
  const j = await (await fetch('https://api.northflank.com/v1/projects/default/services/gangstar-cc/logs?tail=400', { headers: H })).json();
  const lines = (j.data || []).filter(l => /WATCHDOG/.test(l.log || ''));
  console.log('--- WATCHDOG (recentes primeiro, com container) ---');
  lines.slice(0, 16).forEach(l => console.log('  ', (l.containerId || '').slice(-6), (l.ts || '').slice(11, 19), (l.log || '').slice(0, 100)));
})().catch(e => { console.error('ERRO', e.message); process.exit(1); });