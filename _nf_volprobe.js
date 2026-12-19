// probe decisivo: job escreve MARK.json no volume; cc lê via /api/build-status/MARK
const fs = require('fs');
const T = fs.readFileSync('_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json' };
const B = 'https://api.northflank.com/v1/projects/default';
(async () => {
  const cmd = `sh -c "mkdir -p /app/volume/results; printf '{\\\"status\\\":\\\"building\\\",\\\"progress\\\":7,\\\"message\\\":\\\"MARK do job\\\"}' > /app/volume/results/MARK.json; sleep 180"`;
  const p = await fetch(B + '/jobs/gangstar-apk-builder', { method: 'PATCH', headers: H, body: JSON.stringify({ deployment: { docker: { configType: 'customCommand', customCommand: cmd } } }) });
  console.log('PATCH cmd probe =>', p.status);
  const r = await fetch(B + '/jobs/gangstar-apk-builder/runs', { method: 'POST', headers: H, body: '{}' });
  const rt = await r.text();
  console.log('POST run =>', r.status, '|', rt.slice(0, 220).replace(/\n/g, ' '));
})();