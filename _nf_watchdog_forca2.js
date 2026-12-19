// Força heartbeat + compactação periódica visíveis: grace=1, heart=2, compact=2 (30s cada)
const fs = require('fs');
const T = fs.readFileSync(__dirname + '/_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json' };
const BYP = 'https://byp8088--gangstar-bypass--klnb722fkwmx.code.run';
const CC = 'https://cc7771--gangstar-cc--klnb722fkwmx.code.run';
const base = { DATABASE_URL: 'sqlite:////app/gangstar_local.db', BYPASS_URL: BYP };

async function patchEnv(env) {
  const r = await fetch('https://api.northflank.com/v1/projects/default/services/combined/gangstar-cc', {
    method: 'PATCH', headers: H, body: JSON.stringify({ runtimeEnvironment: env })
  });
  console.log('PATCH env =>', r.status, Object.keys(env).join(','));
}

const FILTER = /WATCHDOG|heartbeat|Compacta|VACUUM|checkpoint|WAL|Tamanho|otimiza/i;

async function logs(tag) {
  const j = await (await fetch('https://api.northflank.com/v1/projects/default/services/gangstar-cc/logs?tail=200', { headers: H })).json();
  const lines = (j.data || []).map(l => l.log).filter(l => FILTER.test(l));
  console.log(`--- ${tag} ---`);
  lines.slice(0, 12).forEach(l => console.log('  ', l.slice(0, 130)));
}

(async () => {
  await patchEnv({ ...base, WATCHDOG_GRACE_LOOPS: '1', WATCHDOG_HEARTBEAT_LOOPS: '2', WATCHDOG_COMPACT_LOOPS: '2' });
  await new Promise(r => setTimeout(r, 100));
  await logs('FORÇA: heartbeat+compact a cada 30s');
  await patchEnv(base);
  await new Promise(r => setTimeout(r, 75));
  const cc = await fetch(CC + '/');
  console.log('CC / (defaults restaurados) =>', cc.status);
})().catch(e => { console.error('ERRO', e.message); process.exit(1); });