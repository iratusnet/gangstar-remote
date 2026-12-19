// Aplica liveness HTTP nos dois serviços + dispara build do commit atual
const fs = require('fs');
const { execSync } = require('child_process');
const T = fs.readFileSync(__dirname + '/_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json' };
const sha = execSync('git rev-parse HEAD').toString().trim();

const hc = (path, port) => [{
  protocol: 'HTTP', type: 'livenessProbe', path, port,
  initialDelaySeconds: 40, periodSeconds: 20, timeoutSeconds: 8, failureThreshold: 3
}];

(async () => {
  for (const [s, path, port] of [['gangstar-cc', '/health', 7771], ['gangstar-bypass', '/check-session', 8088]]) {
    const r = await fetch(`https://api.northflank.com/v1/projects/default/services/combined/${s}`, {
      method: 'PATCH', headers: H, body: JSON.stringify({ healthChecks: hc(path, port) })
    });
    const j = await r.json();
    console.log('PATCH hc', s, '=>', r.status, JSON.stringify((j.data && j.data.healthChecks) || j.error || '').slice(0, 120));
  }
  for (const s of ['gangstar-cc', 'gangstar-bypass']) {
    const r = await fetch(`https://api.northflank.com/v1/projects/default/services/${s}/build`, {
      method: 'POST', headers: H, body: JSON.stringify({ commitSha: sha })
    });
    const t = await r.text();
    console.log('BUILD', s, '=>', r.status, t.slice(0, 110).replace(/\n/g, ' '));
  }
})().catch(e => { console.error('ERRO', e.message); process.exit(1); });