// Nhánh của dự án: mỗi nhánh là một dự án con (có chat, phiên, hàng chờ riêng), số nhánh không giới hạn.
// Sếp thẩm định xong dự án chính → clip mới vào kho của nhánh → nhánh soạn bài ngay, đăng theo lịch.
const fs = require('fs'), path = require('path');
// chỉ nhánh đăng bài mới nhận clip vừa duyệt
const nhanClip = c => /^post/i.test(c.ten || '');
const laClip = f => /\.(mp4|mov|webm)$/i.test(f);
const sach = lich => {
  const gio = [...new Set((lich?.gio || []).map(String).filter(g => /^([01]\d|2[0-3]):[0-5]\d$/.test(g)))].sort();
  const thu = [...new Set((lich?.thu || [0, 1, 2, 3, 4, 5, 6]).map(Number).filter(n => Number.isInteger(n) && n >= 0 && n <= 6))].sort();
  return gio.length && thu.length ? { gio, thu } : null;
};

module.exports = ({ ps, get, cfg, emit, giaoViec, freeId, slug }) => {
  const con = id => Object.values(ps).filter(p => cfg(p).cha === id);
  function tao(cha, ten, viec) {
    const c = cfg(cha), p = get(freeId(slug(c.ten.slice(0, 30) + ' ' + ten)));
    cfg(p, { ten: ten.slice(0, 80), cha: cha.id, viec: String(viec || '').slice(0, 2000), folder: c.folder, model: c.model, mode: c.mode, nhom: c.nhom, kho: [], lich: null, choTD: false });
    cfg(cha, { coNhanh: true });
    return p;
  }
  const loiDan = p => {
    const c = cfg(p); if (!c.cha || !ps[c.cha]) return '';
    return `\n- This is BRANCH "${c.ten}" of project "${cfg(ps[c.cha]).ten}". Branch task: ${c.viec || 'as the user instructs in this chat'}\n- Only post to channels the user named for this project; if the channel or account is unclear, ask once, do not guess. Before the scheduled time only prepare a draft, do not post.`;
  };
  // clip vừa được duyệt: ưu tiên clip nêu trong báo cáo cuối, không có thì lấy clip mới nhất
  function clipDuyet(cha) {
    const co = [...cha.files].filter(f => laClip(f) && fs.existsSync(f));
    const bao = (cha.bao?.t || '') + '\n' + (cha.lastEm || '');
    const neu = co.filter(f => bao.includes(path.basename(f)));
    if (neu.length) return neu;
    return co.sort((a, b) => fs.statSync(b).mtimeMs - fs.statSync(a).mtimeMs).slice(0, 1);
  }
  function duyet(cha) {
    const clip = clipDuyet(cha); if (!clip.length) return 0;
    let n = 0;
    for (const p of con(cha.id)) {
      const c = cfg(p); if (c.luuTru || !nhanClip(c)) continue;
      const kho = c.kho || [], moi = clip.filter(f => !kho.some(x => x.f === f && x.ts === fs.statSync(f).mtimeMs));
      if (!moi.length) continue;
      cfg(p, { kho: [...kho, ...moi.map(f => ({ f, ts: fs.statSync(f).mtimeMs, dang: 0 }))] });
      giaoViec(p, `The user just approved ${moi.length} clips from the main project:\n${moi.join('\n')}\nBranch task: prepare the content for the assigned job (for posting: title, description, hashtags) and save drafts next to the clips. DO NOT post yet; the app reminds you at the scheduled time.`);
      n += moi.length;
    }
    return n;
  }
  function tick(now = new Date()) {
    const gio = now.toTimeString().slice(0, 5), moc = now.toDateString() + ' ' + gio;
    for (const p of Object.values(ps)) {
      const c = cfg(p);
      if (!c.cha || c.luuTru || !c.lich || c.lichDaChay === moc || !c.lich.gio.includes(gio) || !c.lich.thu.includes(now.getDay())) continue;
      const i = (c.kho || []).findIndex(x => !x.dang); if (i < 0) continue;
      const kho = c.kho.map((x, j) => j === i ? { ...x, dang: now.getTime() } : x);
      cfg(p, { kho, lichDaChay: moc });
      giaoViec(p, `Scheduled posting time (${gio}). Post this clip using the prepared content:\n${kho[i].f}\nAfter posting, send the link. If it cannot be posted, report [ERROR] with the reason.`);
    }
  }
  const tomTat = p => { const c = cfg(p); return { cha: c.cha && ps[c.cha] ? c.cha : '', viecNhanh: c.viec || '', lich: c.lich || null, cho: (c.kho || []).filter(x => !x.dang).length }; };
  return { tao, loiDan, duyet, tick, tomTat, sach };
};
