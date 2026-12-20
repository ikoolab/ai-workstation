// Tệp nào được mở: mọi tệp trong thư mục dự án; ngoài thư mục thì chỉ ảnh/video/âm thanh/PDF đã ghi trong dự án.
const fs = require('node:fs'), path = require('node:path');
const NGOAI = /\.(png|jpe?g|webp|gif|bmp|mp4|webm|mov|mp3|wav|m4a|ogg|pdf)$/i;
const trong = (goc, f) => { const r = path.relative(goc, f); return r === '' || (!r.startsWith('..') && !path.isAbsolute(r)); };
module.exports = function duocMo(files, roots, f) {
  if (typeof f !== 'string' || !files.has(f)) return false;
  let that; try { that = fs.realpathSync(f); if (!fs.statSync(that).isFile()) return false; } catch { return false; }
  if (roots.some(d => { try { return trong(fs.realpathSync(d), that); } catch { return false; } })) return true;
  return NGOAI.test(f) && NGOAI.test(that); // chặn liên kết trỏ sang .env, khoá, mã nguồn; không cho .svg ngoài thư mục
};
