// Cầu nối ChatGPT: MỘT Chrome riêng của app (hồ sơ riêng, đăng nhập 1 lần), mọi dự án dùng chung.
// Mỗi việc tạo ảnh mở 1 tab trong Chrome riêng đó, làm xong tự đóng. Không đụng Chrome thường của Sếp.
const fs = require('fs'), path = require('path'), http = require('http'), { spawn, execFile } = require('child_process');
const PORT = Number(process.env.BLV_CDP_PORT || 37955);
const HS = path.join(process.env.BLV_DATA || __dirname, 'trinh-duyet', 'chatgpt');
const HOME = require('os').homedir();
const CHROME = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  path.join(HOME, 'AppData', 'Local', 'Google', 'Chrome', 'Application', 'chrome.exe')].find(f => fs.existsSync(f));
const nghi = ms => new Promise(r => setTimeout(r, ms));

function hoi(p, method = 'GET') {
  return new Promise((ok, no) => {
    const r = http.request({ host: '127.0.0.1', port: PORT, path: p, method, timeout: 4000 }, res => {
      let s = ''; res.on('data', d => s += d); res.on('end', () => { try { ok(JSON.parse(s)); } catch { ok(s); } });
    });
    r.on('error', no); r.on('timeout', () => r.destroy(new Error('timed out'))); r.end();
  });
}
const chay = async () => { try { await hoi('/json/version'); return true; } catch { return false; } };

function cdp(ws) {
  return new Promise((ok, no) => {
    const w = new WebSocket(ws); let id = 0; const cb = new Map();
    w.onmessage = e => { const m = JSON.parse(e.data); if (m.id && cb.has(m.id)) { const [a, b] = cb.get(m.id); cb.delete(m.id); m.error ? b(new Error(m.error.message)) : a(m.result); } };
    w.onerror = () => no(new Error('could not connect to the app’s Chrome'));
    w.onopen = () => ok({
      send: (method, params = {}) => new Promise((a, b) => { const i = ++id; cb.set(i, [a, b]); w.send(JSON.stringify({ id: i, method, params })); }),
      close: () => { try { w.close(); } catch {} },
    });
  });
}
async function ev(c, expr) {
  const r = await c.send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
  if (r.exceptionDetails) throw new Error(String(r.exceptionDetails.exception && r.exceptionDetails.exception.description || r.exceptionDetails.text).slice(0, 200));
  return r.result.value;
}

let kieuHienTai = '';
// kieu: 'dn' = cửa sổ thấy được để Sếp đăng nhập; 'nen' = chạy ẩn; 'ngoai' = cửa sổ thật đặt ngoài màn hình (nếu ChatGPT chặn chế độ ẩn)
async function mo(kieu) {
  if (!CHROME) throw new Error('Chrome not found');
  if (await chay() && kieuHienTai === kieu) return;
  await dong();
  fs.mkdirSync(HS, { recursive: true });
  const a = ['--user-data-dir=' + HS, '--remote-debugging-port=' + PORT, '--no-first-run', '--no-default-browser-check', '--window-size=1280,900'];
  if (kieu === 'nen') a.push('--headless=new', 'about:blank');
  else if (kieu === 'ngoai') a.push('--window-position=-32000,-32000', 'about:blank');
  else a.push('--app=https://chatgpt.com/');
  spawn(CHROME, a, { detached: true, stdio: 'ignore', windowsHide: kieu === 'nen' }).unref();
  for (let i = 0; i < 30; i++) { await nghi(500); if (await chay()) { kieuHienTai = kieu; return; } }
  throw new Error('The app’s Chrome did not start');
}
async function dong() {
  try {
    const v = await hoi('/json/version');
    const c = await cdp(v.webSocketDebuggerUrl); await c.send('Browser.close').catch(() => {}); c.close();
  } catch {}
  for (let i = 0; i < 20 && await chay(); i++) await nghi(300);
  kieuHienTai = '';
}

async function tabMoi(url) {
  const t = await hoi('/json/new?' + url, 'PUT');
  const c = await cdp(t.webSocketDebuggerUrl);
  await c.send('Page.enable'); await c.send('Runtime.enable');
  return { id: t.id, c, dong: async () => { c.close(); try { await hoi('/json/close/' + t.id); } catch {} } };
}
async function choTai(c, dk, giay = 40) {
  for (let i = 0; i < giay * 2; i++) { try { if (await ev(c, dk)) return true; } catch {} await nghi(500); }
  return false;
}

let dangNhapCache = { t: 0, v: null, ten: '' };
async function kiemDangNhap(tuoi = 0) {
  if (tuoi && Date.now() - dangNhapCache.t < tuoi) return dangNhapCache;
  if (!(await chay())) return (dangNhapCache = { t: Date.now(), v: null, ten: '' });
  const t = await tabMoi('https://chatgpt.com/');
  try {
    await choTai(t.c, `location.host.includes('chatgpt.com') && document.readyState==='complete'`, 30);
    const ss = await ev(t.c, `fetch('/api/auth/session',{credentials:'include'}).then(r=>r.json()).catch(()=>null)`);
    const ten = ss && ss.user ? (ss.user.name || ss.user.email || 'signed in') : '';
    const chan = await ev(t.c, `/Just a moment|Verify you are human|cf-challenge/i.test(document.title+document.body.innerText.slice(0,400))`).catch(() => false);
    dangNhapCache = { t: Date.now(), v: !!ten, ten, chan: !!chan };
  } finally { await t.dong(); }
  return dangNhapCache;
}
async function trangThai() {
  const r = await chay();
  return { chay: r, kieu: kieuHienTai, dangNhap: dangNhapCache.v, ten: dangNhapCache.ten, chan: !!dangNhapCache.chan, hoSo: HS, coChrome: !!CHROME };
}

// Hàng đợi: ChatGPT chỉ làm một việc một lúc, tránh bị giới hạn tốc độ.
let hang = Promise.resolve();
const xepHang = fn => { const p = hang.then(fn, fn); hang = p.catch(() => {}); return p; };

function taoAnh({ prompt, urlCu, luuVao, tien }) {
  return xepHang(async () => {
    if (!(await chay())) await mo('ngoai');
    const t = await tabMoi(urlCu || 'https://chatgpt.com/');
    try {
      tien && tien('Opening ChatGPT…');
      const ok = await choTai(t.c, `!!document.querySelector('#prompt-textarea')`, 45);
      if (!ok) {
        const lyDo = await ev(t.c, `/Just a moment|Verify you are human/i.test(document.title+document.body.innerText.slice(0,400))?'chan':/log ?in|sign up/i.test(document.body.innerText.slice(0,600))?'dangnhap':'khac'`).catch(() => 'khac');
        throw new Error(lyDo === 'dangnhap' ? 'ChatGPT is not signed in inside the app’s Chrome. Press "ChatGPT bridge" and sign in once.' : lyDo === 'chan' ? 'ChatGPT is asking for verification. Press "ChatGPT bridge" → "1. Open sign-in window"and complete it once.' : 'Could not open the ChatGPT input box (its interface may have changed).');
      }
      const mdl = await ev(t.c, `(document.querySelector('[data-testid="model-switcher-dropdown-button"]')||{}).innerText||''`).catch(() => '');
      if (/6\.3|astra/i.test(mdl)) throw new Error('ChatGPT has selected model "' + mdl.trim() + '" (blocked by settings). Change the default model and try again.');
      const thay = await ev(t.c, `JSON.stringify([...document.querySelectorAll('img')].map(i=>i.currentSrc||i.src))`);
      const daCo = new Set(JSON.parse(thay));
      const text = /^(generate|draw|create|design|make)/i.test(prompt.trim()) ? prompt : 'Create an image: ' + prompt;
      await ev(t.c, `document.querySelector('#prompt-textarea').focus()`);
      await t.c.send('Input.insertText', { text });
      await nghi(700);
      const gui = await ev(t.c, `(()=>{const b=document.querySelector('[data-testid="send-button"]');if(b&&!b.disabled){b.click();return true}return false})()`);
      if (!gui) for (const type of ['keyDown', 'keyUp']) await t.c.send('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13, text: '\r' });
      tien && tien('Sent, ChatGPT is drawing…');
      const lay = `(()=>{const seen=new Set(${JSON.stringify([...daCo])});
        const imgs=[...document.querySelectorAll('img')].filter(i=>i.naturalWidth>=400&&!seen.has(i.currentSrc||i.src)&&/oaiusercontent|estuary|backend-api|files\\./.test(i.currentSrc||i.src)).map(i=>i.currentSrc||i.src);
        const m=[...document.querySelectorAll('[data-message-author-role="assistant"]')].pop();
        return {gen:!!document.querySelector('[data-testid="stop-button"]'),imgs:[...new Set(imgs)],url:location.href,tra:m?m.innerText.slice(0,400):''}})()`;
      let on = 0, kq = null; const t0 = Date.now();
      while (Date.now() - t0 < 360000) {
        await nghi(3000);
        const s = await ev(t.c, lay).catch(() => null); if (!s) continue;
        if (!s.gen && s.imgs.length) { if (++on >= 2) { kq = s; break; } } else on = 0;
        if (!s.gen && !s.imgs.length && s.tra && Date.now() - t0 > 90000) { kq = s; break; }
      }
      if (!kq) throw new Error('ChatGPT returned no image after 6 minutes.');
      const files = [];
      for (const [i, src] of kq.imgs.entries()) {
        const d = await ev(t.c, `fetch(${JSON.stringify(src)},{credentials:'include'}).then(r=>r.blob()).then(b=>new Promise(ok=>{const f=new FileReader();f.onload=()=>ok(f.result);f.readAsDataURL(b)}))`);
        const m = /^data:image\/(\w+);base64,(.*)$/.exec(d || ''); if (!m) continue;
        const f = path.join(luuVao, 'chatgpt-' + Date.now() + '-' + (i + 1) + '.' + (m[1] === 'jpeg' ? 'jpg' : m[1]));
        fs.writeFileSync(f, Buffer.from(m[2], 'base64')); files.push(f);
      }
      return { files, tra: kq.tra, url: /\/c\//.test(kq.url) ? kq.url : '' };
    } finally { await t.dong(); }
  });
}

// Hỏi ChatGPT bằng chữ (thảo luận trước dự án), kèm tệp nếu có.
function hoi_({ prompt, urlCu, tep = [] }) {
  return xepHang(async () => {
    if (!(await chay())) await mo('ngoai');
    const t = await tabMoi(urlCu || 'https://chatgpt.com/');
    try {
      if (!await choTai(t.c, `!!document.querySelector('#prompt-textarea')`, 45)) throw new Error('Could not open ChatGPT. Press "More → ChatGPT bridge" to sign in again.');
      await nghi(urlCu ? 2500 : 800);
      const mdl = await ev(t.c, `(document.querySelector('[data-testid="model-switcher-dropdown-button"]')||{}).innerText||''`).catch(() => '');
      if (/6\.3|astra/i.test(mdl)) throw new Error('ChatGPT has selected model "' + mdl.trim() + '" (blocked by settings). Change the default model and try again.');
      const dem = `document.querySelectorAll('[data-message-author-role="assistant"]').length`;
      const truoc = await ev(t.c, dem);
      if (tep.length) {
        await t.c.send('DOM.enable');
        const { root } = await t.c.send('DOM.getDocument', {});
        const { nodeId } = await t.c.send('DOM.querySelector', { nodeId: root.nodeId, selector: 'input[type=file]' });
        if (!nodeId) throw new Error('ChatGPT has no attachment control (its interface may have changed).');
        await t.c.send('DOM.setFileInputFiles', { files: tep, nodeId });
        await nghi(3000);
      }
      await ev(t.c, `document.querySelector('#prompt-textarea').focus()`);
      await t.c.send('Input.insertText', { text: prompt });
      let gui = false;
      for (let i = 0; i < 60 && !gui; i++) { await nghi(1000); gui = await ev(t.c, `(()=>{const b=document.querySelector('[data-testid="send-button"]');if(b&&!b.disabled){b.click();return true}return false})()`); }
      if (!gui) throw new Error('Could not press send on ChatGPT (upload not finished or rejected).');
      let cu = '', on = 0; const t0 = Date.now();
      while (Date.now() - t0 < 300000) {
        await nghi(2000);
        const s = await ev(t.c, `(()=>{const a=[...document.querySelectorAll('[data-message-author-role="assistant"]')];return {n:a.length,gen:!!document.querySelector('[data-testid="stop-button"]'),t:a.length?a[a.length-1].innerText:'',url:location.href}})()`).catch(() => null);
        if (!s || s.n <= truoc || s.gen || !s.t) { on = 0; continue; }
        on = s.t === cu ? on + 1 : 0; cu = s.t;
        if (on >= 2) return { tra: s.t.trim(), url: /\/c\//.test(s.url) ? s.url : '' };
      }
      throw new Error('ChatGPT did not reply after 5 minutes.');
    } finally { await t.dong(); }
  });
}

module.exports = { hoi: hoi_, mo, dong, chay, trangThai, kiemDangNhap, taoAnh };
