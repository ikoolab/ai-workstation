const hanMuc = require('./han-muc.js'), phienBan = require('./phien-ban.js'), { KIEU, dan } = require('./co-viec.js');
const duocMo = require('./quyen-tep.js');
const henGio = require('./hen.js');
const lapNhanh = require('./nhanh.js');
// Bàn làm việc v3: mọi dự án một màn hình, chat nối thẳng vào Claude Code chạy ngầm.
const http = require('http'), fs = require('fs'), path = require('path'), os = require('os');
const { spawn, execFile } = require('child_process');
const { pipeline } = require('stream');
const { thuMucDuLieu, khoaGiaoDien, cauHinhRieng } = require('./cau-hinh.js');
process.on('uncaughtException', e => console.error('uncaught', e));
process.on('unhandledRejection', e => console.error('unhandled', e));

const crypto = require('crypto');
const PORT = Number(process.env.BLV_PORT || 37950), ROOT = __dirname, HOME = os.homedir();
const DATA = thuMucDuLieu(ROOT, process.env, HOME), DA = path.join(DATA, 'du-an'), KHOA = khoaGiaoDien(DATA), RIENG = cauHinhRieng(DATA);
process.env.BLV_DATA = DATA; // cầu nối để hồ sơ trình duyệt ngoài thư mục mã
const CN = require('./cau-noi.js');
const CLAUDE = path.join(HOME, '.local', 'bin', 'claude.exe');
const SESS = path.join(HOME, '.claude', 'sessions');
const MIME = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp', '.gif': 'image/gif', '.bmp': 'image/bmp', '.ogg': 'audio/ogg',
  '.pdf': 'application/pdf', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mov': 'video/quicktime', '.mp3': 'audio/mpeg', '.wav': 'audio/wav', '.m4a': 'audio/mp4' };
const jobs=require('./nhiem-vu'), sample=require('./may');
const U = RIENG.nguoiDung;
// Chỉ bản phát hành (có edition.json) mới bật dùng thử và điều khoản.
const BQ = true ? require('./ban-quyen').open(DATA) : null;
const hetHan = p => { if (!BQ || BQ.status().active) return false; emit(p, { k: 'loi', t: 'Trial ended or terms not accepted. Enter a licence key to keep running agents. To get one, email ikova.media@gmail.com.' }); emit(p, { k: 'state', t: 'loi' }); return true; };
const RULE=`When you need a sign-in, a confirmation, a choice, a file, or hit a problem, say so right away. Write one line per item starting with [NEEDS YOU] or [ERROR], with what failed, what you tried, and what the user ${U} needs to do. Never wait silently.`;
const TIEN = `- For work with 2 or more steps: print a separate line like [[TIEN-DO]] ✅ Read code (~2p) | 🔄 Fix UI (~10p, 40%) | ⬜ Test (~3p). Short step names in English; the number in brackets is your estimate in minutes; the current step also shows the real % done. The progress bar the user ${U} sees is read from this line, so it is required: print it at the start; print it again (all steps) as soon as each step is done, not all at the end; for steps over 5 minutes print an updated % midway; add steps and fix minutes when new work appears. Mark ✅ only when the step is truly done.`;
const LUAT = `${RULE}\nYou are running inside "AI Workstation": ${U} chatting with you through a web app and cannot see a terminal. Refer to yourself as ${RIENG.xungHo}, and call the user ${U}.
${TIEN}
- For images, videos or files you want ${U} to see: write the absolute Windows path in your reply; the app shows it in the right panel.
- When finished, end with a short report: what was done, where the files are, what is left.`;
const CHROME = ['C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe', 'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  path.join(HOME, 'AppData', 'Local', 'Google', 'Chrome', 'Application', 'chrome.exe')].find(f => fs.existsSync(f));
const TIEP = 'The computer shut down or the app stopped while you were working. Review the latest unfinished work and continue from where it was interrupted. Scheduled wake-ups (ScheduleWakeup, Cron) set before are gone; set them again if still needed.';

// ---------- động cơ agent: Claude, Codex, lệnh ngoài (dong-co.json) ----------
const DC_FILE = path.join(DATA, 'dong-co.json');
function dongCoList() {
  const base = [{ id: 'sonnet', ten: 'Claude Sonnet', loai: 'claude' }, { id: 'opus', ten: 'Claude Opus', loai: 'claude' },
    { id: 'haiku', ten: 'Claude Haiku', loai: 'claude' }, { id: 'codex', ten: 'Codex (ChatGPT)', loai: 'codex' }];
  let x = []; try { x = JSON.parse(fs.readFileSync(DC_FILE, 'utf8')).filter(e => /^[a-z0-9-]{2,30}$/.test(e.id) && e.lenh && !base.some(b => b.id === e.id)).map(e => ({ id: e.id, ten: String(e.ten || e.id), loai: 'lenh', lenh: String(e.lenh) })); } catch {}
  return base.concat(x);
}
const dongCo = id => dongCoList().find(e => e.id === id) || dongCoList()[0];
const khong = t => String(t).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
const CT = RIENG.congTy;
// ---------- kho năng lực: skill, agent, repo trên máy (quét thật, nhớ 5 phút) ----------
let khoCache = null, khoT = 0;
function fm(file) {
  try { const m = /^---\r?\n([\s\S]*?)\r?\n---/.exec(fs.readFileSync(file, 'utf8')); if (!m) return ''; const l = /^description:\s*(.*)$/m.exec(m[1]); return l ? l[1].replace(/^["']|["']$/g, '').slice(0, 260) : ''; } catch { return ''; }
}
function kho() {
  if (khoCache && Date.now() - khoT < 300000) return khoCache;
  const CL = path.join(HOME, '.claude'), ls = d => { try { return fs.readdirSync(d, { withFileTypes: true }); } catch { return []; } };
  const skills = ls(path.join(CL, 'skills')).filter(d => d.isDirectory() && fs.existsSync(path.join(CL, 'skills', d.name, 'SKILL.md'))).map(d => ({ ten: d.name, mo: fm(path.join(CL, 'skills', d.name, 'SKILL.md')) }));
  const agents = ls(path.join(CL, 'agents')).filter(d => d.isFile() && d.name.endsWith('.md')).map(d => ({ ten: d.name.slice(0, -3), mo: fm(path.join(CL, 'agents', d.name)) }));
  const RD = RIENG.khoRepo;
  const repos = (RD ? ls(RD) : []).filter(d => d.isDirectory()).map(d => {
    let mo = ''; try { const r = fs.readdirSync(path.join(RD, d.name)).find(f => /^readme/i.test(f)); if (r) mo = fs.readFileSync(path.join(RD, d.name, r), 'utf8').split('\n').map(x => x.replace(/[#>*`!\[\]]/g, '').trim()).find(x => x.length > 25 && !/^(<|http|-{3})/.test(x)) || ''; } catch {}
    return { ten: d.name.replace('__', '/'), mo: mo.slice(0, 200), duong: path.join(RD, d.name) };
  });
  khoT = Date.now(); return (khoCache = { skills, agents, repos });
}
const DUNG = new Set('cho cac mot nhung voi trong cua khi the nay can lam cong viec cua duoc tao phai khong theo tren ngay nhu hay minh anh app'.split(' '));
function trangBi(text) {
  const tok = [...new Set(khong(text).replace(/[^a-z0-9]+/g, ' ').split(' ').filter(w => w.length >= 3 && !DUNG.has(w)))];
  if (!tok.length) return { skills: [], repos: [] };
  const diem = (it, nam) => { const a = ' ' + khong(it.ten).replace(/[^a-z0-9]+/g, ' ') + ' ', b = ' ' + khong(it.mo).replace(/[^a-z0-9]+/g, ' ') + ' '; let d = 0; for (const w of tok) { if (a.includes(' ' + w + ' ') || a.includes(w)) d += 3; else if (b.includes(' ' + w + ' ')) d += 1; } return d; };
  const k = kho(), top = (arr, n, min) => arr.map(x => [x, diem(x)]).filter(x => x[1] >= min).sort((p, q) => q[1] - p[1]).slice(0, n).map(x => x[0]);
  return { skills: top(k.skills, 6, 3).map(x => ({ ten: x.ten, mo: x.mo.slice(0, 90) })), repos: top(k.repos, 4, 3).map(x => ({ ten: x.ten, mo: x.mo.slice(0, 90), duong: x.duong })) };
}
function phanTich(ten, mota, model) {
  const t = ' ' + khong(ten + ' ' + (mota || '')).replace(/[^a-z0-9]+/g, ' ') + ' ';
  const diem = [];
  for (const [ma, [, tu]] of Object.entries(CT)) {
    let d = 0; for (const w of tu.split(',')) if (w && t.includes(' ' + w + ' ')) d += 2;
    if (d) diem.push([ma, d]);
  }
  diem.sort((a, b) => b[1] - a[1]);
  const cty = diem.slice(0, 3).map(x => x[0]);
  const tu = t.trim().split(' ').length;
  const muc = Math.max(3, Math.min(9, 2 + 2 * cty.length + (tu > 25 ? 2 : tu > 12 ? 1 : 0)));
  const dc = dongCo(model), lead = { ten: 'Team lead', vaiTro: 'Coordinates, assigns work, reports to the user', engine: dc.id, kieu: 'lead' };
  const vai = [lead]; const cho = cty.map(m => CT[m][2].slice());
  let i = 0, them = 0;
  while (them < muc && cho.some(a => a.length)) { const a = cho[i++ % cho.length]; if (!a.length) continue; const [vt, ag, en] = a.shift(); vai.push({ ten: vt, vaiTro: CT[cty[(i - 1) % cty.length]][0], agent: ag, engine: en, kieu: 'chuyen' }); them++; }
  if (cty.length) vai.push({ ten: 'Quality reviewer', vaiTro: 'Independent review before reporting done', agent: 'kt-pro-kiem-duyet', engine: 'claude', kieu: 'qa' });
  const tb = trangBi(ten + ' ' + (mota || ''));
  return { cty, vai, tong: vai.length, trangBi: tb, lyDo: cty.length ? 'Detected areas: ' + cty.map(m => CT[m][0]).join(', ') + '. Task size ' + muc + '/9 (based on length and number of areas).' : 'No area detected from the name. I will work alone; add a description and press "Re-plan" to set up a team.' };
}
function cnText(p) {
  return '\n- Create images with ChatGPT (signed in inside the app’s own Chrome; do NOT open another Chrome or tab): run curl -s -m 420 -X POST -H "Origin: http://127.0.0.1:' + PORT + '" -H "Content-Type: application/json" -d "{\\"prompt\\":\\"<image description>\\"}" "http://127.0.0.1:' + PORT + '/api/anh?id=' + p.id + '" and read the returned JSON {files:[image paths]}. Each project keeps its own ChatGPT conversation so later images keep the style; requests queue, one image at a time. If it says not signed in, tell the user; do not sign in yourself.';
}
function doiText(p) {
  let d; try { d = JSON.parse(fs.readFileSync(path.join(p.dir, 'doi-hinh.json'), 'utf8')); } catch { return ''; }
  if (!d || !d.vai || d.vai.length < 2) return '';
  return '\n- Project team (set up automatically): ' + d.vai.map(v => v.ten + (v.agent ? ' [agent ' + v.agent + ']' : '') + ' (' + v.engine + ')').join('; ') +
    '.\n- You are the team lead.' + (RIENG.lenhCongTy && d.cty.length ? ' ' + RIENG.lenhCongTy.replace('{cty}', d.cty.join(' ')).replace('{du-an}', cfg(p).ten) : '') +
    (d.trangBi && (d.trangBi.skills.length || d.trangBi.repos.length) ? '\n- Suggested tools for this project: ' + (d.trangBi.skills.length ? 'skill ' + d.trangBi.skills.map(x => x.ten).join(', ') + ' (read ~/.claude/skills/<name>/SKILL.md before use)' : '') + (d.trangBi.repos.length ? '; code library ' + d.trangBi.repos.map(x => x.duong).join(', ') : '') + '. Full library: call http://127.0.0.1:' + PORT + '/api/kho.' : '');
}
// ---------- webapp của dự án: tên + các môi trường (địa chỉ) ----------
const docWeb = f => { try { const a = JSON.parse(fs.readFileSync(f, 'utf8').replace(/^\uFEFF/, '')); return Array.isArray(a) ? a.filter(x => x && typeof x.ten === 'string' && x.moiTruong && typeof x.moiTruong === 'object') : []; } catch { return []; } };
// chỉ nhận http(s), và không cho nhúng chính app này (khung nhúng cùng nguồn sẽ điều khiển được app)
const urlWeb = s => { try { const u = new URL(String(s)); return /^https?:$/.test(u.protocol) && !(u.port === String(PORT) && /^(127\.0\.0\.1|localhost|\[::1\])$/.test(u.hostname)) ? u.href : ''; } catch { return ''; } };
function webText(p) {
  return '\n- If the project has a webapp the user should watch or use (dashboard, page in progress, production...), write it to ' + path.join(p.dir, '.webapp.json') + ' so the app shows it in the right panel. Format: [{"ten":"Film studio","moiTruong":{"System":"http://127.0.0.1:37970","Production":"https://..."}}]. Edit the file when a port or address changes; keep existing entries. Webapps you write must not send X-Frame-Options DENY/SAMEORIGIN (use CSP frame-ancestors allowing http://127.0.0.1:' + PORT + ').';
}
const slug = s => String(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 50) || 'du-an';
const freeId = b => { let id = b, n = 2; while (fs.existsSync(path.join(DA, id))) id = b + '-' + n++; return id; };

// ---------- dự án ----------
const ps = Object.create(null);
function note(p, e) {
  if (e.k === 'state') p.state = e.t;
  else if (e.k === 'muc') Object.assign(p, e.muc);
  else if (e.k === 'session') p.session = e.t;
  else if (e.k === 'tool') { if (!e.phu) p.viec = e.t; }
  else if (e.k === 'bao') p.bao = e;
  else if(e.k==='file'){p.files.add(e.t);if(e.stamp)(p.stamps??=new Map()).set(e.t,e.stamp)}
  if (e.ts) p.last = e.ts;
}
function get(id) {
  if (ps[id]) return ps[id];
  const dir = path.join(DA, id); fs.mkdirSync(dir, { recursive: true });
  const p = ps[id] = { id, dir, events: [], session: null, proc: null, clients: new Set(), files: new Set(), queue: [], ask: new Map(), phu: new Map(),
    state: 'san', viec: '', bao: null, last: 0, t0: 0, lastEm: '', nfile: 0, cf: null };
  try {
    const raw = fs.readFileSync(path.join(dir, '.nhat-ky.jsonl'), 'utf8');
    if (raw && !raw.endsWith('\n')) fs.appendFileSync(path.join(dir, '.nhat-ky.jsonl'), '\n');
    for (const l of raw.split('\n')) {
      if (!l.trim()) continue;
      let e; try { e = JSON.parse(l.replace(/^\uFEFF/, '')); } catch { continue; }
      if (e.h && e.k === 'sep' && /^This session is being continued/.test(e.t)) continue;
      note(p, e);
      if (e.k !== 'session') p.events.push(e);
    }
  } catch {}
  try {
    const a = JSON.parse(fs.readFileSync(path.join(dir, '.hang.json'), 'utf8'));
    if (Array.isArray(a)) p.queue = a.filter(x => x && typeof x.id === 'string' && typeof x.text === 'string');
  } catch (e) { if (e.code !== 'ENOENT') console.error(e); }
  jobs.init(p);
  if(p.current&&!['lam','cho'].includes(p.state))p.state='lam';
  if (!p.last) try { p.last = fs.statSync(path.join(dir, '.nhat-ky.jsonl')).mtimeMs; } catch {}
  return p;
}
function cfg(p, moi) {
  if (!p.cf) {
    p.cf = { ten: p.id, folder: p.dir, model: 'sonnet', mode: 'hoi', tuTiep: true, luuTru: false };
    for (const ten of ['.cau-hinh.json', '.cau-hinh.bak']) {
      try { Object.assign(p.cf, JSON.parse(fs.readFileSync(path.join(p.dir, ten), 'utf8'))); break; } catch {}
    }
  }
  if (moi) {
    Object.assign(p.cf, moi);
    const f = path.join(p.dir, '.cau-hinh.json'), tmp = f + '.tmp', s = JSON.stringify(p.cf);
    const fd = fs.openSync(tmp, 'w'); try { fs.writeSync(fd, s); fs.fsyncSync(fd); } finally { fs.closeSync(fd); }
    fs.renameSync(tmp, f); fs.writeFileSync(path.join(p.dir, '.cau-hinh.bak'), s);
  }
  return p.cf;
}
function workersChanged(p){
  const msg=JSON.stringify({k:'workers',workers:Object.values(p.workers)});
  for(const client of p.clients)client.write('data: '+msg+'\n\n');
}
function emit(p, e) {
  if (!e.h) e.ts ??= Date.now();
  jobs.event(p,e);
  fs.appendFileSync(path.join(p.dir, '.nhat-ky.jsonl'), JSON.stringify(e) + '\n');
  note(p, e);
  if (e.k === 'session') return;
  p.events.push(e);
  for (const c of p.clients) c.write(`data: ${JSON.stringify(e)}\n\n`);
}
function dungFile(p, f) {
  const k = f.toLowerCase(), khac = Object.values(ps).find(q => q !== p && q.proc && [...q.files].some(x => x.toLowerCase() === k));
  if (!khac || (p.daBaoDung ??= new Set()).has(k)) return;
  p.daBaoDung.add(k);
  jobs.alert(p, 'ask', 'File conflict: project "' + cfg(khac).ten + '" is running and also uses ' + f + '. Please check, or pause one of them.');
}
function findFiles(p, text) {
  const re = /[A-Za-z]:[\\/][^\n"'`<>|*?]+?\.(png|jpe?g|webp|gif|pdf|mp4|webm|mov|mp3|wav|m4a|docx?|xlsx?|pptx?|psd|ai|html?|zip)(?![\w])/gi;
  for (const m of text.match(re) || []) {
    const f = path.normalize(m);
    if(f.includes('.nhat-ky'))continue;
    try{
      const stamp=fs.statSync(f).mtimeMs;
      if(p.proc)dungFile(p,f);
      p.stamps??=new Map();
      if(p.stamps.get(f)===stamp)continue;
      p.stamps.set(f,stamp);
      p.nfile++;emit(p,{k:'file',t:f,stamp});
      phienBan.chup(p.dir,f).catch(()=>{});
    }catch{}
  }
}

// ---------- làn song song: tin giao thêm lúc đang bận chạy ngay ở một phiên Claude riêng, mang theo ngữ cảnh phiên chính ----------
function moSongSong(p) {
  return !!p.proc; // không hàng chờ: đang bận là giao ngay cho agent khác (động cơ không phải Claude thì làn phụ chạy bằng Claude)
}
// tin còn nằm lại (bị tạm dừng, khởi động lại) thì chạy hết ngay khi có phiên chính
function dayLan(p) {
  if (BQ && !BQ.status().active) return; // giữ nguyên tin chờ
  while (moSongSong(p) && !p.ngat) {
    const tin = p.queue.find(x => p.tasks.some(t => t.id === x.id));
    if (!tin) return;
    luuHang(p, p.queue.filter(x => x !== tin));
    chayLan(p, tin.text, p.tasks.find(t => t.id === tin.id));
  }
}
function dietLan(p, lyDo) {
  for (const l of p.phu.values()) { l.dung = lyDo; execFile('taskkill', ['/pid', String(l.c.pid), '/T', '/F'], { windowsHide: true }, () => {}); }
}
function chayLan(p, text, t) {
  if (hetHan(p)) { Object.assign(t, { status: 'error' }); jobs.save(p); return; }
  Object.assign(t, { status: 'run', start: Date.now(), phu: true }); jobs.save(p);
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (/^(CLAUDECODE|CLAUDE_CODE_|ANTHROPIC_API_KEY|NO_COLOR)/.test(k)) delete env[k];
  const chinh = p.current?.title || '';
  const laClaude = dongCo(cfg(p).model).loai === 'claude', sid = laClaude ? p.session : ''; // mã phiên của Codex/lệnh ngoài thì Claude không đọc được
  const args = argsClaude(p, sid);
  if (!laClaude) args[args.indexOf('--model') + 1] = 'sonnet';
  const c = spawn(CLAUDE, [...args, ...(sid ? ['--fork-session'] : [])], { cwd: cfg(p).folder, env, windowsHide: true });
  const lan = { c, dung: '' }; p.phu.set(t.id, lan);
  let im;
  const canhKet = () => { clearTimeout(im); im = setTimeout(() => { if (![...p.ask.values()].some(a => a.c === c)) jobs.alert(p, 'stuck', 'The side session has had no new events for over 10 minutes. Press Stop if needed.', t); }, 600000); };
  canhKet();
  const phat = e => emit(p, { ...e, task: t.id, phu: 1 });
  phat({ k: 'sep', t: text });
  if (!p.proc) emit(p, { k: 'state', t: 'lam' }); // không có phiên chính: làn phụ là việc đang chạy
  c.stdin.on('error', () => {});
  c.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content:
    '[Side session] The main session of this project is working on: "' + (chinh || 'work open in another window') + '". You are a parallel run in the same folder. Do only the new message below, do not continue the main session’s work, be careful when editing files the main session is editing (re-read right before editing, do not overwrite the whole file). Act now, do not wait or queue. If the message is just agreement to the main session’s work ("go ahead", "ok", "continue") reply in one sentence that it is already running; do not duplicate it.\n\n' +
    text + jobs.deadline(t) + '\n\n[App note] ' + dan(text, cfg(p).kieu) } }) + '\n');
  let buf = '', err = '', cuoi = '', hong = '', xong = false, nen = 0; // nen: số việc chạy nền còn dở
  c.stdout.setEncoding('utf8'); c.stderr.setEncoding('utf8');
  c.stderr.on('data', d => err += d);
  c.stdout.on('data', d => {
    canhKet();
    buf += d; let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      let o; try { o = JSON.parse(line); } catch { continue; }
      if (o.type === 'rate_limit_event') mucDung(p, { rate_limit_info: o.rate_limit_info || o.rate_limit });
      if (o.type === 'assistant') for (const b of o.message.content || []) {
        if (b.type === 'text' && b.text.trim()) {
          cuoi = b.text.replace(/^.*\[\[TIEN-DO\]\].*$/gm, '').trim() || cuoi; phat({ k: 'em', t: b.text }); findFiles(p, b.text);
        }
        if (b.type === 'tool_use') {
          const inp = b.input || {};
          phat({ k: 'tool', n: b.name, t: String(inp.description || inp.file_path || inp.pattern || inp.command || b.name).slice(0, 200) });
          findFiles(p, JSON.stringify(inp).replace(/\\\\/g, '\\'));
        }
      }
      if (o.type === 'control_request' && o.request?.subtype === 'can_use_tool') {
        p.ask.set(o.request_id, { inp: o.request.input || {}, c });
        phat({ k: 'hoi', id: o.request_id, n: o.request.tool_name, ...xinPhep(p, o.request) });
        emit(p, { k: 'state', t: 'cho' });
      }
      if (o.type === 'system' && o.subtype === 'background_tasks_changed') nen = (o.tasks || []).length;
      if (o.type === 'result') { xong = true; if (o.is_error) hong = String(o.result || o.subtype || 'Claude error'); if (!nen) c.stdin.end(); } // còn việc nền thì giữ kênh duyệt quyền, không là "Stream closed"
    }
  });
  c.on('error', e => { err += e.message; });
  c.on('close', code => {
    clearTimeout(im);
    p.phu.delete(t.id);
    for (const [id, a] of p.ask) if (a.c === c) p.ask.delete(id);
    jobs.resolve(p, a => a.task === t.id && ['permission', 'stuck'].includes(a.kind));
    // Sếp bấm Tạm dừng: giữ lại tin theo đúng thứ tự giao, không để mất
    if (lan.dung === 'tam') {
      Object.assign(t, { status: 'queue', phu: false }); jobs.save(p);
      const i = p.queue.findIndex(x => x.created > t.created), tin = { id: t.id, text, due: t.due, created: t.created };
      luuHang(p, i < 0 ? [...p.queue, tin] : [...p.queue.slice(0, i), tin, ...p.queue.slice(i)]);
      phat({ k: 'go' }); // gỡ bong bóng cũ: lúc chạy lại tin sẽ hiện lại đúng một lần
    } else {
      const loi = !lan.dung && (hong || code !== 0 || !xong);
      t.status = lan.dung ? 'stop' : loi ? 'error' : 'done';
      t.duration = Date.now() - t.start; if (t.status === 'done') t.end = Date.now();
      jobs.save(p);
      if (loi) { const raw = hong || err || 'code ' + code; phat({ k: 'loi', t: (/quota|rate.?limit|usage limit/i.test(raw) ? 'Limit reached' : 'Side session failed') + ' · ' + raw.slice(-600) }); }
      else if (t.status === 'done') { (p.ghiPhu ??= []).push('- You asked: ' + t.title + '\n  Answered: ' + cuoi.slice(0, 800)); if (Date.now() - lastPoll > 10000) toast('Done: ' + tenBao(p), (cuoi || t.title).slice(0, 160)); }
    }
    // làn song song là việc cuối cùng xong thì cũng phải vào chờ thẩm định
    if (!p.proc && !p.phu.size && !p.queue.length && t.status === 'done' && p.state !== 'loi' && xongViec(t, cuoi)) cfg(p, { choTD: true });
    if (!p.proc) { if (!p.phu.size) emit(p, { k: 'state', t: t.status === 'error' ? 'loi' : lan.dung === 'tam' ? 'tam' : 'xong' }); if (!lan.dung) tiep(p); }
    else dayLan(p);
  });
}
// "làm đến cùng" thì không dừng lại xin quyền; đổi về kiểu khác là trả lại đúng chế độ duyệt cũ
const quyen = cf => cf.kieu === 'tudong' ? 'tu' : cf.mode;
// lời dặn riêng của người dùng (tài khoản, trình duyệt, thói quen) nằm ở rieng.json
const CHROME_SEP = RIENG.loiDanThem ? '\n' + RIENG.loiDanThem : '';
function argsClaude(p, sid) {
  const cf = cfg(p);
  const args = ['-p', '--chrome', '--input-format', 'stream-json', '--output-format', 'stream-json', '--verbose', '--model', cf.model, '--append-system-prompt', LUAT + nhanh.loiDan(p) + '\n- You and the user share one screen. The file the user is viewing (or the open web page) is recorded in ' + path.join(p.dir, '.dang-xem.json') + ': read it when the user says "this one", "this spot", "this version". Images the user sends with red numbers are annotated points with notes: fix each one by number, then show the new version (give the path).' + doiText(p) + cnText(p) + webText(p) + CHROME_SEP];
  if (quyen(cf) === 'tu') args.push('--dangerously-skip-permissions');
  else args.push('--permission-mode', quyen(cf) === 'sua' ? 'acceptEdits' : 'default', '--permission-prompt-tool', 'stdio');
  if (sid) args.push('--resume', sid);
  return args;
}

// ---------- chạy Claude ----------
let pidClaude = { t: 0, v: new Set() };
let pidCheck;
function checkPids(){
  if(Date.now()-pidClaude.t<9000)return Promise.resolve();
  if(!pidCheck)pidCheck=new Promise(resolve=>{
    execFile('tasklist',['/FI','IMAGENAME eq claude.exe','/FO','CSV','/NH'],{windowsHide:true,timeout:5000},(err,out)=>{
      if(!err)pidClaude={t:Date.now(),v:new Set([...out.matchAll(/^"claude\.exe","(\d+)"/gim)].map(m=>+m[1]))};
      resolve();
    })
  }).catch(()=>{}).finally(()=>{pidCheck=null});
  return pidCheck;
}
function sessions(lock=false) {
  const out = [];
  let fl = []; try { fl = fs.readdirSync(SESS); } catch {}
  for (const f of fl) {
    if (!f.endsWith('.json')) continue;
    let s; try { s = JSON.parse(fs.readFileSync(path.join(SESS, f), 'utf8')); } catch { continue; }
    if (!s.pid || !/^[\w-]{8,64}$/.test(String(s.sessionId)) || !['interactive', 'bg'].includes(s.kind)) continue;
    if (Date.now() - s.updatedAt > 30 * 86400000) continue;
    try { process.kill(s.pid, 0); } catch { continue; }
    // Khi chưa xác minh được PID mới, vẫn bảo vệ phiên khỏi hai nơi ghi cùng lúc.
    if(!pidClaude.v.has(s.pid)&&!(lock&&(s.updatedAt>=pidClaude.t||Date.now()-pidClaude.t>9000)))continue;
    out.push(s);
  }
  return out;
}
// thông báo Windows: nhánh ghi kèm dự án chính và dấu ⑂
const tenBao = p => { const c = cfg(p); return c.cha && ps[c.cha] ? cfg(ps[c.cha]).ten + ' › ⑂ ' + c.ten : c.ten; };
function toast(tieuDe, noiDung) {
  const sc = `[Windows.UI.Notifications.ToastNotificationManager, Windows.UI.Notifications, ContentType = WindowsRuntime] | Out-Null
$x=[Windows.UI.Notifications.ToastNotificationManager]::GetTemplateContent('ToastText02');$t=$x.GetElementsByTagName('text')
$t.Item(0).AppendChild($x.CreateTextNode($env:TOAST_T))|Out-Null;$t.Item(1).AppendChild($x.CreateTextNode($env:TOAST_M))|Out-Null
[Windows.UI.Notifications.ToastNotificationManager]::CreateToastNotifier('{1AC14E77-02E7-4E5D-B744-2EB1AE5198B7}\\WindowsPowerShell\\v1.0\\powershell.exe').Show([Windows.UI.Notifications.ToastNotification]::new($x))`;
  execFile('powershell', ['-NoProfile', '-Command', sc], { windowsHide: true, timeout: 15000, env: { ...process.env, TOAST_T: tieuDe, TOAST_M: noiDung } }, () => {});
}
let lastPoll = 0;
function luuHang(p, a) {
  const f = path.join(p.dir, '.hang.json'), tmp = f + '.' + crypto.randomUUID();
  try {
    fs.writeFileSync(tmp, JSON.stringify(a), { flag: 'wx' });
    fs.renameSync(tmp, f);
  } catch (e) {
    try { fs.unlinkSync(tmp); } catch {}
    throw e;
  }
  p.queue = a;
}
function tiep(p, tay) {
  if (BQ && !BQ.status().active) return;
  if (p.proc || !p.queue.length) return;
  const ly = chan(p);
  if(ly){
    const t=p.tasks.find(t=>t.id===p.queue[0].id);
    if(!p.alerts.some(a=>a.task===t?.id&&a.text===ly))jobs.alert(p,'error',ly,t);
    return false;
  }
  const phanh = !tay && dongCo(cfg(p).model).loai === 'claude' ? hanMuc.xem().phanh : '';
  if (phanh) { if (p.phanh !== phanh) { p.phanh = phanh; emit(p, { k: 'ghi', t: phanh + ' · queued messages have not run yet.' }); } return false; }
  p.phanh = '';
  const [tin, ...con] = p.queue;
  luuHang(p, con);
  run(p, tin.text,p.tasks.find(t=>t.id===tin.id));
  dayLan(p); // các tin giữ còn lại chạy cùng lúc, không xếp lượt
  return true;
}
function ngat(p, lyDo) {
  const c = p.proc;
  p.ngat = c.muonNgat = lyDo;
  execFile('taskkill', ['/pid', String(c.pid), '/T', '/F'], { windowsHide: true }, e => {
    // taskkill /T hay báo lỗi vì một tiến trình con đã tự thoát: chờ 15 giây (máy đang dựng video thì taskkill chậm), còn sống thật mới báo
    if (e && p.proc === c) setTimeout(() => {
      if (p.proc !== c || c.exitCode !== null || c.signalCode !== null) return;
      p.ngat = '';
      emit(p, { k: 'loi', t: 'Could not interrupt the current turn. The message is kept and runs when this turn ends.' });
    }, 15000);
  });
}
// đưa một tin vào đúng tiến trình đang ngồi chờ hẹn, lịch hẹn không mất
function bom(p, c, text) {
  if (hetHan(p)) return;
  c.choHen = false; p.t0 = Date.now(); p.pulse = Date.now();
  emit(p, { k: 'sep', t: text });
  c.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: text + '\n\n[App note] ' + dan(text, cfg(p).kieu) } }) + '\n');
}
function bomHang(p, c) {
  if (!c.choHen || p.ngat || !p.queue.length || !c.stdin.writable) return false;
  const [tin, ...con] = p.queue; luuHang(p, con);
  const t = p.tasks.find(t => t.id === tin.id); if (t) { t.status = 'done'; t.end = Date.now(); jobs.save(p); }
  bom(p, c, tin.text); return true;
}
function mucDung(p, o) {
  const u = o.usage, m = {};
  if (Number.isFinite(u?.input_tokens)) {
    m.token = u.input_tokens + (u.cache_creation_input_tokens || 0) + (u.cache_read_input_tokens || 0);
  } else if (Number.isFinite(u?.total_tokens) && Number.isFinite(u.output_tokens)) m.token = u.total_tokens - u.output_tokens;
  const info = o.rate_limit_info || o.rate_limit;
  if (typeof info?.status === 'string') { m.han = info.status; if (dongCo(cfg(p).model).loai === 'claude') hanMuc.ghiNhan(info); }
  if(m.han==='rejected')p.failure='Limit reached · '+JSON.stringify(info).slice(0,480);
  if (Object.keys(m).length) emit(p, { k: 'muc', muc: m });
}
function xinPhep(p, r) {
  const a = r.input || {}, f = String(a.file_path || '');
  if (r.tool_name === 'Bash') return { t: String(a.command || '') };
  if (r.tool_name === 'Edit') return { t: f, cu: a.old_string || '', moi: a.new_string || '', tatCa: !!a.replace_all };
  if (r.tool_name === 'Write') {
    let cu = null;
    try {
      const root = fs.realpathSync(cfg(p).folder), file = path.resolve(root, f);
      if (trong(root, file) && !path.relative(root, file).includes(':')) {
        if (!fs.existsSync(file)) cu = '';
        else if (trong(root, fs.realpathSync(file))) {
          const st = fs.statSync(file);
          if (st.isFile() && st.size <= 1024 * 1024) cu = fs.readFileSync(file, 'utf8');
        }
      }
    } catch {}
    return { t: f, cu, moi: a.content || '' };
  }
  return { t: JSON.stringify(a, null, 2) };
}
function trong(root, file) {
  const rel = path.relative(root, file);
  return !!rel && !path.isAbsolute(rel) && rel !== '..' && !rel.startsWith('..' + path.sep);
}
function ketThuc(p, code, err) {
  for (const [id, a] of p.ask) if (a.c === p.proc) p.ask.delete(id);
  if (!p.ngat && code && p.proc?.muonNgat) p.ngat = p.proc.muonNgat;
  p.proc = null;
  const doi = p.doiPhien; p.doiPhien = false;
  if (p.ngat) {
    const lyDo = p.ngat; p.ngat = '';
    jobs.finish(p,lyDo==='tam'?'pause':'stop');
    emit(p, { k: 'state', t: p.phu.size && lyDo !== 'tam' ? 'lam' : lyDo === 'tam' ? 'tam' : 'san' });
    if (lyDo === 'gui') tiep(p, true);
    return;
  }
  if(code===null||p.failure||p.denied&&!p.lastEm)code=code||1;
  if(code){
    const raw=p.failure||err||(p.denied?'You denied permission':'No details');
    const why=/quota|rate.?limit|usage limit/i.test(raw)?'Limit reached':p.denied?'Stopped: permission denied':'Session error (code '+code+')';
    if(!p.alerts.some(a=>a.task===p.current?.id&&a.text===raw))emit(p,{k:'loi',t:why+' · '+raw.slice(-600)});
  }
  const viecVua = p.current;
  jobs.finish(p,code?'error':'done');
  if (doi) {
    if (!code && p.lastEm) { cfg(p, { mangTheo: p.lastEm.slice(0, 12000), phienCu: p.session }); emit(p, { k: 'session', t: '' }); emit(p, { k: 'ghi', t: 'Started a new session. Next turn I will carry the summary above.' }); }
    else emit(p, { k: 'ghi', t: 'Could not summarize; kept the old session.' });
  }
  if (!code) emit(p, { k: 'bao', t: p.lastEm.length > 1500 ? p.lastEm.slice(0, 1500) + '…' : p.lastEm, giay: Math.round((Date.now() - p.t0) / 1000), nfile: p.nfile });
  emit(p, { k: 'state', t: p.phu.size ? 'lam' : code ? 'loi' : 'xong' });
  // làm xong, không còn việc xếp hàng: chuyển sang chờ Sếp thẩm định
  if (!code && !doi && !p.queue.length && !p.phu.size && (xongViec(viecVua, p.lastEm) || p.choTruoc && !viecVua?.buoc)) cfg(p, { choTD: true });
  if (!code && Date.now() - lastPoll > 10000) toast('Done: ' + tenBao(p), (p.lastEm || 'I have finished the task.').slice(0, 160));
  tiep(p);
}
function run(p,text,t){
  if (hetHan(p)) return;
  p.daBaoDung = new Set();
  phienBan.chupTruoc(p.dir, p.files);
  jobs.start(p,text,t);
  try{launch(p,text)}catch(e){ketThuc(p,1,e.message)}
}
function launch(p, text) {
  if (cfg(p).luuTru) cfg(p, { luuTru: false });
  p.choTruoc = cfg(p).choTD === true; if (cfg(p).choTD !== false) cfg(p, { choTD: false }); // giao việc mới thì rời tab Thẩm định
  const dc = dongCo(cfg(p).model);
  if (dc.loai === 'codex') return runCodex(p, text);
  if (dc.loai === 'lenh') return runLenh(p, text, dc);
  return runClaude(p, text);
}
function batDauNgoai(p, text) { p.t0 = Date.now(); p.nfile = 0; p.lastEm = ''; emit(p, { k: 'sep', t: text }); emit(p, { k: 'state', t: 'lam' }); }
function dauViec(p, text) { return LUAT + cnText(p) + webText(p) + doiText(p).replace(/\\n/g, '\n') + '\n\n' + text; }
const danThem = cf => KIEU[cf.kieu] ? '\n\n[App note] ' + KIEU[cf.kieu] : '';
function runCodex(p, text) {
  if (hetHan(p)) return;
  const cf = cfg(p); batDauNgoai(p, text);
  const sb = quyen(cf) === 'tu' ? 'danger-full-access' : quyen(cf) === 'sua' ? 'workspace-write' : 'read-only';
  const ts = ['exec']; if (/^[a-zA-Z0-9_-]+$/.test(cf.codexSid || '')) ts.push('resume', cf.codexSid);
  ts.push('-c', 'windows.sandbox=unelevated', '-c', 'sandbox_mode=' + sb, '-c', 'approval_policy=never', '--skip-git-repo-check', '--json', '-');
  const env = { ...process.env }; delete env.NO_COLOR;
  const c = p.proc = spawn('codex ' + ts.join(' '), { shell: true, cwd: cf.folder, env, windowsHide: true });
  c.stdin.on('error', () => {});
  c.stdin.end((/^[a-zA-Z0-9_-]+$/.test(cf.codexSid || '') ? RULE+'\n'+TIEN+'\n'+text : dauViec(p, text))+jobs.deadline(p.current)+danThem(cf));
  let buf = '', err = '';
  c.stdout.setEncoding('utf8'); c.stderr.setEncoding('utf8');
  c.stderr.on('data', d => err += d);
  c.stdout.on('data', d => {
    buf += d; let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      let o; try { o = JSON.parse(line); } catch { continue; }
      if (o.usage || o.rate_limit_info || o.rate_limit) mucDung(p, o);
      if (/^[a-zA-Z0-9_-]+$/.test(o.thread_id || '')) cfg(p, { codexSid: o.thread_id });
      p.pulse=Date.now();
      if(o.type==='turn.failed')p.failure=String(o.error?.message||o.message||'Codex turn failed');
      const it = o.item || {};
      if(it.type==='collab_tool_call'){if(o.type==='item.started')p.workers[it.id]=it.agent_nickname||it.agent_role||it.tool;else delete p.workers[it.id];workersChanged(p)}
      if (o.type === 'item.completed' && it.type === 'agent_message' && it.text) { p.lastEm = String(it.text).replace(/^.*\[\[TIEN-DO\]\].*$/gm, '').trim() || p.lastEm; emit(p, { k: 'em', t: it.text }); findFiles(p, it.text); }
      else if (o.type === 'item.started' && it.type === 'command_execution') emit(p, { k: 'tool', n: 'Shell', t: String(it.command || '').slice(0, 200) });
      else if (o.type === 'item.completed' && it.type === 'file_change') { const f = (it.changes || []).map(x => x.path).join(', '); emit(p, { k: 'tool', n: 'Edit file', t: f.slice(0, 200) }); findFiles(p, f); }
      else if (o.type === 'item.started' && it.type && !/^(agent_message|reasoning|command_execution|file_change)$/.test(it.type)) emit(p, { k: 'tool', n: it.type, t: String(it.tool || it.query || it.type).slice(0, 200) });
      else if (o.type === 'turn.failed' || o.type === 'error') err += String((o.error && o.error.message) || o.message || '') + '\n';
    }
  });
  c.on('error', e => { err += e.message; });
  c.on('close', code => ketThuc(p, code, err));
}
function runLenh(p, text, dc) {
  if (hetHan(p)) return;
  const cf = cfg(p); batDauNgoai(p, text);
  const c = p.proc = spawn(dc.lenh, { shell: true, cwd: cf.folder, windowsHide: true });
  c.stdin.on('error', () => {});
  c.stdin.end(dauViec(p, text)+jobs.deadline(p.current)+danThem(cf));
  let out = '', err = '';
  c.stdout.setEncoding('utf8'); c.stderr.setEncoding('utf8');
  c.stdout.on('data', d => out += d); c.stderr.on('data', d => err += d);
  c.on('error', e => { err += e.message; });
  c.on('close', code => { if (out.trim()) { p.lastEm = out.trim(); emit(p, { k: 'em', t: out.trim() }); findFiles(p, out); } ketThuc(p, code, err); });
}
function runClaude(p, text) {
  if (hetHan(p)) return;
  const cf = cfg(p);
  p.t0 = Date.now(); p.nfile = 0; p.lastEm = '';
  emit(p, { k: 'sep', t: text }); emit(p, { k: 'state', t: 'lam' });
  const args = argsClaude(p, p.session);
  const env = { ...process.env };
  for (const k of Object.keys(env)) if (/^(CLAUDECODE|CLAUDE_CODE_|ANTHROPIC_API_KEY|NO_COLOR)/.test(k)) delete env[k];
  const c = p.proc = spawn(CLAUDE, args, { cwd: cf.folder, env, windowsHide: true });
  c.stdin.on('error', () => {});
  c.claude=true;
  const mang = !p.session && cf.mangTheo ? '[Summary of this project’s previous session]\n' + cf.mangTheo + '\n\n[New task]\n' : '';
  c.stdin.write(JSON.stringify({ type: 'user', message: { role: 'user', content: mang+(p.ghiPhu?.length ? '[Meanwhile the side session finished these, do not redo]\n' + p.ghiPhu.splice(0).join('\n') + '\n\n[New task]\n' : '')+text+jobs.deadline(p.current)+(p.doiPhien ? '' : '\n\n[App note] '+dan(text, cf.kieu)) } }) + '\n');
  let buf = '', err = '';
  c.stdout.setEncoding('utf8'); c.stderr.setEncoding('utf8');
  c.stderr.on('data', d => err += d);
  c.stdout.on('data', d => {
    buf += d; let i;
    while ((i = buf.indexOf('\n')) >= 0) {
      const line = buf.slice(0, i); buf = buf.slice(i + 1);
      let o; try { o = JSON.parse(line); } catch { continue; }
      p.pulse=Date.now();
      if (o.type === 'system' && o.subtype === 'init') dayLan(p);
      if(o.type==='user'&&Array.isArray(o.message?.content))for(const b of o.message.content)if(b.type==='tool_result'&&p.workers[b.tool_use_id]){delete p.workers[b.tool_use_id];workersChanged(p)}
      if (o.parent_tool_use_id == null) {
        if (o.type === 'rate_limit_event') mucDung(p, { rate_limit_info: o.rate_limit_info || o.rate_limit });
        const u = o.type === 'assistant' && o.message?.usage;
        if (Number.isFinite(u?.input_tokens)) emit(p, { k: 'muc', muc: { token:
          u.input_tokens + (u.cache_read_input_tokens || 0) + (u.cache_creation_input_tokens || 0) + (u.output_tokens || 0) } });
      }
      if (o.session_id && o.session_id !== p.session) { emit(p, { k: 'session', t: o.session_id }); if (cfg(p).mangTheo) cfg(p, { mangTheo: '' }); dayLan(p); }
      if (o.type === 'assistant') for (const b of o.message.content || []) {
        if (b.type === 'text' && b.text.trim()) { p.lastEm = b.text.replace(/^.*\[\[TIEN-DO\]\].*$/gm, '').trim() || p.lastEm; emit(p, { k: 'em', t: b.text }); findFiles(p, b.text); }
        if (b.type === 'tool_use') {
          const inp = b.input || {};
          if(['Task','Agent'].includes(b.name)){
            p.workers[b.id]=[inp.name,inp.subagent_type,inp.description].filter(Boolean).join(' ');workersChanged(p);
          }
          emit(p, { k: 'tool', n: b.name, t: String(inp.description || inp.file_path || inp.pattern || inp.command || b.name).slice(0, 200) });
          findFiles(p, JSON.stringify(inp).replace(/\\\\/g, '\\'));
        }
      }
      if (o.type === 'control_request' && o.request?.subtype === 'can_use_tool') {
        const r = o.request, inp = r.input || {};
        p.ask.set(o.request_id, { inp, c });
        emit(p, { k: 'hoi', id: o.request_id, n: r.tool_name, ...xinPhep(p, r) });
        emit(p, { k: 'state', t: 'cho' });
      }
      if (o.type === 'system' && o.subtype === 'background_tasks_changed') c.nen = (o.tasks || []).length;
      if (o.type === 'result' && o.is_error) p.failure=String(o.result||o.subtype||'Claude error');
      henGio.ghi(c, o);
      if (o.type === 'system' && o.subtype === 'init') c.choHen = false;
      // mở lại phiên có việc nền cũ: claude trả 'result' cho thông báo đó trước rồi mới tới tin của Sếp.
      // Đóng stdin ngay thì lượt sau mất kênh duyệt quyền ("Stream closed"): chờ 5 giây, có lượt mới thì thôi.
      if (o.type === 'assistant' || o.type === 'control_request' || (o.type === 'system' && o.subtype === 'init')) clearTimeout(c.dong);
      if (o.type === 'result' && !c.nen) { // như làn song song: còn việc nền thì giữ kênh duyệt quyền
        const moc = henGio.cho(c);
        if (!moc) { clearTimeout(c.dong); c.dong = setTimeout(() => c.stdin.end(), 5000); }
        else {
          c.choHen = true;
          emit(p, { k: 'ghi', t: 'I have a timer set to continue by myself; the session is still open. You can message me now.' });
          // lịch lặp giữ phiên nhiều ngày: báo kết quả ngay từng lượt, đừng đợi phiên đóng
          if (!p.failure && p.lastEm) {
            emit(p, { k: 'bao', t: p.lastEm.slice(0, 1500), giay: Math.round((Date.now() - p.t0) / 1000), nfile: p.nfile });
            if (Date.now() - lastPoll > 10000) toast('Turn finished: ' + tenBao(p), p.lastEm.slice(0, 160));
          }
          else if (p.failure) { // lượt này lỗi mà phiên còn mở: phải báo ngay, đừng im
            emit(p, { k: 'loi', t: 'The last turn failed, the timer is still set · ' + p.failure.slice(-600) });
            toast('Error: ' + tenBao(p), p.failure.slice(-160));
          }
          p.failure = '';
          bomHang(p, c);
        }
      }
    }
  });
  // hẹn đã qua hoặc đã huỷ mà không có lượt mới thì đóng phiên
  const canh = setInterval(() => { if (!bomHang(p, c) && c.choHen && !c.nen && !henGio.cho(c)) { c.choHen = false; c.stdin.end(); } }, 15e3);
  c.on('error', e => { err += e.message; });
  c.on('close', code => { clearInterval(canh); ketThuc(p, code, err); });
}

let cpuCu = null;
function cpu() {
  const t = require('os').cpus().reduce((a, c) => { const tong = Object.values(c.times).reduce((x, y) => x + y, 0); return [a[0] + c.times.idle, a[1] + tong]; }, [0, 0]);
  const cu = cpuCu; cpuCu = t;
  return cu && t[1] > cu[1] ? Math.round(100 * (1 - (t[0] - cu[0]) / (t[1] - cu[1]))) : null;
}

// ---------- nhập phiên PowerShell ----------
const lichSu = require('./lich-su');
function nhap(s) {
  for (const q of Object.values(ps)) if (q.session === s.sessionId) return null;
  let nhan = ''; try { nhan = fs.readFileSync(path.join(HOME, '.claude', 'cache', 'ten-tab', s.sessionId + '.txt'), 'utf8').replace(/^\uFEFF/, '').split('\n')[0].trim().slice(0, 80); } catch {}
  const ten = nhan || s.name || path.basename(s.cwd || '') || 'phien';
  const p = get(freeId(slug(ten)));
  cfg(p, { ten, folder: s.cwd || HOME });
  emit(p, { k: 'session', t: s.sessionId, ts: s.updatedAt });
  const h = lichSu(s.sessionId);
  for (const e of h) emit(p, e);
  for (const e of h.slice(-12)) if (e.k === 'em') findFiles(p, e.t);
  emit(p, { k: 'ghi', ts: s.updatedAt, t: 'Imported from PowerShell on ' + new Date().toLocaleDateString('en-GB') + '. I remember the whole old conversation; just send a message.' });
  return p.id;
}

// ---------- tab Windows Terminal ----------
let phienCache = { t: 0, v: [] }, phienDang = null;
const docTab = () => new Promise(ok => execFile('powershell', ['-NoProfile', '-File', path.join(ROOT, 'tab-terminal.ps1')],
  { windowsHide: true, timeout: 15000, maxBuffer: 4e6 }, (e, so) => { try { ok(JSON.parse(so)); } catch { ok(null); } }));
const bo = s => s.normalize('NFC').replace(/^[^\p{L}\p{N}]+/u, '').trim();
async function phien() {
  if (Date.now() - phienCache.t < 4000) return phienCache.v;
  if (phienDang) return phienDang;
  return phienDang = (async () => {
    const [tabs] = await Promise.all([docTab(),checkPids()]), dung = new Set();
    const kq = sessions().sort((a, b) => b.updatedAt - a.updatedAt).map(s => {
      const ten = s.name || path.basename(s.cwd || '') || String(s.pid);
      const t = (tabs || []).find(x => !dung.has(x.hwnd + x.tab) && bo(x.tab) === bo(ten));
      if (t) dung.add(t.hwnd + t.tab);
      let tt = s.status === 'busy' ? 'chay' : 'dung';
      const g = t && [...t.tab][0];
      if (g && /[\u25D0-\u25D3]/.test(g)) tt = 'chay'; else if (g === '\u2733') tt = 'dung';
      if (t && /^(\uD83D\uDD34|\uD83D\uDD14)/.test(t.tab)) tt = 'cho';
      return { pid:s.pid,sid: s.sessionId, ten, cwd: s.cwd || '', thuMuc: path.basename(s.cwd || '') || s.cwd || '', tt, loai: s.kind,
        phut: Math.max(0, Math.round((Date.now() - s.updatedAt) / 60000)), hwnd: t ? t.hwnd : 0, tab: t ? t.tab : '' };
    });
    phienCache = { t: Date.now(), v: kq }; phienDang = null; return kq;
  })();
}

// ---------- khởi động: nạp mọi dự án, xử lý việc bị ngắt ----------
fs.mkdirSync(DA, { recursive: true });
for (const d of fs.readdirSync(DA)) if (/^[a-z0-9-]+$/.test(d) && fs.statSync(path.join(DA, d)).isDirectory()) get(d);
// giao một việc do app tự sinh (nhánh): chạy ngay, đang bận thì mở làn song song
function giaoViec(p, text) {
  if (p.proc?.choHen && p.proc.stdin.writable) return bom(p, p.proc, text);
  if (p.state === 'tam' && !p.proc) { const tin = { id: crypto.randomUUID(), text, created: Date.now() }; luuHang(p, [...p.queue, tin]); jobs.create(p, text, undefined, tin.id, tin.created); return; }
  if (moSongSong(p)) return chayLan(p, text, jobs.create(p, text));
  const ly = chan(p), t = jobs.create(p, text);
  if (!ly) return run(p, text, t);
  if (coThuMuc(p)) return chayLan(p, text, t); // phiên đang mở ở PowerShell: agent khác nhận, chạy bản tách
  t.status = 'error'; jobs.save(p); emit(p, { k: 'ghi', t: ly });
}
const nhanh = lapNhanh({ ps, get, cfg, emit, giaoViec, freeId, slug });
setInterval(() => { try { nhanh.tick(); } catch (e) { console.error(e); } }, 20e3).unref();
function xuLyNgat() {
  let luot = 0;
  const gian = () => 3000 + 8000 * luot++;
  for (const p of Object.values(ps)) if ((p.state === 'lam' || p.state === 'cho') && !p.current && p.tasks.some(t => t.phuChet)) {
    for (const t of p.tasks) delete t.phuChet;
    jobs.save(p); emit(p, { k: 'state', t: 'xong' });
  } else if (p.state === 'lam' || p.state === 'cho') {
    emit(p, { k: 'loi', t: 'The computer shut down or the app stopped while I was working. This task was interrupted midway.' });
    jobs.finish(p,'error');
    emit(p, { k: 'state', t: 'ngat' });
    if (cfg(p).tuTiep) setTimeout(() => { if (!p.proc && p.state === 'ngat') { const ly = chan(p), phanh = dongCo(cfg(p).model).loai === 'claude' ? hanMuc.xem().phanh : ''; if (ly) emit(p, { k: 'loi', t: ly }); else if (phanh) emit(p, { k: 'ghi', t: phanh + ' · not resumed automatically; message me when needed.' }); else run(p, TIEP); } }, gian());
  } else if (p.state !== 'tam' && p.queue.length && cfg(p).tuTiep && !cfg(p).luuTru) {
    setTimeout(() => { if (p.state !== 'tam' && !cfg(p).luuTru && cfg(p).tuTiep) tiep(p); }, gian());
  }
}

// ---------- HTTP ----------
// xong một giai đoạn mới đưa vào Thẩm định: thanh tiến độ đã ✅ hết; không có thanh thì phải có tệp giao ra. Trả lời vặt thì không
const xongViec = (t, baoCao) => t?.buoc ? t.buoc[0] === t.buoc[1] : /(?<![A-Za-z])[A-Za-z]:[\\/][^\n"'`<>|*?]+?\.[A-Za-z0-9]{2,5}(?!\w)/.test(baoCao || '');
const coThuMuc = p => { try { return fs.statSync(cfg(p).folder).isDirectory(); } catch { return false; } };
function chan(p) {
  const live = sessions(true).find(s => s.sessionId === p.session);
  if (live) return 'This session is still open in PowerShell (“' + live.name + '”). Close that tab and send again, so two places do not overwrite one conversation.';
  try { if (!fs.statSync(cfg(p).folder).isDirectory()) throw 0; } catch { return 'Project folder no longer exists: ' + cfg(p).folder; }
  return '';
}
const body = (req, res, cb) => {
  const a = []; let n = 0;
  req.on('data', d => { n += d.length; if (n > 30e6) req.destroy(); else a.push(d); });
  req.on('end', async () => { let j = null; try { j = JSON.parse(Buffer.concat(a)); } catch {} try { await cb(j); } catch (e) { console.error(e); res.writeHead(500).end(); } });
};
const json = (res, v, code = 200) => { res.writeHead(code, { 'content-type': 'application/json' }); res.end(JSON.stringify(v)); };
const item = p => {
  const c = cfg(p), live = p.proc ? undefined : phienCache.v.find(x => x.sid === p.session); // app đang chạy thì tiến trình của chính app không tính là PowerShell
  return { ...nhanh.tomTat(p), nhom:c.nhom, workers:Object.values(p.workers||{}), alerts:p.alerts.filter(a=>!/^This session is still open/.test(a.text)), tasks:p.tasks.map(({text,progress,...t})=>t), id: p.id, ten: c.ten, state: p.state, viec: p.state === 'lam' ? p.viec : '', t0: p.state === 'lam' ? p.t0 : 0, hen: !!p.proc?.choHen, last: p.last,
    bao: p.bao ? { t: p.bao.t, giay: p.bao.giay, nfile: p.bao.nfile, ts: p.bao.ts } : null, mode: c.mode, kieu: c.kieu || 'can', folder: c.folder, model: c.model,
    tuTiep: c.tuTiep, luuTru: c.luuTru,
    // dự án cũ chưa có cờ: chỉ lấy những việc xong trong 24 giờ qua
    choTD: c.choTD ?? (p.state === 'xong' && Date.now() - p.last < 86400000), hang: p.queue.length, token: p.token, han: p.han,
    tin: p.queue.map(x => ({ id: x.id, text: x.text.slice(0, 500) + (x.text.length > 500 ? '…' : '') })),
    live: live ? { hwnd: live.hwnd, tab: live.tab, ten: live.ten, tt: live.tt } : null };
};
const validDue=n=>Number.isSafeInteger(n)&&n>0&&n<8640000000000000;
setInterval(()=>{for(const p of Object.values(ps))jobs.tick(p)},1000).unref();
const lapDuAn = require('./thao-luan.js')({ ROOT, GOC: path.join(DATA, 'nhap-du-an'), CLAUDE, CN, json, body, get, freeId, slug, cfg, phanTich, dongCoList });
const duyetTm = require('./thu-muc.js')({ json });
// Agent chỉ được gọi: tạo ảnh và đọc kho. Duyệt quyền, đổi chế độ, giao việc, đọc luồng sự kiện (có mã yêu cầu quyền) phải có khoá giao diện.
const canKhoa = (req, u) => u.pathname.startsWith('/api/') && (u.pathname === '/api/events' || (!['GET', 'HEAD'].includes(req.method) && u.pathname !== '/api/anh'));
const dungKhoa = k => typeof k === 'string' && k.length === KHOA.length && crypto.timingSafeEqual(Buffer.from(k), Buffer.from(KHOA));
const handle = (req, res) => {
  const host = `127.0.0.1:${PORT}`;
  if ((req.url.startsWith('/api/') && !['same-origin', 'none', undefined].includes(req.headers['sec-fetch-site'])) ||
      req.headers.host !== host || (req.method === 'POST' && req.headers.origin !== 'http://' + host)) return res.writeHead(403).end();
  const u = new URL(req.url, 'http://' + host);
  if (canKhoa(req, u) && !dungKhoa(req.headers['x-blv-khoa'] || u.searchParams.get('k'))) return res.writeHead(401).end();
  if (BQ) {
    // Bản phát hành: đọc cũng phải có khoá. Ảnh/video trình duyệt tự tải dùng cookie chỉ-đọc.
    const doc = crypto.createHash('sha256').update(KHOA + 'read').digest('hex'), ten = 'aiws' + PORT + '=';
    const coKhoa = dungKhoa(req.headers['x-blv-khoa'] || u.searchParams.get('k'));
    if (coKhoa) res.setHeader('set-cookie', ten + doc + '; HttpOnly; SameSite=Strict; Path=/api/');
    if (u.pathname.startsWith('/api/') && u.pathname !== '/api/kho' && ['GET', 'HEAD'].includes(req.method) && !coKhoa && !String(req.headers.cookie || '').split('; ').includes(ten + doc)) return res.writeHead(401).end();
    if (u.pathname === '/license-ui.js') return res.writeHead(200, { 'content-type': 'text/javascript; charset=utf-8' }).end(fs.readFileSync(path.join(ROOT, 'license-ui.js')));
    if (u.pathname === '/api/license' && req.method === 'GET') return json(res, { ...BQ.status(), terms: ['EULA.txt', 'PRIVACY.txt'].map(n => fs.readFileSync(path.join(ROOT, n), 'utf8')).join('\n\n') });
    if (u.pathname === '/api/license/accept' && req.method === 'POST') return json(res, BQ.accept());
    if (u.pathname === '/api/license' && req.method === 'POST') return body(req, res, b => BQ.activate(b.key) ? json(res, BQ.status()) : json(res, { loi: 'Invalid or expired licence key' }, 400));
    // Hết hạn: vẫn xem và dừng được, không chạy thêm việc.
    if (u.pathname.startsWith('/api/') && !['GET', 'HEAD'].includes(req.method) && !['/api/dung', '/api/tam'].includes(u.pathname) && !BQ.status().active) return json(res, { loi: 'Trial ended or terms not accepted' }, 402);
  }
  const page = (f, type) => { res.writeHead(200, { 'content-type': type, 'cache-control': 'no-store' }); res.end(fs.readFileSync(path.join(ROOT, f))); };
  if (u.pathname === '/') return page('app.html', 'text/html; charset=utf-8');
  if (u.pathname === '/khoa.js') return page('khoa.js', 'text/javascript; charset=utf-8');
  if (u.pathname === '/theme.css') return page('theme.css', 'text/css; charset=utf-8');
  if (u.pathname === '/theme.js') return page('theme.js', 'text/javascript; charset=utf-8');

  if (u.pathname === '/nhanh-ui.js') return page('nhanh-ui.js', 'text/javascript; charset=utf-8');
  if (u.pathname === '/thu-muc-ui.js') return page('thu-muc-ui.js', 'text/javascript; charset=utf-8');
  if (u.pathname === '/lap-du-an.js') return page('lap-du-an.js', 'text/javascript; charset=utf-8');
  if (u.pathname === '/lap-du-an.css') return page('lap-du-an.css', 'text/css; charset=utf-8');
  if (lapDuAn(req, res, u)) return;
  if (u.pathname === '/api/han-muc') return json(res, { ...hanMuc.xem(), cpu: cpu() });
  if(u.pathname==='/api/may'&&req.method==='GET'){
    res.setHeader('Cache-Control','no-store');
    const roots={};
    for(const p of Object.values(ps)){
      const pid=p.proc?.pid||phienCache.v.find(s=>s.sid===p.session)?.pid;
      if(pid)roots[pid]=p.id;
    }
    return sample(roots).then(data=>json(res,data));
  }
  if (u.pathname === '/api/tim') {
    const bd = t => String(t || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
    const q = bd(u.searchParams.get('q')).trim().slice(0, 80);
    return json(res, q.length < 2 ? [] : Object.values(ps).filter(p => bd(cfg(p).ten + ' ' + cfg(p).folder + ' ' + p.id.replace(/-/g, ' ')).includes(q) || p.events.some(e => (e.k === 'sep' || e.k === 'em') && bd(e.t).includes(q))).map(p => p.id));
  }
  if (u.pathname === '/api/ds') { lastPoll = Date.now(); return json(res, Object.values(ps).map(item)); }
  if (u.pathname === '/api/phien') return phien().then(v => json(res, v.map(x => ({ ...x, daNhap: Object.values(ps).find(q => q.session === x.sid)?.id || '' })))).catch(() => json(res, []));
  if (u.pathname === '/api/vao' && req.method === 'POST') return body(req, res, b => {
    if (!b || !Number.isInteger(b.hwnd) || typeof b.tab !== 'string' || !b.hwnd) return res.writeHead(400).end();
    execFile('powershell', ['-NoProfile', '-File', path.join(ROOT, 'tab-terminal.ps1'), '-Vao', b.tab, '-Hwnd', String(b.hwnd)],
      { windowsHide: true, timeout: 15000 }, e => res.writeHead(e ? 502 : 204).end());
  });
  if (u.pathname === '/api/nhap' && req.method === 'POST') return body(req, res, async b => {
    await checkPids();
    if (!b) return res.writeHead(400).end();
    const ds = sessions().filter(s => b.tatca || (Array.isArray(b.sids) && b.sids.includes(s.sessionId)));
    const ids = ds.map(nhap).filter(Boolean);
    json(res, { nhap: ids.length, bo: ds.length - ids.length, ids });
  });
  if (u.pathname === '/api/kho') { const k = kho(); return json(res, { skills: k.skills, agents: k.agents, repos: k.repos.map(({ ten, mo }) => ({ ten, mo })) }); }
  if (u.pathname === '/api/cau-noi' && req.method === 'GET') return CN.trangThai().then(v => json(res, v));
  if (u.pathname === '/api/cau-noi/mo' && req.method === 'POST') return body(req, res, b => {
    const kieu = ['dn', 'nen', 'ngoai'].includes(b && b.kieu) ? b.kieu : 'nen';
    CN.mo(kieu).then(() => json(res, { ok: 1 }), e => json(res, { loi: e.message }, 500));
  });
  if (u.pathname === '/api/cau-noi/kiem' && req.method === 'POST') return CN.kiemDangNhap().then(v => json(res, v), e => json(res, { loi: e.message }, 500));
  if (u.pathname === '/api/cau-noi/dong' && req.method === 'POST') return CN.dong().then(() => json(res, { ok: 1 }));
  if (u.pathname === '/api/dongco') return json(res, dongCoList().map(({ id, ten, loai }) => ({ id, ten, loai })));
  if (u.pathname === '/api/phan-tich' && req.method === 'POST') return body(req, res, b => {
    if (!b) return res.writeHead(400).end();
    json(res, phanTich(String(b.ten || '').slice(0, 80), String(b.mota || '').slice(0, 2000), String(b.model || 'sonnet')));
  });
  if (u.pathname === '/api/moi' && req.method === 'POST') return body(req, res, b => {
    const ten = b && String(b.ten || '').trim().slice(0, 80);
    if (!ten) return res.writeHead(400).end();
    const model = dongCoList().some(e => e.id === b.model) ? b.model : 'sonnet';
    const p = get(freeId(slug(ten)));
    const moi = { ten, model, mota: String(b.mota || '').slice(0, 2000) };
    if (['hoi', 'sua', 'tu'].includes(b.mode)) moi.mode = b.mode;
    cfg(p, moi);
    if (b.doi !== false) fs.writeFileSync(path.join(p.dir, 'doi-hinh.json'), JSON.stringify(phanTich(ten, moi.mota, model)));
    json(res, { id: p.id });
  });

  const id = u.searchParams.get('id') || '';
  if (!/^[a-z0-9-]{1,60}$/.test(id) || !ps[id]) return res.writeHead(404).end();
  const p = ps[id];
  if(u.pathname==='/api/thu-muc'&&req.method==='POST')return body(req,res,b=>{
    try{
      const f=fs.realpathSync(b?.file||cfg(p).folder);
      if(!p.files.has(b?.file)&&![cfg(p).folder,p.dir].some(root=>{const d=fs.realpathSync(root);return f===d||trong(d,f)}))throw Error();
      const dir=fs.statSync(f).isDirectory()?f:path.dirname(f);
      const child=spawn('explorer.exe',[dir],{stdio:'ignore',windowsHide:false});
      child.once('spawn',()=>json(res,{file:f}));
      child.once('error',()=>{if(!res.headersSent)json(res,{loi:'Could not open Explorer'},500)});
    }catch{return res.writeHead(403).end()}
  });
  if(u.pathname==='/api/viec'&&req.method==='POST')return body(req,res,b=>{
    const t=p.tasks.find(t=>t.id===b?.id);
    if(b?.ack)jobs.resolve(p,a=>a.id===b.ack&&!a.req);
    else if(!t)return res.writeHead(404).end();
    else if(b.approve){
      if(!p.files.has(b.file))return res.writeHead(400).end();
      (t.approvals??=[]).push({file:b.file,ts:Date.now()});
    }else if(b.due===null||validDue(b.due)){
      t.due=b.due;t.late=false;jobs.resolve(p,a=>a.kind==='late'&&a.task===t.id);
      if(p.current===t&&p.proc?.claude&&p.proc.stdin.writable)p.proc.stdin.write(JSON.stringify({type:'user',message:{role:'user',content:t.due?'Deadline changed '+jobs.deadline(t):'Deadline removed.'}})+'\n');
    }else return res.writeHead(400).end();
    jobs.save(p);json(res,{ok:true});
  });
  if(u.pathname==='/api/luot'){
    const id=u.searchParams.get('task');
    return json(res,p.events.filter(e=>e.task===id&&['sep','em','tool','loi'].includes(e.k)));
  }
  if (u.pathname === '/api/events') {
    res.writeHead(200, { 'content-type': 'text/event-stream', 'cache-control': 'no-store' });
    res.write('event: reset\ndata: 1\n\n');
    const ev=p.events,s0=Math.max(0,ev.length-500);
    for (const e of ev.slice(0, s0).filter(e => e.k==='file'||e.k==='hoi'&&p.ask.has(e.id)).concat(ev.slice(s0)).filter(e => e.k !== 'file' || fs.existsSync(e.t))) res.write(`data: ${JSON.stringify(e)}\n\n`);
    res.write('event: ready\ndata: 1\n\n');
    p.clients.add(res);
    return req.on('close', () => p.clients.delete(res));
  }
  if (u.pathname === '/api/anh' && req.method === 'POST') return body(req, res, b => {
    const prompt = b && String(p.tasks.find(t=>t.image&&t.id===b.retry)?.text||b.prompt||'').trim().slice(0,2000);
    if (!prompt || prompt.length < 3) return res.writeHead(400).end();
    const task=b.manual===true?jobs.create(p,prompt):p.current;
    const publish=e=>emit(p,{...e,task:task?.id});
    if(b.manual===true){
      Object.assign(task,{status:'run',image:true,start:Date.now()});jobs.save(p);
      publish({k:'sep',t:prompt});
    }
    function finishImage(error){
      if(!task?.image)return;
      task.status=error?'error':'done';task.duration=Date.now()-task.start;
      if(!error)task.end=Date.now();
      jobs.save(p);
    }
    publish({k:'tool',n:'ChatGPT',t:'Create image: '+prompt.slice(0,120)});
    CN.taoAnh({ prompt, urlCu: cfg(p).chatgptUrl, luuVao: p.dir, tien: t => publish({ k: 'tool', n: 'ChatGPT', t }) }).then(r => {
      if (r.url) cfg(p, { chatgptUrl: r.url });
      for (const f of r.files) { p.nfile++; publish({ k: 'file', t: f }); }
      if(!r.files.length)throw Error('ChatGPT returned no image · '+(r.tra||'No content'));
      finishImage(false);publish({ k: 'em', t: 'ChatGPT image ready:\n' + r.files.join('\n') });
      json(res, { files: r.files });
    }).catch(e=>{finishImage(true);publish({k:'loi',t:e.message});json(res,{loi:e.message},502)});
  });
  if (u.pathname === '/api/doi') {
    const f = path.join(p.dir, 'doi-hinh.json');
    if (req.method === 'POST') return body(req, res, b => {
      if (!b) return res.writeHead(400).end();
      const mota = String(b.mota || '').slice(0, 2000); cfg(p, { mota });
      const d = phanTich(cfg(p).ten, mota, cfg(p).model); fs.writeFileSync(f, JSON.stringify(d)); json(res, d);
    });
    let d = null; try { d = JSON.parse(fs.readFileSync(f, 'utf8')); } catch {}
    return json(res, d || { cty: [], vai: [], tong: 0, lyDo: 'This project has no team yet.' });
  }
  if (u.pathname === '/api/ban' && req.method === 'GET') {
    const f = u.searchParams.get('f'), b = u.searchParams.get('b');
    if (!p.files.has(f)) return res.writeHead(404).end();
    const ds = phienBan.ds(p.dir, f);
    if (!b) return json(res, ds.map(x => ({ id: x.id, luc: x.luc })));
    const x = ds.find(y => y.id === b); if (!x) return res.writeHead(404).end();
    const tp = MIME[path.extname(f).toLowerCase()];
    res.writeHead(200, { 'content-type': tp || 'application/octet-stream', 'content-disposition': (tp ? 'inline' : 'attachment') + "; filename*=UTF-8''" + encodeURIComponent(path.basename(f)) });
    return pipeline(fs.createReadStream(x.file), res, () => {});
  }
  if (u.pathname === '/api/ban' && req.method === 'POST') return body(req, res, async b => {
    if (p.proc || p.phu.size) return json(res, { loi: 'Project is running; wait until it finishes to restore an old version.' }, 409);
    if (!p.files.has(b?.f)) return res.writeHead(404).end();
    try { await phienBan.quayLai(p.dir, b.f, b.b); } catch (e) { return json(res, { loi: e.message }, 500); }
    p.stamps?.delete(b.f); emit(p, { k: 'ghi', t: 'Old version restored: ' + b.f }); emit(p, { k: 'file', t: b.f, stamp: Date.now() });
    return json(res, { ok: true });
  });
  if (u.pathname === '/api/ds-tep' && req.method === 'GET') return duyetTm.ds(res, u, p);
  if (u.pathname === '/api/xem-tm' && req.method === 'POST') return body(req, res, b => duyetTm.xem(res, p, b));
  if (u.pathname === '/api/file') {
    const f = u.searchParams.get('f');
    if (!duocMo(p.files, [p.dir, cfg(p).folder], f) && !(p.duyet?.has(f) && duocMo(p.duyet, [], f))) return res.writeHead(404).end();
    const st = fs.statSync(f), ext = path.extname(f).toLowerCase(), tp = MIME[ext];
    const h = { 'content-type': tp || 'application/octet-stream', 'accept-ranges': 'bytes',
      'content-disposition': (tp ? 'inline' : 'attachment') + "; filename*=UTF-8''" + encodeURIComponent(path.basename(f)) };
    const r = req.headers.range && /bytes=(\d*)-(\d*)/.exec(req.headers.range);
    if (r) {
      let a, b;
      if (!r[1] && r[2]) { a = Math.max(0, st.size - +r[2]); b = st.size - 1; }
      else { a = r[1] ? +r[1] : 0; b = r[2] ? Math.min(+r[2], st.size - 1) : st.size - 1; }
      if (a > b || a >= st.size) return res.writeHead(416).end();
      res.writeHead(206, { ...h, 'content-range': `bytes ${a}-${b}/${st.size}`, 'content-length': b - a + 1 });
      return pipeline(fs.createReadStream(f, { start: a, end: b }), res, () => {});
    }
    res.writeHead(200, { ...h, 'content-length': st.size });
    return pipeline(fs.createReadStream(f), res, () => {});
  }
  if (u.pathname === '/api/cauhinh') {
    if (req.method !== 'POST') return json(res, cfg(p));
    return body(req, res, b => {
      if (!b) return res.writeHead(400).end();
      const m = {}, chay = !!p.proc;
      if(typeof b.nhom==='string')m.nhom=b.nhom.trim().slice(0,40);
      if (typeof b.ten === 'string' && b.ten.trim()) m.ten = b.ten.trim().slice(0, 80);
      if (typeof b.tuTiep === 'boolean') m.tuTiep = b.tuTiep;
      if (typeof b.luuTru === 'boolean') m.luuTru = b.luuTru;
      if (typeof b.choTD === 'boolean') m.choTD = b.choTD;
      if (['can', 'tudong', 'hoiky'].includes(b.kieu)) m.kieu = b.kieu;
      if (b.model || b.mode || b.folder) {
        if (chay) return res.writeHead(409).end();
        if (dongCoList().some(d => d.id === b.model)) m.model = b.model;
        if (['hoi', 'sua', 'tu'].includes(b.mode)) m.mode = b.mode;
        if (b.folder) {
          try { if (!path.isAbsolute(b.folder) || !fs.statSync(b.folder).isDirectory()) throw 0; } catch { return res.writeHead(400).end(); }
          if (path.normalize(b.folder) !== cfg(p).folder) { m.codexSid = null; m.folder = path.normalize(b.folder); emit(p, { k: 'session', t: null }); }
        }
      }
      if ((m.model && m.model !== cfg(p).model) || (m.folder && m.folder !== cfg(p).folder)) emit(p, { k: 'muc', muc: { token: null, han: null } });
      json(res, cfg(p, m));
      if (b.choTD === false && !cfg(p).cha) { const n = nhanh.duyet(p); if (n) emit(p, { k: 'ghi', t: 'Moved ' + n + ' clips just approved to the branch.' }); }
      if (b.choTD === false && !chay && p.queue.length) tiep(p, true); // thẩm định xong mà còn việc thì làm tiếp luôn
    });
  }
  if (u.pathname === '/api/tai' && req.method === 'POST') {
    const n = Number(req.headers['content-length']);
    if (!Number.isSafeInteger(n) || n < 0) return res.writeHead(411).end();
    if (n > 100 * 1024 * 1024) return res.writeHead(413).end();
    const ten = path.basename(u.searchParams.get('ten') || '').normalize('NFC')
      .replace(/[^\p{L}\p{M}\p{N} ._-]/gu, '_').slice(-110).replace(/[. ]+$/, '') || 'tep';
    const root = fs.realpathSync(cfg(p).folder);
    const file = path.join(root, 'gui-' + crypto.randomUUID() + '-' + ten);
    if (!trong(root, file)) return res.writeHead(400).end();
    const fd = fs.openSync(file, 'wx');
    return pipeline(req, fs.createWriteStream(file, { fd }), e => {
      if (e) { fs.unlink(file, () => {}); return res.writeHead(500).end(); }
      json(res, { file });
    });
  }
  if (u.pathname === '/api/hang' && req.method === 'POST') return body(req, res, b => {
    if(b?.bo){
      luuHang(p,p.queue.filter(x=>x.id!==b.bo));
      const t=p.tasks.find(t=>t.id===b.bo&&t.status==='queue');
      if(t){t.status='stop';jobs.resolve(p,a=>a.task===t.id);jobs.save(p)}
    }
    else if (b?.chay && !p.proc && p.queue.length) {
      if (!tiep(p, true)) return res.writeHead(423).end();
    }
    else return res.writeHead(409).end();
    res.writeHead(204).end();
  });
  if (u.pathname === '/api/gui' && req.method === 'POST') return body(req, res, b => {
    if (!b) return res.writeHead(400).end();
    if(b.due!=null&&!validDue(b.due))return res.writeHead(400).end();
    const retry=p.tasks.find(t=>t.id===b.retry);
    let text = retry?retry.text:String(b.text || '');
    const lastQuestion=p.alerts.findLast(a=>a.kind==='ask'||a.kind==='error');
    const answered=()=>jobs.resolve(p,a=>!a.req&&(b.ack?a.id===b.ack:lastQuestion?.task===a.task&&['ask','error'].includes(a.kind)));
    for (const img of b.anh || []) {
      const m = /^data:image\/(png|jpeg|webp|gif);base64,(.+)$/.exec(img);
      if (!m) continue;
      const f = path.join(p.dir, `dan-${Date.now()}-${Math.random().toString(36).slice(2, 6)}.${m[1]}`);
      fs.writeFileSync(f, Buffer.from(m[2], 'base64'), { flag: 'wx' });
      text += `\n(Images from the user: ${f} )`;
      emit(p, { k: 'file', t: f });
    }
    if (!text.trim()) return res.writeHead(400).end();
    // phiên đang ngồi chờ hẹn: đưa tin vào đúng phiên đó, lịch hẹn không mất
    if (p.proc?.choHen && !p.ngat && p.proc.stdin.writable) {
      answered();
      bom(p, p.proc, text);
      return res.writeHead(204).end();
    }
    if (p.proc) {
      const ngay = b.ngay === true;
      if (ngay && p.ngat) return res.writeHead(409).end();
      if (!ngay && moSongSong(p)) { const t = jobs.create(p,text,b.due); answered(); chayLan(p, text, t); return res.writeHead(204).end(); }
      const tin = { id: crypto.randomUUID(), text,due:b.due,created:Date.now() };
      luuHang(p, [tin, ...p.queue]); // Sếp bấm Gửi ngay: ngắt việc cũ, chạy tin này liền
      jobs.create(p,text,b.due,tin.id,tin.created);answered();
      if (!p.ngat) ngat(p, 'gui');
      return res.writeHead(204).end();
    }
    const lyDo = chan(p);
    const task=jobs.create(p,text,b.due);
    if(lyDo){
      if(coThuMuc(p)){answered();chayLan(p,text,task);return res.writeHead(204).end()} // phiên chính bị PowerShell giữ: giao agent khác
      if(retry)jobs.resolve(p,a=>a.id===b.ack);task.status='error';emit(p,{k:'ghi',t:lyDo});return res.writeHead(423).end()}
    const dang = p.state === 'tam' && p.tasks.findLast(t => t.status === 'pause');
    if (dang) { dang.status = 'stop'; jobs.save(p); }
    answered();run(p, dang ? text + '\n\n(Before this I was working on something that got paused: "' + dang.title + '". Handle this message first, then continue that work.)' : text, task); res.writeHead(204).end();
  });
  if (u.pathname === '/api/webapp' && req.method === 'GET') return json(res, { rieng: docWeb(path.join(p.dir, '.webapp.json')), chung: docWeb(path.join(DATA, 'webapp-chung.json')) });
  if (u.pathname === '/api/webapp' && req.method === 'POST') return body(req, res, b => {
    const ten = String(b?.ten || '').trim().slice(0, 60), mt = String(b?.moiTruong || '').trim().slice(0, 30), url = b?.url ? urlWeb(b.url) : '';
    if (!ten || !mt || /^(__proto__|constructor|prototype)$/.test(mt) || (b.url && !url)) return res.writeHead(400).end();
    const f = path.join(p.dir, '.webapp.json'), ds = docWeb(f);
    let a = ds.find(x => x.ten === ten);
    if (url) { if (!a) ds.push(a = { ten, moiTruong: {} }); a.moiTruong[mt] = url; }
    else if (a) delete a.moiTruong[mt];
    fs.writeFileSync(f, JSON.stringify(ds.filter(x => Object.keys(x.moiTruong).length), null, 1));
    res.writeHead(204).end();
  });
  // webapp có đang chạy không, có cấm nhúng không (trình duyệt không tự biết được hai điều này)
  if (u.pathname === '/api/webapp/thu') {
    const url = urlWeb(u.searchParams.get('url'));
    if (!url) return res.writeHead(400).end();
    return fetch(url, { signal: AbortSignal.timeout(6000) }).then(r => {
      r.body?.cancel();
      const csp = /frame-ancestors([^;]*)/i.exec(r.headers.get('content-security-policy') || '')?.[1];
      json(res, { chay: true, chan: csp != null ? !/\*|127\.0\.0\.1/.test(csp) : /deny|sameorigin/i.test(r.headers.get('x-frame-options') || '') });
    }, () => json(res, { chay: false }));
  }
  if (u.pathname === '/api/xem' && req.method === 'POST') return body(req, res, b => {
    if (!b || (b.f && !p.files.has(b.f))) return res.writeHead(400).end();
    fs.writeFileSync(path.join(p.dir, '.dang-xem.json'), JSON.stringify({ file: b.f || '', url: b.f ? '' : String(b.url || '').slice(0, 500), luc: new Date().toISOString() }));
    res.writeHead(204).end();
  });
  if (u.pathname === '/api/chup' && req.method === 'POST') return body(req, res, b => {
    if (p.chup) return json(res, { loi: 'The project is capturing another page.' }, 409);
    if (!b || !CHROME) return res.writeHead(400).end();
    let url = String(b.url || '').trim(), href;
    try {
      if (/^[a-z]:[\\/]/i.test(url)) { if (!/\.html?$/i.test(url) || !trong(fs.realpathSync(cfg(p).folder), fs.realpathSync(url))) throw 0; href = require('url').pathToFileURL(path.normalize(url)).href; }
      else { if (!/^https?:\/\//i.test(url)) url = 'http://' + url; const x = new URL(url); if (!/^https?:$/.test(x.protocol)) throw 0; href = x.href; }
    } catch { return json(res, { loi: 'Invalid address' }, 400); }
    const w = Math.min(2560, Math.max(320, Math.round(+b.w || 1440))), h = Math.min(2000, Math.max(240, Math.round(+b.h || 900)));
    const out = path.join(p.dir, 'web-' + Date.now() + '.png');
    const tmp = path.join(p.dir, '.chrome-tmp');
    if (fs.lstatSync(tmp, { throwIfNoEntry: false })?.isSymbolicLink()) return res.writeHead(400).end();
    fs.mkdirSync(tmp, { recursive: true });
    const profile = fs.mkdtempSync(path.join(tmp, 'chup-'));
    p.chup = true;
    execFile(CHROME, ['--headless=new', '--disable-gpu', '--hide-scrollbars', '--no-first-run', '--user-data-dir=' + profile,
      '--window-size=' + w + ',' + h, '--timeout=5000', '--screenshot=' + out, href], { windowsHide: true, timeout: 25000, killSignal: 'SIGKILL' }, () => {
      fs.rm(profile, { recursive: true, force: true, maxRetries: 6, retryDelay: 200 }, e => {
        try { fs.rmdirSync(tmp); } catch (err) { if (!['ENOENT', 'ENOTEMPTY'].includes(err.code)) console.error(err); }
        p.chup = false;
        if (e) console.error(e);
      });
      if (!fs.existsSync(out)) return json(res, { loi: 'Could not capture this page (failed to open or too slow)' }, 502);
      emit(p, { k: 'file', t: out }); json(res, { f: out });
    });
  });
  if (u.pathname === '/api/chup-man-hinh' && req.method === 'POST') {
    const out = path.join(p.dir, 'man-hinh-' + Date.now() + '.png');
    const sc = `Add-Type -AssemblyName System.Windows.Forms,System.Drawing
Add-Type 'using System.Runtime.InteropServices; public class D{[DllImport("user32.dll")]public static extern bool SetProcessDPIAware();}'
[D]::SetProcessDPIAware()|Out-Null
$b=[Windows.Forms.Screen]::PrimaryScreen.Bounds;$m=New-Object Drawing.Bitmap $b.Width,$b.Height;$g=[Drawing.Graphics]::FromImage($m)
$g.CopyFromScreen($b.Location,[Drawing.Point]::Empty,$b.Size);$m.Save($env:OUT,[Drawing.Imaging.ImageFormat]::Png)`;
    return execFile('powershell', ['-NoProfile', '-Command', sc], { windowsHide: true, timeout: 20000, env: { ...process.env, OUT: out } }, () => {
      if (!fs.existsSync(out)) return json(res, { loi: 'Could not capture the screen' }, 502);
      emit(p, { k: 'file', t: out }); json(res, { f: out });
    });
  }
  if (u.pathname === '/api/tiep' && req.method === 'POST') {
    if (p.proc || p.state !== 'tam') return res.writeHead(409).end();
    const ly = chan(p);
    if(ly){const t=p.tasks.findLast(t=>t.status==='pause');emit(p,{k:'ghi',t:ly});return json(res,{loi:ly},423)}
    const dang = p.tasks.findLast(t=>t.status==='pause');
    if (!dang && p.queue.length) { emit(p, { k: 'state', t: 'san' }); tiep(p, true); }
    else { run(p, 'Review what you were doing before the pause and continue from there. Scheduled wake-ups (ScheduleWakeup, Cron) set before are gone; set them again if still needed.', dang); dayLan(p); } // việc bị giữ chạy cùng lúc với việc dở
    return res.writeHead(204).end();
  }
  if (u.pathname === '/api/phien-moi' && req.method === 'POST') {
    if (p.proc || p.phu.size || !p.session || dongCo(cfg(p).model).loai !== 'claude') return json(res, { loi: 'A new session can only start when the Claude project is idle and already has a session.' }, 409);
    const ly = chan(p); if (ly) return json(res, { loi: ly }, 423);
    p.doiPhien = true;
    run(p, 'Write a handover note for a new session: project goal, what the user decided, what was done, what is in progress, important file paths. 40 lines max, do nothing else.');
    return json(res, { ok: true });
  }
  if (['/api/dung', '/api/tam'].includes(u.pathname) && req.method === 'POST') {
    if ((!p.proc && !p.phu.size) || p.ngat) return res.writeHead(409).end();
    const kieu = u.pathname === '/api/tam' ? 'tam' : 'dung';
    dietLan(p, kieu);
    if (p.proc) ngat(p, kieu);
    return res.writeHead(204).end();
  }
  if (u.pathname === '/api/nhanh' && req.method === 'POST') return body(req, res, b => {
    const ten = String(b?.ten || '').trim();
    if (!ten || cfg(p).cha) return res.writeHead(400).end();
    json(res, { id: nhanh.tao(p, ten, b.viec).id });
  });
  if (u.pathname === '/api/lich' && req.method === 'POST') return body(req, res, b => {
    if (!b || !cfg(p).cha) return res.writeHead(400).end();
    const m = { lich: nhanh.sach(b) };
    if (typeof b.viec === 'string') m.viec = b.viec.trim().slice(0, 2000);
    cfg(p, m); json(res, { lich: m.lich });
  });
  if (u.pathname === '/api/duyet' && req.method === 'POST') return body(req, res, b => {
    const hoi = b && p.ask.get(b.req), inp = hoi?.inp;
    if (!hoi) return res.writeHead(410).end();
    if(b.ok!==true&&hoi.c===p.proc){p.denied=true;p.lastEm='';}
    p.ask.delete(b.req);
    const tl = b.ok === true ? { behavior: 'allow', updatedInput: inp } : { behavior: 'deny', message: 'You pressed Deny.' };
    hoi.c.stdin.write(JSON.stringify({ type: 'control_response', response: { subtype: 'success', request_id: b.req, response: tl } }) + '\n');
    emit(p, { k: 'da', id: b.req, ok: b.ok === true });
    if (!p.ask.size) emit(p, { k: 'state', t: 'lam' });
    res.writeHead(204).end();
  });
  res.writeHead(404).end();
};
http.createServer((req, res) => { try { handle(req, res); } catch (e) { console.error(e); try { res.writeHead(500).end(); } catch {} } })
  .on('error', e => { console.error(e.code === 'EADDRINUSE' ? 'The app is already running; not starting a second copy.' : e); process.exit(e.code === 'EADDRINUSE' ? 0 : 1); })
  .listen(PORT, '127.0.0.1', () => { console.log('http://127.0.0.1:' + PORT + ' · data: ' + DATA); xuLyNgat(); });
