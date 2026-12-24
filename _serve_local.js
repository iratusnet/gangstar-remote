// _serve_local.js — a dash local: serve oooooo/server/web-dist (build commitado) e
// proxia /api e /ws pro cc de produção, pra login/2FA e dados funcionarem sem subir o main.py.
// Uso: node _serve_local.js  →  http://127.0.0.1:4180
const http = require('http');
const https = require('https');
const fs = require('fs');
const path = require('path');

const DIST = path.join(__dirname, 'oooooo', 'server', 'web-dist');
const UP = { host: 'cc7771--gangstar-cc--klnb722fkwmx.code.run', port: 443 };
// bypass de produção: sem isto o APKBypassIframePage cai no fallback :8088
// local, que só existe se o Flask do projeto_bypass for subido à parte.
const BYPASS_URL = 'https://byp8088--gangstar-bypass--klnb722fkwmx.code.run';
const PORT = 4180;
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css',
  '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg',
  '.json': 'application/json', '.ico': 'image/x-icon', '.woff2': 'font/woff2', '.html.gz': 'text/html',
};

function upstream(req, res) {
  res.on('error', () => {}); // cliente fechou no meio do write — não derruba o dash
  const ureq = https.request(
    { ...UP, path: req.url, method: req.method, headers: { ...req.headers, host: UP.host } },
    (ur) => { res.writeHead(ur.statusCode, ur.headers); ur.pipe(res); }
  );
  ureq.on('error', (e) => { if (!res.headersSent) { res.writeHead(502); res.end(String(e.message)); } });
  req.pipe(ureq);
}

const server = http.createServer((req, res) => {
  const url = req.url || '/';
  if (url.startsWith('/api/') || url.startsWith('/ws')) return upstream(req, res);
  const clean = url.split('?')[0].split('#')[0].replace(/^\/+/, '');
  let file = path.join(DIST, clean === '' ? 'index.html' : clean);
  if (!file.startsWith(DIST) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
    // asset com hash velho (aba aberta antes do ultimo build): 404 de verdade.
    // Nunca index.html aqui — o import() receberia HTML e quebraria com
    // "Failed to fetch dynamically imported module" no lugar do 404 limpo.
    if (clean.startsWith('assets/') || /\.[a-z0-9]+$/i.test(clean)) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end('asset nao encontrado - recarregue a pagina');
      return;
    }
    file = path.join(DIST, 'index.html'); // SPA fallback (so rotas sem extensao)
  }
  sendFile(res, file, false);
});

// o build da outra sessão apaga o web-dist no meio do request (emptyOutDir):
// stream que morre cai no index; index que morre = 503 "recarregue"
function sendFile(res, file, isFallback) {
  const isIndex = path.basename(file) === 'index.html';
  const exists = fs.existsSync(file);
  console.log(`[req] ${file} exists=${exists} fallback=${isFallback}`);
  if (isIndex && exists) {
    // injeta __GANGSTAR_CONFIG__ igual ao main.py (BYPASS_URL), senão o
    // iframe do /apk-bypass aponta pra 127.0.0.1:8088 sem o Flask rodando
    try {
      let html = fs.readFileSync(file, 'utf8');
      const cfg = `<script>window.__GANGSTAR_CONFIG__ = { "bypass_url": "${BYPASS_URL}" };</script>`;
      html = html.includes('</head>') ? html.replace('</head>', cfg + '</head>') : cfg + html;
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-cache' });
      res.end(html);
      return;
    } catch (e) {
      console.log('[err-index]', e.message);
    }
  }
  const stream = fs.createReadStream(file);
  stream.on('error', (e) => {
    console.log(`[err-stream] ${e.code} em ${file}`);
    if (!isIndex && !isFallback) return sendFile(res, path.join(DIST, 'index.html'), true);
    if (!res.headersSent) { res.writeHead(503, { 'Content-Type': 'text/plain; charset=utf-8' }); res.end('build em andamento — recarregue'); }
    else if (!res.writableEnded) res.end();
  });
  if (!res.headersSent) {
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-cache' });
  }
  stream.pipe(res);
}

// WebSocket pro cc (o painel usa /ws; sem isto o upgrade morre no estático)
server.on('upgrade', (req, socket, head) => {
  socket.on('error', () => {});
  const ureq = https.request({ ...UP, path: req.url, headers: { ...req.headers, host: UP.host } });
  ureq.on('upgrade', (ur, usock, uhead) => {
    usock.on('error', () => socket.destroy());
    socket.write('HTTP/1.1 101 Switching Protocols\r\n' +
      Object.entries(ur.headers).map(([k, v]) => `${k}: ${v}`).join('\r\n') + '\r\n\r\n');
    usock.pipe(socket);
    socket.pipe(usock);
    if (head && head.length) socket.unshift(head);
  });
  ureq.on('error', () => socket.destroy());
  ureq.end();
});

server.on('clientError', (err, socket) => socket.end('HTTP/1.1 400 Bad Request\r\n\r\n'));
process.on('uncaughtException', (e) => console.log(`[uncaught] ${e.message} — segue vivo`));

server.listen(PORT, () => console.log(`dash local em http://127.0.0.1:${PORT} (build commitado + api/ws pro cc)`));