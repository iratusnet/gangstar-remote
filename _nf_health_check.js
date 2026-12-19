// Liveness mais tolerante: /health sob gradle a 0.2 vCPU precisa de folga
const fs = require('fs');
const T = fs.readFileSync(__dirname + '/_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json' };
const B = 'https://api.northflank.com/v1/projects/default/services/combined/gangstar-cc';
(async () => {
  const r = await fetch(B, {
    method: 'PATCH',
    headers: H,
    body: JSON.stringify({
      healthChecks: [{
        protocol: 'HTTP',
        type: 'livenessProbe',
        port: 7771,
        path: '/health',
        initialDelaySeconds: 40,
        periodSeconds: 20,
        timeoutSeconds: 25,
        failureThreshold: 6
      }]
    })
  });
  const t = await r.text();
  console.log('PATCH healthChecks =>', r.status, '|', t.slice(0, 250).replace(/\n/g, ' '));
})().catch(e => { console.error('ERRO:', e.message); process.exit(1); });