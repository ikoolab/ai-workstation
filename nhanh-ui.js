// Giao diện nhánh: chip trong nhãn dự án + khung "Nhánh" ở cột bên phải. Dùng chung el, api, ds, cur của app.html.
(() => {
  const css = document.createElement('style');
  css.textContent = `
.lb .ph .nhanh-so{margin-left:auto;flex:none;display:flex;align-items:center;gap:4px;padding:0 7px;font:600 11px/16px Consolas,monospace;border-radius:99px;background:transparent;border:1px solid var(--vien);color:var(--mo);cursor:pointer}
.lb .ph .nhanh-so:hover{border-color:var(--chinh);color:var(--chinh)}
.lb .ph .nhanh-so.chay{border-color:var(--c-chay,#3ddc84);color:var(--c-chay,#3ddc84)}
.lb .ph .nhanh-so.can{border-color:var(--c-cho,#ffb020);color:var(--c-cho,#ffb020)}
#nhanhp .nh-ds{display:flex;flex-direction:column;gap:4px;padding:0 10px 8px;max-height:34vh;overflow:auto}
#nhanhp .nh-ds:has(form){max-height:60vh}
#nhanhp .nh-muc{border:1px solid var(--vien);border-radius:8px;padding:3px 8px;display:flex;flex-direction:column;gap:4px}
#nhanhp .nh-muc.on{border-color:var(--chinh)}
#nhanhp .nh-hang{display:flex;gap:8px;align-items:center;justify-content:space-between;min-width:0}
#nhanhp .nh-ten{font-weight:600;background:none;border:0;padding:0;text-align:left;color:var(--chu);overflow:hidden;text-overflow:ellipsis;white-space:nowrap;min-width:0}
#nhanhp .nh-dau{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:0 10px}
#nhanhp .nh-them{font-family:inherit;font-weight:600;font-size:11px;line-height:18px;padding:0 8px;border-radius:99px;background:transparent;border:1px solid var(--vien);color:var(--chu);text-transform:none;letter-spacing:0}
#nhanhp .nh-sua{flex:none;padding:0 6px;font-size:11px;line-height:18px}
#nhanhp .nh-tt{margin-left:auto;flex:none}
#nhanhp small{color:var(--mo);font-size:12px}
#nhanhp form{display:flex;flex-direction:column;gap:6px;padding-top:4px}
#nhanhp form input[type=text],#nhanhp form textarea{width:100%;box-sizing:border-box;background:var(--nen);color:var(--chu);border:1px solid var(--vien);border-radius:6px;padding:5px 8px;font:inherit;font-size:13px}
#nhanhp form .thu{display:flex;flex-wrap:wrap;gap:4px}
#nhanhp form .thu label{display:flex;gap:3px;align-items:center;font-size:12px}
/* đang đứng trong nhánh: cả vùng làm việc đổi sang tông tím, khỏi nhầm với dự án chính (xanh ngọc) */
body.dang-nhanh #main{--tab:#1d1530;--nen:#120e1c;--the:#1e1830;--btn:#2c2344;--vien:#46396a;--chinh:#c4a6ff;--c-lam:#c4a6ff;--mo:#b4aac9;background:var(--nen)}
body.dang-nhanh #mh{box-shadow:inset 0 3px 0 var(--chinh)}
body.dang-nhanh #mh #group,body.dang-nhanh #mh #tt,body.dang-nhanh #team button b{background:#2f2350}
body.dang-nhanh #chat.lenh>.sep{background:#241b3b}
body.dang-nhanh #approve:enabled{background:var(--chinh);color:var(--on)}
body.dang-nhanh .tienDo .khung i,body.dang-nhanh #tbk.doan button.chon,body.dang-nhanh #tbk.doan button:disabled{background:var(--chinh)}
#ds .lb.on.nhanh-mo{--chinh:#c4a6ff}
#ds .lb .nh-con{grid-column:1/-1;display:flex;flex-direction:column;gap:2px;margin-top:4px;min-width:0}
#ds .lb .nh-con button{display:flex;align-items:center;gap:6px;width:100%;min-width:0;padding:2px 6px;font:500 11.5px/16px "Segoe UI",system-ui,sans-serif;text-align:left;background:transparent;border:1px solid transparent;border-radius:6px;color:var(--mo);cursor:pointer}
#ds .lb .nh-con button:hover{border-color:#06201d}
#ds .lb.on .nh-con button[aria-current=true]{background:#06201d;font-weight:700}
#ds .lb.on .nh-con button[aria-current=true] *{color:#fff!important}
#ds .lb .nh-con span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#ds .lb .nh-con small{flex:none;font-size:10.5px;color:inherit}`;
  document.head.append(css);
  const THU = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const con = id => ds.filter(x => x.cha === id && !x.luuTru);
  const lichChu = x => x.lich ? x.lich.gio.join(', ') + (x.lich.thu.length === 7 ? ' daily' : ' · ' + x.lich.thu.map(n => THU[n]).join(' ')) : 'No schedule';
  let mo = '', sig = '';

  function them(chaId) {
    hoiChu('New branch name', '', async ten => {
      if (!ten.trim()) return;
      const r = await api('/api/nhanh?id=' + encodeURIComponent(chaId), { ten });
      if (!r.ok) return toast('Could not create the branch');
      const { id } = await r.json(); mo = id; await quet(); sigBar = ''; veBar(); chonDA(id);
    });
  }
  window.nhanhNhan = (r, x) => {
    const l = con(x.id), ph = r.querySelector('.ph'); if (!l.length || !ph) return;
    const b = el('button', 'nhanh-so' + (l.some(count) ? ' can' : l.some(laChay) ? ' chay' : ''), '⑂ ' + l.length);
    b.type = 'button';
    b.title = l.map(n => n.ten + ' · ' + status(n)[1] + ' · ' + lichChu(n) + (n.cho ? ' · ' + n.cho + ' clips waiting to post' : '')).join('\n');
    b.setAttribute('aria-label', l.length + ' branch of ' + x.ten);
    // một nhánh thì mở thẳng; nhiều nhánh thì mở dự án, danh sách nằm ở cột phải
    b.onclick = e => { e.stopPropagation(); chonDA(l.length === 1 ? l[0].id : x.id); };
    ph.append(b);
    // chỉ dự án đang chọn mới xổ danh sách nhánh; chọn dự án khác thì tự gọn lại
    if (cur !== x.id && !l.some(n => n.id === cur)) return;
    r.classList.toggle('nhanh-mo', cur !== x.id);
    const ds2 = el('div', 'nh-con');
    for (const n of [x, ...l]) {
      const d = el('button'); d.type = 'button'; d.setAttribute('aria-current', n.id === cur);
      d.title = n.ten;
      d.append(el('span', '', n === x ? '● Main project' : '⑂ ' + n.ten), el('small', '', count(n) ? 'Needs you' : n.state === 'san' ? '' : status(n)[1]));
      if (count(n)) { const c = el('em'); c.innerHTML = icon('bell'); c.append(String(count(n))); d.append(c); }
      d.onclick = e => { e.stopPropagation(); chonDA(n.id); };
      d.ondblclick = e => e.stopPropagation();
      ds2.append(d);
    }
    r.append(ds2);
  };

  function sua(x) {
    const f = el('form'), gio = el('input'), viec = el('textarea'), thu = el('div', 'thu');
    gio.type = 'text'; gio.value = x.lich?.gio.join(', ') || ''; gio.placeholder = 'Posting times, e.g. 11:30, 19:30 (empty = off)'; gio.setAttribute('aria-label', 'Posting times');
    viec.rows = 3; viec.value = x.viecNhanh || ''; viec.setAttribute('aria-label', 'Branch task');
    const o = THU.map((t, n) => { const l = el('label'), c = el('input'); c.type = 'checkbox'; c.checked = x.lich ? x.lich.thu.includes(n) : true; l.append(c, t); thu.append(l); return c; });
    const luu = el('button', 'pri', 'Save schedule'); luu.type = 'submit';
    f.append(el('small', '', 'Posting times'), gio, thu, el('small', '', 'Branch task'), viec, luu);
    f.onsubmit = async e => {
      e.preventDefault();
      const ds2 = gio.value.split(/[,; ]+/).filter(Boolean).map(g => /^\d:\d\d$/.test(g) ? '0' + g : g);
      if (ds2.some(g => !/^([01]\d|2[0-3]):[0-5]\d$/.test(g))) return toast('Use times like 19:30, separated by commas');
      const r = await api('/api/lich?id=' + encodeURIComponent(x.id), { gio: ds2, thu: o.flatMap((c, n) => c.checked ? [n] : []), viec: viec.value });
      if (!r.ok) return toast('Could not save the schedule');
      mo = ''; sig = ''; await quet(); veNhanh(); toast('Schedule saved for “' + x.ten + '”');
    };
    return f;
  }
  window.veNhanh = () => {
    const x = P(), man = document.querySelector('#man'); if (!man) return;
    let s = document.querySelector('#nhanhp');
    if (!s) { s = el('section', 'the'); s.id = 'nhanhp'; man.prepend(s); }
    document.body.classList.toggle('dang-nhanh', !!x?.cha);
    const cha = x && (x.cha ? ds.find(d => d.id === x.cha) : x);
    // chưa có dữ liệu dự án đang chọn thì xoá luôn khung cũ, không để nhánh của dự án trước nằm lại
    if (!cha) { s.hidden = true; s.textContent = ''; sig = ''; return; }
    if (s.dataset.cha !== cha.id) { s.dataset.cha = cha.id; s.textContent = ''; sig = ''; if (!con(cha.id).some(n => n.id === mo)) mo = ''; }
    s.hidden = false;
    // app chỉ mở cột phải khi có tệp: dự án còn trống vẫn phải thấy nhánh
    if (man.hidden && typeof layout !== 'undefined' && !layout.hideRight) hienMan(true);
    const l = con(cha.id), moi = JSON.stringify([cur, cha.ten, mo, l.map(n => [n.id, n.ten, n.state, n.viec, n.cho, n.lich])]);
    // đang gõ trong form thì không vẽ lại, kẻo mất chữ
    if (moi === sig || s.contains(document.activeElement) && document.activeElement.closest('form')) return;
    sig = moi; s.textContent = '';
    const h = el('h2', '', 'Branch (' + l.length + ')'), nut = el('button', 'nh-them', '+ Add branch'); nut.type = 'button'; nut.onclick = () => them(cha.id); const dau = el('div', 'nh-dau'); dau.append(h, nut);
    const body = el('div', 'nh-ds');
    if (x.cha) { const b = el('button', '', '← Main project: ' + cha.ten); b.type = 'button'; b.onclick = () => chonDA(cha.id); body.append(b); }
    for (const n of l) {
      const m = el('div', 'nh-muc' + (n.id === cur ? ' on' : '')), a = el('div', 'nh-hang');
      const ten = el('button', 'nh-ten', n.ten); ten.type = 'button'; ten.onclick = () => chonDA(n.id);
      const tt = el('small', 'nh-tt', (n.state === 'san' ? 'Idle' : status(n)[1]) + (n.cho ? ' · ' + n.cho + ' waiting to post' : '')); tt.style.color = 'var(--c-' + status(n)[0] + ')';
      const s2 = el('button', 'nh-sua', mo === n.id ? 'Close' : 'Schedule'); s2.type = 'button'; s2.title = lichChu(n); s2.onclick = () => { mo = mo === n.id ? '' : n.id; sig = ''; document.activeElement.blur(); veNhanh(); };
      a.append(ten, tt, s2); m.title = lichChu(n); m.append(a); if (mo === n.id) m.append(sua(n)); body.append(m);
    }
    s.append(dau); if (body.children.length) s.append(body);
  };
  window.nhanhCon = con;
})();
