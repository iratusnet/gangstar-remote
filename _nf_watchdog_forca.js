// Força os caminhos não observados do watchdog via env knobs:
//  stage1: heartbeat+compact a cada 4 loops (60s)  -> espera 150s
//  stage2: DATABASE_URL ruim -> main.py em crash loop -> supervisor + watchdog na porta fechada
//  stage3: revert -> recuperação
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

async function logs(tag) {
  await new Promise(r => setTimeout(r, 0));
  const j = await (await fetch('https://api.northflank.com/v1/projects/default/services/gangstar-cc/logs?tail=200', { headers: H })).json();
  const lines = (j.data || []).map(l => l.log)
    .filter(l => /WATCHDOG|heartbeat|Compacta|OperationalError|unable to open|Traceback|startup complete|Uvicorn/i.test(l));
  console.log(`--- ${tag} (mais recentes primeiro) ---`);
  lines.slice(0, 10).forEach(l => console.log('  ', l.slice(0, 130)));
}

const sleep = (s) => new Promise(r => setTimeout(r, s * 1000));

(async () => {
  await patchEnv({ ...base, WATCHDOG_HEARTBEAT_LOOPS: '4', WATCHDOG_COMPACT_LOOPS: '4' });
  await sleep(150);
  await logs('STAGE 1: heartbeat+compact a cada 60s');

  await patchEnv({ ...base, WATCHDOG_HEARTBEAT_LOOPS: '4', WATCHDOG_COMPACT_LOOPS: '4', DATABASE_URL: 'sqlite:////app/nao_existe/x.db' });
  await sleep(80);
  await logs('STAGE 2: crash loop (db ruim)');

  await patchEnv(base);
  await sleep(100);
  await logs('STAGE 3: recuperado');
  const cc = await fetch(CC + '/');
  console.log('CC / =>', cc.status);
})().catch(e => { console.error('ERRO', e.message); process.exit(1); });