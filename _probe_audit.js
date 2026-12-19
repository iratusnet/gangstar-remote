// auditoria: status de todos os build_ids conhecidos (o que o job já entregou?)
const crypto = require('crypto');
const BASE = 'https://cc7771--gangstar-cc--klnb722fkwmx.code.run';
function b32decode(s) {
  const A = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  s = s.replace(/=+$/, '').toUpperCase();
  let bits = '';
  for (const c of s) bits += A.indexOf(c).toString(2).padStart(5, '0');
  const bytes = [];
  for (let i = 0; i + 8 <= bits.length; i += 8) bytes.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(bytes);
}
const totp = (sec) => {
  const c = Math.floor(Date.now() / 1000 / 30);
  const b = Buffer.alloc(8);
  b.writeBigUInt64BE(BigInt(c));
  const h = crypto.createHmac('sha1', b32decode(sec)).update(b).digest();
  const o = h[h.length - 1] & 0xf;
  return ((h.readUInt32BE(o) & 0x7fffffff) % 1000000).toString().padStart(6, '0');
};
const IDS = ['5A8CAD1C', 'B90451DD', 'AD7FE7C8', '61F3FE70', '612AD9DF', 'D0F8349A', '2F053FB6'];
(async () => {
  let r = await fetch(BASE + '/api/auth/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: 'admin', password: '0101S' }) });
  let j = await r.json();
  if (j.needs_2fa) {
    r = await fetch(BASE + '/api/auth/verify-2fa', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ two_factor_token: j.two_factor_token, code: totp('JASLBBTVEVZYPZLGI2MIQJVQ7QKX3FBW') }) });
    j = await r.json();
  }
  const H = { Authorization: 'Bearer ' + j.access_token };
  for (const id of IDS) {
    const s = await fetch(BASE + '/api/build-status/' + id, { headers: H });
    const sj = await s.json();
    let line = `${id} => ${s.status} ${sj.status} ${sj.progress}% ${sj.apk_name || ''} ${String(sj.message || '').slice(0, 60)}`;
    if (sj.status === 'success' && sj.download_url) {
      const hd = await fetch(BASE + sj.download_url, { method: 'HEAD' });
      line += ` | HEAD ${hd.status} len=${hd.headers.get('content-length')}`;
    }
    console.log(line);
  }
})();