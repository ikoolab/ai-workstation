// Khung "Folder" chạy riêng ở cổng 37958, dùng trong khi app chính chưa khởi động lại. Dùng chung thu-muc.js + thu-muc-ui.js.
// Chỉ nghe trong máy, chỉ liệt kê và phát ảnh/video/nhạc/PDF. App chính khởi động lại xong thì tắt và bỏ mục này được.
const http = require('node:http'), fs = require('node:fs'), path = require('node:path'), { pipeline } = require('node:stream');
const PORT = 37958, HOST = '127.0.0.1:' + PORT, APP = 'http://127.0.0.1:37950';
const json = (res, v, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(v)); };
const tm = require('./thu-muc.js')({ json });
const p = { dir: path.join(__dirname, 'du-an', '3d-music-dang-bai-cham-kenh') };
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.bmp': 'image/bmp',
  '.pdf': 'application/pdf', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4', '.ogg': 'audio/ogg' };
const TRANG = `<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Folder</title>
<style>:root{color-scheme:dark}body{margin:0;background:#0d0e11;color:#e9eaee;font:15px "Segoe UI",sans-serif;padding:16px}button,textarea{font:inherit;background:#23252c;color:inherit;border:1px solid #2d3039;border-radius:8px;padding:8px 12px}textarea{box-sizing:border-box;width:100%;height:55vh;margin:10px 0}</style>
<div id="congcu"><span id="batMan"></span></div><textarea id="o" aria-label="Selected files" placeholder="Files you select appear here. Press Copy and paste into the app’s chat box."></textarea><button id="chep">Copy list</button> <span id="tt" role="status"></span>
<script>var cur='rieng';</script><script src="/thu-muc-ui.js"></script>
<script>
const o=document.querySelector('#o');
document.querySelector('#chep').onclick=()=>{o.select();const ok=document.execCommand('copy');document.querySelector('#tt').textContent=ok&&o.value?'Copied':'Nothing to copy yet'};
document.querySelector('#tmGui').textContent='Get path';
new MutationObserver(()=>{const b=document.querySelector('#tmGui'),t=b.textContent.replace('Add to chat','Get path').replace(/Add (\\d+) files to chat/,'Get path $1 file');if(t!==b.textContent)b.textContent=t}).observe(document.querySelector('#tmGui'),{childList:true});
document.querySelector('#tmNut').click();
document.querySelector('#tmNhanh').children[1].click();
</script>`;

http.createServer((req, res) => {
  if (req.headers.host !== HOST) return res.writeHead(403).end();
  const u = new URL(req.url, 'http://' + HOST);
  res.setHeader('content-security-policy', "frame-ancestors 'self' " + APP);
  if (u.pathname.startsWith('/api/') && !['same-origin', 'none', undefined].includes(req.headers['sec-fetch-site'])) return res.writeHead(403).end();
  if (u.pathname === '/') { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' }); return res.end(TRANG); }
  if (u.pathname === '/thu-muc-ui.js') { res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8', 'cache-control': 'no-store' }); return res.end(fs.readFileSync(path.join(__dirname, 'thu-muc-ui.js'))); }
  if (u.pathname === '/api/ds-tep' && req.method === 'GET') return tm.ds(res, u, p);
  if (u.pathname === '/api/xem-tm' && req.method === 'POST' && req.headers.origin === 'http://' + HOST) {
    let s = '';
    req.on('data', d => { s += d; if (s.length > 4000) req.destroy(); });
    return req.on('end', () => { let b; try { b = JSON.parse(s); } catch {} tm.xem(res, p, b); });
  }
  if (u.pathname === '/api/file') {
    const f = u.searchParams.get('f'), kieu = f && MIME[path.extname(f).toLowerCase()];
    let st; try { if (kieu && p.duyet?.has(f)) st = fs.statSync(fs.realpathSync(f)); } catch {}
    if (!st?.isFile()) return res.writeHead(404).end();
    const h = { 'content-type': kieu, 'accept-ranges': 'bytes' };
    const r = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
    let a = 0, b = st.size - 1;
    if (r) {
      if (!r[1] && r[2]) a = Math.max(0, st.size - +r[2]);
      else { a = r[1] ? +r[1] : 0; if (r[2]) b = Math.min(+r[2], b); }
      if (a > b) return res.writeHead(416).end();
      h['content-range'] = `bytes ${a}-${b}/${st.size}`;
    }
    res.writeHead(r ? 206 : 200, { ...h, 'content-length': b - a + 1 });
    return st.size ? pipeline(fs.createReadStream(f, { start: a, end: b }), res, () => {}) : res.end();
  }
  res.writeHead(404).end();
}).listen(PORT, '127.0.0.1');
