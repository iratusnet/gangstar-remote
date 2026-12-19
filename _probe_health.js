// healthChecks do serviço + eventos de infra (quem mata o container?)
const fs = require('fs');
const T = fs.readFileSync(__dirname + '/_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T };
const B = 'https://api.northflank.com/v1/projects/default/services/gangstar-cc';
(async () => {
  const s = (await (await fetch(B, { headers: H })).json()).data;
  console.log('healthChecks:', JSON.stringify(s.healthChecks, null, 1));
  for (const p of ['/infrastructure-events', '/instance-health']) {
    try {
      const r = await fetch(B + p, { headers: H });
      const t = await r.text();
      console.log(p, '=>', r.status, '|', t.slice(0, 600).replace(/\n/g, ' '));
    } catch (e) { console.log(p, 'ERRO', e.message); }
  }
})().catch(e => console.error('ERRO:', e.message));