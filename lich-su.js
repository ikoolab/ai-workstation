const fs = require('node:fs');
const path = require('node:path');
const PROJ = path.join(require('node:os').homedir(), '.claude', 'projects');

const clean = t => {
  t = t.replace(/<system-reminder>[\s\S]*?<\/system-reminder>/g, '').trim();
  if (/^<(task-notification|command-|local-command|agent-message)|^\[(SYSTEM|Request interrupted)|^Caveat:|^This session is being continued/.test(t)) return '';
  return t.length > 20000 ? t.slice(0, 20000) + '…' : t;
};

function lichSu(sid, root = PROJ, tatCa = false) {
  if (!/^[\w-]+$/.test(sid) || !fs.existsSync(root)) return [];
  let f;
  for (const dir of fs.readdirSync(root)) {
    const file = path.join(root, dir, sid + '.jsonl');
    if (fs.existsSync(file)) { f = file; break; }
  }
  if (!f) {
    const ten = fs.globSync('**/' + sid + '.jsonl', { cwd: root })[0];
    if (!ten) return [];
    f = path.join(root, ten);
  }
  // Chỉ đọc phần cuối khi nhập như trước. Sửa giờ cần cả phiên vì có thể đã chat tiếp.
  const fd = fs.openSync(f, 'r');
  let lines;
  try {
    const size = fs.fstatSync(fd).size;
    const start = Math.max(0, size - (tatCa ? 2e8 : 3e6)); // bản ghi có thể nặng vài GB
    const buf = Buffer.alloc(size - start);
    fs.readSync(fd, buf, 0, buf.length, start);
    lines = buf.toString('utf8').split('\n');
    if (start) lines.shift();
  } finally { fs.closeSync(fd); }
  const out = [];
  for (const line of lines) {
    let o;
    try { o = JSON.parse(line.replace(/^\uFEFF/,'')); } catch { continue; }
    if (!o?.message || o.isSidechain || o.isMeta || !['user','assistant'].includes(o.type)) continue;
    const c = o.message.content;
    const t = clean(typeof c === 'string' ? c : Array.isArray(c) ?
      c.filter(b => b?.type === 'text').map(b => b.text).join('\n') : '');
    const ts = typeof o.timestamp === 'number' ? o.timestamp : Date.parse(o.timestamp);
    if (t) out.push({ k: o.type === 'user' ? 'sep' : 'em', t, h: 1,
      ts: Number.isFinite(new Date(ts).getTime()) ? ts : null });
  }
  return tatCa ? out : out.slice(-30);
}
module.exports = lichSu;
