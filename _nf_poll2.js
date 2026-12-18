// Poll dos builds f570b37 + verificação da rota /telegram no bundle servido
const fs = require('fs');
const T = fs.readFileSync(__dirname + '/_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T };
const OLD = { 'gangstar-cc': 'shy-color-6246', 'gangstar-bypass': 'last-festival-2230' };
const CC = 'https://cc7771--gangstar-cc--klnb722fkwmx.code.run';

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
  await new Promise(r => setTimeout(r, 40000));
  const html = await (await fetch(CC + '/')).text();
  const bundle = (html.match(/assets\/(index-[^"]+\.js)/) || [])[1];
  console.log('bundle servido:', bundle);
  const js = await (await fetch(CC + '/assets/' + bundle)).text();
  console.log('bundle tem rota telegram:', js.includes('"/telegram"') || js.includes('path:"/telegram"') || /telegram/.test(js));
  console.log('bundle tem porta admin master:', js.includes('ADMIN MASTER'));
})().catch(e => { console.error('ERRO', e.message); process.exit(1); });