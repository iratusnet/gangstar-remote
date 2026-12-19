// Força heartbeat+compact (grace=1, heart=2, compact=2), espera 150s, mostra logs, reverte.
const fs = require('fs');
const T = fs.readFileSync(__dirname + '/_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json' };
const BYP = 'https://byp8088--gangstar-bypass--klnb722fkwmx.code.run';
const CC = 'https://cc7771--gangstar-cc--klnb722fkwmx.code.run';
const base = { DATABASE_URL: 'sqlite:////app/gangstar_local.db', BYPASS_URL: BYP };

(async () => {
  const p1 = await fetch('https://api.northflank.com/v1/projects/default/services/combined/gangstar-cc', {
    method: 'PATCH', headers: H,
    body: JSON.stringify({ runtimeEnvironment: { ...base, WATCHDOG_GRACE_LOOPS: '1', WATCHDOG_HEARTBEAT_LOOPS: '2', WATCHDOG_COMPACT_LOOPS: '2' } })
  });
  console.log('patch forcado =>', p1.status);
  await new Promise(r => setTimeout(r, 150));
  const j = await (await fetch('https://api.northflank.com/v1/projects/default/services/gangstar-cc/logs?tail=300', { headers: H })).json();
  const lines = (j.data || []).map(l => l.log).filter(l => /WATCHDOG/.test(l));
  console.log('--- WATCHDOG (mais recentes primeiro) ---');
  lines.slice(0, 10).forEach(l => console.log('  ', l.slice(0, 120)));
  const p2 = await fetch('https://api.northflank.com/v1/projects/default/services/combined/gangstar-cc', {
    method: 'PATCH', headers: H, body: JSON.stringify({ runtimeEnvironment: base })
  });
  console.log('revert =>', p2.status);
  await new Promise(r => setTimeout(r, 75));
  const cc = await fetch(CC + '/');
  console.log('CC / =>', cc.status);
})().catch(e => { console.error('ERRO', e.message); process.exit(1); });