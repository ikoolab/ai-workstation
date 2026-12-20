// Giữ bản trước của các sản phẩm: chụp lại trước mỗi việc mới, xem được và quay lại được.
const fs = require('node:fs'), path = require('node:path'), crypto = require('node:crypto');
const GIU = 8, TOI_DA = 200 * 1024 * 1024, NGAY = 30 * 1024 * 1024, TRAN = 1024 * 1024 * 1024;
// vượt trần thì xoá bản sao cũ nhất (chỉ bản sao do app tạo), luôn chừa bản mới nhất của mỗi tệp
function donDep(dir, tran = TRAN) {
  const goc = path.join(dir, 'phien-ban'), cu = []; let tong = 0;
  try { for (const d of fs.readdirSync(goc)) fs.readdirSync(path.join(goc, d)).filter(n => /^\d+-\d+/.test(n) && !n.endsWith('.dang-dung')).sort((a, b) => parseInt(b) - parseInt(a)).forEach((n, i) => { const f = path.join(goc, d, n), s = fs.statSync(f).size; tong += s; if (i > 1) cu.push({ f, s, luc: parseInt(n) }); }); } catch { return; }
  for (const x of cu.sort((a, b) => a.luc - b.luc)) { if (tong <= tran) break; fs.rmSync(x.f, { force: true }); tong -= x.s; }
}
const khoa = f => crypto.createHash('sha1').update(path.resolve(f).toLowerCase()).digest('hex').slice(0, 16);
const thuMuc = (dir, f) => path.join(dir, 'phien-ban', khoa(f));
function ds(dir, f) {
  const d = thuMuc(dir, f);
  let ten; try { ten = fs.readdirSync(d); } catch { return []; }
  return ten.map(n => /^(\d+)-(\d+)(\.[^.]*)?$/.exec(n)).filter(Boolean)
    .map(m => ({ id: m[0], luc: +m[1], mtime: +m[2], file: path.join(d, m[0]) })).sort((a, b) => b.luc - a.luc);
}
async function chup(dir, f, bay = Date.now()) {
  let st; try { st = await fs.promises.stat(f); } catch { return false; }
  if (!st.isFile() || st.size > TOI_DA) return false;
  const cu = ds(dir, f), mt = Math.floor(st.mtimeMs);
  if (cu.some(x => x.mtime === mt)) return false;
  const d = thuMuc(dir, f); await fs.promises.mkdir(d, { recursive: true });
  await fs.promises.copyFile(f, path.join(d, bay + '-' + mt + path.extname(f)));
  for (const x of ds(dir, f).slice(GIU)) await fs.promises.rm(x.file, { force: true }); // chỉ xoá bản sao do chính app tạo
  return true;
}
async function chupHet(dir, files) { let n = 0; for (const f of files) { try { if (await chup(dir, f)) n++; } catch {} } return n; }
async function quayLai(dir, f, id) {
  const ban = ds(dir, f).find(x => x.id === id);
  if (!ban) throw Error('Version not found');
  const tam = ban.file + '.dang-dung';
  await fs.promises.copyFile(ban.file, tam);           // giữ riêng, phòng bị dọn khi chụp bản hiện tại
  try {
    await chup(dir, f);
    let st; try { st = fs.statSync(f); } catch {}
    if (st && !ds(dir, f).some(x => x.mtime === Math.floor(st.mtimeMs))) throw Error('The current file is too large to keep a copy, not overwriting');
    await fs.promises.copyFile(tam, f);
  } finally { await fs.promises.rm(tam, { force: true }); }
}
// chụp ngay, dùng trước khi agent bắt đầu sửa
function chupTruoc(dir, files) {
  for (const f of files) try {
    const st = fs.statSync(f), mt = Math.floor(st.mtimeMs);
    if (!st.isFile() || st.size > TOI_DA || ds(dir, f).some(x => x.mtime === mt)) continue;
    if (st.size > NGAY) { chup(dir, f).catch(() => {}); continue; }
    const d = thuMuc(dir, f); fs.mkdirSync(d, { recursive: true });
    fs.copyFileSync(f, path.join(d, Date.now() + '-' + mt + path.extname(f)));
    for (const x of ds(dir, f).slice(GIU)) fs.rmSync(x.file, { force: true });
  } catch {}
  donDep(dir);
}
module.exports = { donDep, chupTruoc, ds, chup, chupHet, quayLai, GIU };
