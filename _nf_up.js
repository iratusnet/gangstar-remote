// Cria os dois serviços combined no Northflank (idempotente: pula se existir)
const fs = require('fs');
const T = fs.readFileSync(__dirname + '/_nf_token.txt', 'utf8').trim();
const H = { Authorization: 'Bearer ' + T, 'Content-Type': 'application/json' };
const P = 'https://api.northflank.com/v1/projects/default/services/combined';

const vcs = { projectUrl: 'https://github.com/iratusnet/gangstar-remote', projectType: 'github', projectBranch: 'main' };
const bs = { dockerfile: { dockerFilePath: '/Dockerfile', dockerWorkDir: '/' } };

const cc = {
  name: 'gangstar-cc',
  billing: { deploymentPlan: 'nf-compute-20', buildPlan: 'nf-compute-400-16' },
  deployment: { instances: 1 },
  ports: [{ name: 'cc7771', internalPort: 7771, public: true, protocol: 'HTTP' }],
  buildSource: 'git',
  vcsData: vcs,
  buildSettings: bs,
  runtimeEnvironment: { DATABASE_URL: 'sqlite:////app/db/gangstar_local.db', BYPASS_URL: 'PENDING' }
};

const byp = {
  name: 'gangstar-bypass',
  billing: { deploymentPlan: 'nf-compute-10', buildPlan: 'nf-compute-400-16' },
  deployment: {
    instances: 1,
    docker: { configType: 'customCommand', customCommand: "sh -c 'cd projeto_bypass && python app.py'" }
  },
  ports: [{ name: 'byp8088', internalPort: 8088, public: true, protocol: 'HTTP' }],
  buildSource: 'git',
  vcsData: vcs,
  buildSettings: bs,
  runtimeEnvironment: {}
};

(async () => {
  for (const [label, body] of [['cc', cc], ['byp', byp]]) {
    const r = await fetch(P, { method: 'POST', headers: H, body: JSON.stringify(body) });
    const t = await r.text();
    console.log(label, '=>', r.status, t.slice(0, 800).replace(/\n/g, ' '));
  }
})().catch(e => { console.error('ERRO:', e.message); process.exit(1); });