// Cliente Northflank v1beta — phases: probe | up | status
const fs = require('fs');
const TOKEN = fs.readFileSync(__dirname + '/_nf_token.txt', 'utf8').trim();
const BASE = 'https://api.northflank.com/v1beta';

async function api(method, path, body) {
  const res = await fetch(BASE + path, {
    method,
    headers: { Authorization: 'Bearer ' + TOKEN, 'Content-Type': 'application/json' },
    body: body ? JSON.stringify(body) : undefined
  });
  const text = await res.text();
  let json; try { json = JSON.parse(text); } catch { json = text; }
  return { status: res.status, json };
}

const show = (label, r) => console.log(`\n### ${label} [${r.status}]\n` + JSON.stringify(r.json).slice(0, 2500));

(async () => {
  const phase = process.argv[2] || 'probe';

  if (phase === 'probe') {
    show('namespaces', await api('GET', '/namespaces'));
    const ns = await api('GET', '/namespaces');
    const first = Array.isArray(ns.json) ? ns.json[0] : (ns.json.items && ns.json.items[0]);
    if (first) {
      show('services', await api('GET', `/namespaces/${first.id}/services`));
      show('volumes', await api('GET', `/namespaces/${first.id}/volumes`));
    }
    show('integrations?', await api('GET', '/integrations'));
    return;
  }

  if (phase === 'up') {
    const V = '/v1';
    const P = `${V}/projects/default`;

    // 1. região (southamerica-east existe na lista)
    let regions = [];
    try { regions = (await api('GET', '/v1/regions')).json.data?.regions || []; } catch {}
    if (!regions.length) regions = (await api('GET', '/v1beta/regions')).json.data?.regions || [];
    const region = regions.find(r => /southamerica/i.test(r.id)) || regions[0];
    console.log('REGIAO ESCOLHIDA:', region && region.id, '| total:', regions.length);

    // 2. volume
    let vols = (await api('GET', `${P}/volumes`)).json.data || [];
    let vol = vols.find(v => v.name === 'gangstar-data');
    if (!vol) {
      show('criar volume', await api('POST', `${P}/volumes`, { name: 'gangstar-data', region: region && region.id }));
      vols = (await api('GET', `${P}/volumes`)).json.data || [];
      vol = vols.find(v => v.name === 'gangstar-data');
    }
    console.log('VOLUME:', vol && (vol.id || vol.uid));
    const volId = vol && (vol.id || vol.uid);

    // 3. serviços com source+build+deploymentSpec
    const src = { type: 'git', git: { type: 'github', repo: { repoName: 'iratusnet/gangstar-remote' } } };
    const bld = { type: 'dockerfile', dockerfile: { location: '/Dockerfile' } };
    const mkBody = (name, port, env, volumes, command) => ({
      name,
      source: src,
      build: bld,
      region: region && region.id,
      deploymentSpec: {
        container: {
          ...(command ? { command } : {}),
          ports: [{ internalPort: port, externalPort: port, protocol: 'tcp' }],
          environmentVariables: env,
          volumes
        }
      }
    });

    let svcs = (await api('GET', `${P}/services`)).json.data?.services || [];
    if (!svcs.find(s => s.name === 'gangstar-cc')) {
      show('criar cc', await api('POST', `${P}/services`, mkBody('gangstar-cc', 7771,
        [{ key: 'DATABASE_URL', value: 'sqlite:////app/db/gangstar_local.db' }, { key: 'BYPASS_URL', value: 'PENDING' }],
        volId ? [{ volumeId: volId, mountPath: '/app/db' }] : [])));
    }
    if (!svcs.find(s => s.name === 'gangstar-bypass')) {
      show('criar byp', await api('POST', `${P}/services`, mkBody('gangstar-bypass', 8088,
        [],
        volId ? [{ volumeId: volId, mountPath: '/app/projeto_bypass/apk_dropper' }] : [],
        ['sh', '-c', 'cd projeto_bypass && python app.py'])));
    }
    return;
  }
  if (phase === 'status') {
    const P = '/v1beta/projects/default';
    const r = await api('GET', `${P}/services`);
    const svcs = (r.json.data && r.json.data.services) || [];
    for (const s of svcs) {
      const d = await api('GET', `${P}/services/${s.id}/deployments`);
      const deps = (d.json.data && d.json.data.deployments) || [];
      const last = deps[deps.length - 1];
      console.log(`SERVICE ${s.name} (${s.id}) | deployments: ${deps.length} | ultimo: ${last ? (last.status || JSON.stringify(last).slice(0, 200)) : 'nenhum'}`);
      if (last && last.id) {
        const st = await api('GET', `${P}/services/${s.id}/deployments/${last.id}/status`);
        console.log('  status detalhe:', JSON.stringify(st.json).slice(0, 600));
      }
      const dm = await api('GET', `${P}/services/${s.id}/domains`);
      console.log('  domains:', JSON.stringify(dm.json).slice(0, 300));
    }
    return;
  }

  console.log('phase desconhecida:', phase);
})().catch(e => { console.error('ERRO:', e.message); process.exit(1); });