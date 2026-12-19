// Remove a bottomBar do DashboardSidebar (const + uso) — a barra de baixo vai embora.
const fs = require('fs');
const f = 'oooooo/server/web-app/src/components/dashboard/DashboardSidebar.tsx';
let t = fs.readFileSync(f, 'utf8').split(/\r?\n/);
const a = t.findIndex((l) => l.includes('const bottomBar = ('));
const b = t.findIndex((l, i) => i > a && l.trim() === ');' && t[i + 2] && t[i + 2].includes('return ('));
if (a === -1 || b === -1) { console.error('anchors', a, b); process.exit(1); }
// splice do const inteiro + a linha em branco antes do return
t.splice(a, b - a + 2); // const..); + linha vazia
let s = t.join('\n');
s = s.replace('  return (\n    <>\n    <aside', '  return (\n    <aside');
s = s.replace('    </aside>\n    {bottomBar}\n    </>\n  );', '    </aside>\n  );');
fs.writeFileSync(f, s);
console.log('bottomBar removida;', /bottomBar/.test(s) ? 'ATENCAO: sobrou referencia' : 'limpo');