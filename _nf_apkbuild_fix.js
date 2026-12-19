// Runtime env do gangstar-cc (Northflank) — re-aplicar depois de um recreio do serviço.
//
// API nova (dez/2026): PUT /services/{id} virou 405 — updates são
//   POST /services/{id}/runtime-environment   (env)
//   PATCH /services/combined/{id}             (billing etc.)
//   POST /services/{id}/build                 (trigger de build)
//
// Compute: free tier do projeto tem teto somado (cc-20 + bypass-10 já lota).
//   Subir cc p/ 50/100-1/100-2 => 400 "exceeds your free project deployment
//   resource allowance". Se um dia subir o plano do time, o alvo é
//   nf-compute-100-2 (1vCPU/2GB) + GANGSTAR_GRADLE_XMX=-Xmx1536m.
const fs = require('fs');
const T = fs.readFileSync(__dirname + '/_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json' };
const B = 'https://api.northflank.com/v1/projects/default';
const CC = 'https://cc7771--gangstar-cc--klnb722fkwmx.code.run';

(async () => {
  const r = await fetch(B + '/services/gangstar-cc/runtime-environment', {
    method: 'POST',
    headers: H,
    body: JSON.stringify({
      runtimeEnvironment: {
        DATABASE_URL: 'sqlite:////app/gangstar_local.db',
        BYPASS_URL: 'https://byp8088--gangstar-bypass--klnb722fkwmx.code.run',
        // C&C público — o APK gerado pelo Modo Rápido aponta o device pra cá
        // (o .env do repo crava a VPS morta; gangstar_env agora deixa a ENV vencer).
        SERVER_URL: CC,
        SERVER_WS_URL: CC.replace('https://', 'wss://') + '/ws',
        // Heap do gradle no contêiner: nf-compute-20 = 512MB (free tier).
        // Xmx384m deixa ~128MB p/ JVM+python+OS. Build fica lento (~20-40min),
        // mas fecha; com plano maior usar -Xmx1536m.
        GANGSTAR_GRADLE_XMX: '-Xmx384m'
      }
    })
  });
  console.log('POST runtime-environment =>', r.status, (await r.text()).slice(0, 120));

  const r2 = await fetch(B + '/services/gangstar-cc/build', { method: 'POST', headers: H });
  console.log('POST build =>', r2.status, JSON.stringify((await r2.json()).data?.id || '').slice(0, 80));
})().catch(e => { console.error('ERRO:', e.message); process.exit(1); });