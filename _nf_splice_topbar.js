// Splice: header inline -> PanelTopBar compartilhado, nas duas páginas do painel.
const fs = require('fs');

// ---------- Dashboard ----------
const fd = 'oooooo/server/web-app/src/pages/Dashboard.tsx';
let t = fs.readFileSync(fd, 'utf8').split(/\r?\n/);
let a = t.findIndex((l) => l.trim() === '{/* HEADER TOP BAR */}');
let b = -1;
for (let i = a; i < t.length; i++) if (t[i].trim() === '</header>') { b = i; break; }
if (a === -1 || b === -1) { console.error('Dashboard anchors', a, b); process.exit(1); }
const NE_D = [
  '        <PanelTopBar',
  '          total={clientes.length}',
  '          online={onlineCount}',
  '          offline={offlineCount}',
  '          onRefresh={() => loadDevices(false)}',
  '          refreshing={refreshing}',
  '          hideIps={hideIps}',
  '          onToggleIps={() => {',
  '            const next = !hideIps;',
  '            setHideIps(next);',
  "            localStorage.setItem('hide_ips', String(next));",
  '          }}',
  '          showMyApps',
  '          onMyApps={() => {',
  '            setShowMyAppsModal(true);',
  '            loadBuilds();',
  '          }}',
  '          showProfile',
  '          onProfile={() => {',
  '            loadUserProfile();',
  '            setShowProfileModal(true);',
  '          }}',
  '          showRadar',
  '          radarOpen={isSidebarOpen}',
  '          onToggleRadar={() => setIsSidebarOpen(!isSidebarOpen)}',
  '        />',
];
t.splice(a, b - a + 1, ...NE_D);
const ia = t.findIndex((l) => l.includes("import DashboardSidebar from '../components/dashboard/DashboardSidebar';"));
t.splice(ia + 1, 0, "import PanelTopBar from '../components/dashboard/PanelTopBar';");
fs.writeFileSync(fd, t.join('\n'));
console.log('Dashboard ok');

// ---------- LiveOverview ----------
const fl = 'oooooo/server/web-app/src/pages/LiveOverview.tsx';
t = fs.readFileSync(fl, 'utf8').split(/\r?\n/);
a = t.findIndex((l) => l.includes('<header className="sticky top-0 z-30 flex-shrink-0 bg-[#030919]/70'));
b = -1;
for (let i = a; i < t.length; i++) if (t[i].trim() === '</header>') { b = i; break; }
if (a === -1 || b === -1) { console.error('LiveOverview anchors', a, b); process.exit(1); }
const NE_L = [
  '        <PanelTopBar',
  '          online={onlineCount}',
  '          offline={offlineCount}',
  '          onRefresh={fetchDevices}',
  '          hideIps={hideIps}',
  '          onToggleIps={() => {',
  '            const next = !hideIps;',
  '            setHideIps(next);',
  "            localStorage.setItem('hide_ips', String(next));",
  '          }}',
  '        />',
];
t.splice(a, b - a + 1, ...NE_L);
const il = t.findIndex((l) => l.includes('<main className="flex-1 p-6 bg-transparent">'));
const STRIP = [
  '        <main className="flex-1 p-6 bg-transparent">',
  '          {/* Identidade da página — a navbar compartilhada é a mesma do painel */}',
  '          <div className="flex items-center gap-3 mb-4">',
  '            <button',
  "              onClick={() => navigate('/dashboard')}",
  '              title="Voltar ao Dashboard de Dispositivos"',
  '              className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-cyan-500/15 border border-cyan-500/40 text-cyan-300 hover:bg-cyan-500/30 hover:border-cyan-400 text-xs font-bold transition-all shadow-[0_0_12px_rgba(0,240,255,0.15)] group"',
  '            >',
  '              <ArrowLeft className="w-4 h-4 text-cyan-400 group-hover:-translate-x-0.5 transition-transform" />',
  '              <span>Voltar ao Dashboard</span>',
  '            </button>',
  '            <div>',
  '              <div className="flex items-center gap-2.5">',
  '                <h1 className="text-base font-black tracking-wide bg-gradient-to-r from-cyan-300 via-sky-400 to-blue-500 bg-clip-text text-transparent font-sans uppercase drop-shadow-[0_0_12px_rgba(0,240,255,0.7)]">',
  '                  GANGSTAR REMOTE 3.5',
  '                </h1>',
  '                <span className="text-xs font-bold text-cyan-400/90 ml-1">/ VISÃO GERAL</span>',
  '              </div>',
  '              <p className="text-[10px] text-slate-400 font-mono uppercase tracking-widest">MONITORAMENTO DE DISPOSITIVOS EM TEMPO REAL</p>',
  '            </div>',
  '          </div>',
];
t.splice(il, 1, ...STRIP);
const ib = t.findIndex((l) => l.includes("import DashboardSidebar from '../components/dashboard/DashboardSidebar';"));
t.splice(ib + 1, 0, "import PanelTopBar from '../components/dashboard/PanelTopBar';");
fs.writeFileSync(fl, t.join('\n'));
console.log('LiveOverview ok');