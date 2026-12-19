// job: jvmargs com teto de metaspace/code cache (OOMKill do cgroup 512MB)
const fs = require('fs');
const T = fs.readFileSync('_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json' };
const B = 'https://api.northflank.com/v1/projects/default';
(async () => {
  const p = await fetch(B + '/jobs/gangstar-apk-builder', {
    method: 'PATCH', headers: H,
    body: JSON.stringify({
      runtimeEnvironment: {
        GANGSTAR_NO_MINIFY: '1',
        GANGSTAR_GRADLE_XMX: '-Xmx192m -XX:MaxMetaspaceSize=96m -XX:ReservedCodeCacheSize=48m',
        GANGSTAR_CC_URL: 'https://cc7771--gangstar-cc--klnb722fkwmx.code.run',
        GANGSTAR_INTERNAL_TOKEN: 'gangstar-bus-2026',
        GANGSTAR_JOB_IDLE_EXIT_SEC: '1800',
      },
    }),
  });
  console.log('PATCH jvmargs =>', p.status);
  const rs = await fetch(B + '/jobs/gangstar-apk-builder/runs?limit=2', { headers: H });
  const rj = await rs.json();
  for (const r of (rj.data && rj.data.runs) || []) {
    if (r.status === 'RUNNING' || r.status === 'TASK_STARTING') {
      const d = await fetch(B + '/jobs/gangstar-apk-builder/runs/' + r.id, { method: 'DELETE', headers: H });
      console.log('abort', r.id.slice(0, 8), d.status);
    }
  }
  await new Promise((r) => setTimeout(r, 15000));
  const t = await fetch(B + '/jobs/gangstar-apk-builder/runs', { method: 'POST', headers: H, body: '{}' });
  console.log('trigger =>', t.status, (await t.text()).slice(0, 120).replace(/\n/g, ' '));
})();