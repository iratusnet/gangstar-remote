// Poll dos novos builds até concluir + rollout + curl final nos dois domínios
const fs = require('fs');
const T = fs.readFileSync(__dirname + '/_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T };
const OLD = { 'gangstar-cc': 'witty-teaching-6606', 'gangstar-bypass': 'mammoth-fairies-4248' };
const CC = 'https://cc7771--gangstar-cc--klnb722fkwmx.code.run';
const BYP = 'https://byp8088--gangstar-bypass--klnb722fkwmx.code.run';

(async () => {
  const deadline = Date.now() + 9 * 60 * 1000;
  let done = false;
  while (Date.now() < deadline) {
    let allDone = true;
    for (const s of ['gangstar-cc', 'gangstar-bypass']) {
      const j = await (await fetch(`https://api.northflank.com/v1/projects/default/services/${s}/build`, { headers: H })).json();
      const b = (j.data && j.data.builds) || [];
      const nb = b.find(x => x.id !== OLD[s]);
      if (!nb || !nb.concluded) allDone = false;
      else if (!nb.logged) { nb.logged = true; console.log(new Date().toISOString().slice(11, 19), s, nb.id, nb.status); }
    }
    if (allDone) { console.log('NOVOS BUILDS CONCLUIDOS'); done = true; break; }
    await new Promise(r => setTimeout(r, 20000));
  }
  if (!done) console.log('TIMEOUT do poll de builds');
  await new Promise(r => setTimeout(r, 45000));

  const cc = await (await fetch(CC + '/')).text();
  const m = cc.match(/__GANGSTAR_CONFIG__ = ([^;]+);/);
  console.log('CC config injetada:', m ? m[1] : '(nenhuma)');
  const me = await fetch(CC + '/api/auth/me');
  console.log('CC /api/auth/me =>', me.status);
  const byp = await fetch(BYP + '/login');
  console.log('BYP /login =>', byp.status);
})().catch(e => { console.error('ERRO', e.message); process.exit(1); });