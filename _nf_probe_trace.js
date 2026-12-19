const fs = require('fs');
const T = fs.readFileSync(__dirname + '/_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T };
(async () => {
  const j = await (await fetch('https://api.northflank.com/v1/projects/default/services/gangstar-cc/logs?tail=160', { headers: H })).json();
  const lines = (j.data || []).slice().reverse();
  const i = lines.findIndex((l) => /File .\/app\//.test(l.log || ''));
  console.log(lines.slice(Math.max(0, i - 6), i + 10).map((l) => (l.ts || '').slice(11, 19) + ' ' + (l.log || '').slice(0, 170)).join('\n'));
})();