// Executa SQL dentro do container cc: as linhas de apk_builds sobrevivem?
const fs = require('fs');
const T = fs.readFileSync(__dirname + '/_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json' };
const B = 'https://api.northflank.com/v1/projects/default/services/gangstar-cc';
const PY = "python -c \"import sqlite3;c=sqlite3.connect('/app/gangstar_local.db');print(c.execute('SELECT build_id,status,progress,substr(coalesce(message,\\'\\'),1,60),created_at FROM apk_builds ORDER BY id DESC LIMIT 10').fetchall())\"";
(async () => {
  for (const [m, p] of [
    ['POST', B + '/containers/gangstar-cc-6f79b77f75-lcwv9/execute'],
    ['POST', B + '/execute'],
  ]) {
    const r = await fetch(p, { method: m, headers: H, body: JSON.stringify({ command: ['sh', '-c', PY], timeout: 30 }) });
    const t = await r.text();
    console.log(m, p.split('services/gangstar-cc')[1] || p, '=>', r.status, '|', t.slice(0, 700).replace(/\n/g, ' '));
    if (r.ok) break;
  }
})().catch(e => console.error('ERRO:', e.message));