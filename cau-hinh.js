// Nơi để dữ liệu, khoá giao diện và phần cấu hình riêng của từng người (không đưa vào git).
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
// Ưu tiên BLV_DATA; bản cài cũ có du-an/ cạnh mã thì dùng tiếp; còn lại để ở %LOCALAPPDATA%.
function thuMucDuLieu(goc, env = process.env, home = os.homedir()) {
  if (env.BLV_DATA) return path.resolve(env.BLV_DATA);
  if (fs.existsSync(path.join(goc, 'du-an'))) return goc;
  return path.join(env.LOCALAPPDATA || path.join(home, 'AppData', 'Local'), 'ai-workstation');
}
// Khoá chỉ giao diện được dùng: các lệnh đổi trạng thái (duyệt quyền, đổi chế độ, giao việc) phải kèm khoá này.
function khoaGiaoDien(data) {
  fs.mkdirSync(data, { recursive: true });
  const f = path.join(data, 'khoa-giao-dien.txt');
  try { const k = fs.readFileSync(f, 'utf8').trim(); if (/^[a-f0-9]{48}$/.test(k)) return k; } catch {}
  const k = crypto.randomBytes(24).toString('hex');
  fs.writeFileSync(f, k);
  return k;
}
function cauHinhRieng(data) {
  let x = {};
  try { x = JSON.parse(fs.readFileSync(path.join(data, 'rieng.json'), 'utf8').replace(/^\uFEFF/, '')); }
  catch (e) { if (e.code !== 'ENOENT') console.error('rieng.json is damaged:', e.message); }
  return {
    nguoiDung: x.nguoiDung || 'User', xungHo: x.xungHo || 'I',
    loiDanThem: String(x.loiDanThem || ''), khoRepo: String(x.khoRepo || ''),
    lenhCongTy: String(x.lenhCongTy || ''), congTy: x.congTy && typeof x.congTy === 'object' ? x.congTy : {},
  };
}
module.exports = { thuMucDuLieu, khoaGiaoDien, cauHinhRieng };
