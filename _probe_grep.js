// Grep nas logs do container: [REG], BUILD-PERSIST, BUILD-, terminated, OOM
const fs = require('fs');
const T = fs.readFileSync(__dirname + '/_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T };
const B = 'https://api.northflank.com/v1/projects/default/services/gangstar-cc';
(async () => {
  const r = await fetch(B + '/logs?limit=400', { headers: H });
  const j = await r.json();
  const logs = j.data || [];
  console.log('total lines:', logs.length);
  const re = /\[REG\]|BUILD-PERSIST|Iniciando build|Process terminated|entrypoint|Travado|travado|Killed|oom|OOM|MemoryError|Concluído|Concluido|erro no build|Erro no build|APK construido/;
  let shown = 0;
  for (const l of logs) {
    const s = String(l.log || '');
    if (re.test(s)) {
      console.log((l.ts || '').slice(11, 19), l.containerId ? l.containerId.slice(-6) : '?', s.replace(/^\S+Z (stderr|stdout) F /, '').slice(0, 150));
      if (++shown > 60) break;
    }
  }
})().catch(e => console.error('ERRO:', e.message));