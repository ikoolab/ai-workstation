// Hạn mức Claude: số % chính thức (dòng trạng thái ghi ra file) + tín hiệu sắp hết/đã hết từ phiên chạy trong app.
const fs = require('node:fs'), os = require('node:os'), path = require('node:path');
const FILE = path.join(os.homedir(), '.claude', 'cache', 'quota-han-muc.json');
const NGUONG = 90;
let song = null; // {trang, het, luc}
function ghiNhan(info, bay = Date.now()) {
  if (typeof info?.status !== 'string') return;
  const r = +info.resetsAt || +info.resets_at || 0;
  song = { trang: info.status, het: r ? r * 1000 : bay + 3600000, luc: bay };
}
function xem(bay = Date.now(), file = FILE) {
  const kq = { tuan: null, h5: null, trang: '', luc: 0, phanh: '' };
  try {
    const d = JSON.parse(fs.readFileSync(file, 'utf8')); kq.luc = d.luc || 0;
    for (const [k, ten] of [['seven_day', 'tuan'], ['five_hour', 'h5']]) {
      const x = d.rate_limits?.[k];
      if (x?.resets_at && x.resets_at * 1000 > bay) kq[ten] = { dung: Math.round(x.used_percentage || 0), het: x.resets_at * 1000 };
    }
  } catch {}
  if (song && song.het > bay) kq.trang = song.trang;
  if (kq.trang === 'rejected') kq.phanh = 'Claude limit reached';
  else if (kq.h5?.dung >= NGUONG) kq.phanh = '5-hour limit used ' + kq.h5.dung + '%';
  else if (kq.tuan?.dung >= NGUONG) kq.phanh = 'Weekly limit used ' + kq.tuan.dung + '%';
  return kq;
}
module.exports = { ghiNhan, xem, NGUONG };
