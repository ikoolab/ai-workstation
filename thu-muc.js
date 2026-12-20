// Duyệt thư mục trên máy: chỉ liệt kê thư mục và ảnh/video/âm thanh/PDF. Tệp đã liệt kê nằm trong p.duyet để /api/file mở được.
// Cố ý không thêm vào p.files: p.files được chụp phiên bản trước mỗi lượt, thêm hàng trăm video vào đó sẽ chép hết.
const fs = require('node:fs'), path = require('node:path');
const LOAI = { anh: /\.(png|jpe?g|webp|gif|bmp)$/i, video: /\.(mp4|webm|mov)$/i, nhac: /\.(mp3|wav|m4a|ogg)$/i, pdf: /\.pdf$/i };
const loai = f => Object.keys(LOAI).find(k => LOAI[k].test(f)) || '';
// thư mục rác: khung hình render, thư viện mã
const BO = /^(\.|\$|node_modules$|_build$|frames|khung|System Volume Information$)/i;
const TOI_DA_TEP = 800, TOI_DA_TM = 3000;

async function liet(goc, sau, chi) {
  const tep = [], thuMuc = [], cho = [goc];
  let dem = 0, cat = false;
  while (cho.length) {
    if (tep.length >= TOI_DA_TEP || dem >= TOI_DA_TM) { cat = true; break; }
    const d = cho.shift(); dem++;
    let ds; try { ds = await fs.promises.readdir(d, { withFileTypes: true }); } catch (e) { if (d === goc) throw e; continue; }
    for (const x of ds) {
      const f = path.join(d, x.name);
      if (x.isDirectory()) {
        if (d === goc && !/^[.$]/.test(x.name)) thuMuc.push(x.name);
        if (sau && !BO.test(x.name)) cho.push(f);
      } else if (x.isFile() && loai(x.name) && (!chi || loai(x.name) === chi)) {
        if (tep.length >= TOI_DA_TEP) { cat = true; break; }
        try { const s = await fs.promises.stat(f); tep.push({ f, ten: x.name, co: s.size, luc: s.mtimeMs, l: loai(x.name) }); } catch {}
      }
    }
  }
  tep.sort((a, b) => b.luc - a.luc);
  thuMuc.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  return { thuMuc, tep, cat };
}
const tuyetDoi = d => typeof d === 'string' && /^[a-z]:[\\/]/i.test(d);

module.exports = ({ json }) => ({
  liet,
  ds(res, u, p) {
    const d = u.searchParams.get('d');
    if (!tuyetDoi(d)) return json(res, { loi: 'Path must look like D:\\...' }, 400);
    const goc = path.resolve(d);
    liet(goc, u.searchParams.get('sau') === '1', u.searchParams.get('loai') || '').then(r => {
      p.duyet ??= new Set();
      for (const t of r.tep) p.duyet.add(t.f);
      const cha = path.dirname(goc);
      json(res, { d: goc, cha: cha === goc ? '' : cha, ...r });
    }, () => json(res, { loi: 'Could not open this folder' }, 404));
  },
  // tệp Sếp đang xem trong khung duyệt, để agent hiểu "this one"
  xem(res, p, b) {
    if (!b || !p.duyet?.has(b.f)) return res.writeHead(400).end();
    fs.writeFileSync(path.join(p.dir, '.dang-xem.json'), JSON.stringify({ file: b.f, url: '', luc: new Date().toISOString() }));
    res.writeHead(204).end();
  }
});
