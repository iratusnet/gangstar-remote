// Poll builds 8c492ba + prova do watchdog nas logs do container cc
const fs = require('fs');
const T = fs.readFileSync(__dirname + '/_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T };
const OLD = { 'gangstar-cc': 'offbeat-firefly-2924', 'gangstar-bypass': 'dear-silk-1107' };
const CC = 'https://cc7771--gangstar-cc--klnb722fkwmx.code.run';
const BYP = 'https://byp8088--gangstar-bypass--klnb722fkwmx.code.run';

(async () => {
  const deadline = Date.now() + 9 * 60 * 1000;
  while (Date.now() < deadline) {
    let all = true;
    for (const s of ['gangstar-cc', 'gangstar-bypass']) {
      const j = await (await fetch(`https://api.northflank.com/v1/projects/default/services/${s}/build`, { headers: H })).json();
      const b = ((j.data && j.data.builds) || []).find(x => x.id !== OLD[s]);
      if (!b || !b.concluded) all = false;
      else console.log(new Date().toISOString().slice(11, 19), s, b.id, b.status);
    }
    if (all) { console.log('BUILDS OK'); break; }
    await new Promise(r => setTimeout(r, 20000));
  }
  await new Promise(r => setTimeout(r, 60000));

  const logs = await (await fetch('https://api.northflank.com/v1/projects/default/services/gangstar-cc/logs?tail=60', { headers: H })).json();
  const lines = (logs.data || []).map(l => l.log).filter(l => /WATCHDOG|Uvicorn|Application startup|main\.py/i.test(l));
  console.log('--- LOGS CC (watchdog/uvicorn) ---');
  lines.slice(-12).forEach(l => console.log('  ', l.slice(0, 150)));

  const cc = await fetch(CC + '/');
  const byp = await fetch(BYP + '/login');
  console.log('CC / =>', cc.status, '| BYP /login =>', byp.status);
})().catch(e => { console.error('ERRO', e.message); process.exit(1); });