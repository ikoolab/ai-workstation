// Khung "Folder": duyệt ảnh, video, nhạc trên máy, xem tại chỗ, chọn rồi đưa đường dẫn vào ô chat.
(() => {
  const css = document.createElement('style');
  css.textContent = `
#tm{position:fixed;inset:0;z-index:60;background:var(--nen,#0d0e11);color:var(--chu,#e9eaee);display:flex;flex-direction:column}
#tm[hidden]{display:none}
#tm button,#tm input,#tm select{font:inherit;font-size:14px;background:var(--btn,#23252c);color:inherit;border:1px solid var(--vien,#2d3039);border-radius:8px;padding:6px 10px}
#tm button{cursor:pointer}
#tm button.pri,#tm button[aria-pressed=true]{background:var(--chinh,#7aa2ff);color:var(--on,#0a0d14);border-color:transparent;font-weight:600}
#tm button:disabled{opacity:.45;cursor:default}
#tm .tmh{display:flex;gap:8px;flex-wrap:wrap;align-items:center;padding:8px 12px;border-bottom:1px solid var(--vien,#2d3039)}
#tmD{flex:1 1 320px;min-width:0}
#tm .than{flex:1;display:flex;min-height:0}
#tmLuoi{flex:1 1 60%;min-width:0;overflow:auto;padding:12px;display:grid;grid-template-columns:repeat(auto-fill,minmax(170px,1fr));grid-auto-rows:max-content;gap:10px;align-content:start}
#tmXem{flex:0 0 38%;min-width:0;display:flex;flex-direction:column;gap:8px;padding:12px;border-left:1px solid var(--vien,#2d3039)}
#tmXem .to{flex:1;min-height:0;position:relative;display:flex;align-items:center;justify-content:center;text-align:center}
#tmXem video,#tmXem img,#tmXem iframe{position:absolute;inset:0;width:100%;height:100%;object-fit:contain;border:0}
#tmXem audio{width:100%}
#tmXem .dd{font-size:13px;color:var(--mo,#9a9eab);overflow-wrap:anywhere}
#tm .o{background:var(--the,#16171b);border:2px solid var(--vien,#2d3039);border-radius:10px;overflow:hidden;cursor:pointer;display:flex;flex-direction:column;min-width:0;text-align:left}
#tm .o.dang{border-color:var(--chinh,#7aa2ff)}
#tm .o .hinh{height:170px;display:flex;align-items:center;justify-content:center;background:#000;font-size:44px}
#tm .tm-ds{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:6px}
#tm .o .hinh video,#tm .o .hinh img{width:100%;height:100%;object-fit:contain}
#tm .o .ten{padding:6px 8px 0;font-size:13px;overflow:hidden;overflow-wrap:anywhere;display:-webkit-box;-webkit-box-orient:vertical;-webkit-line-clamp:2}
#tm .o .o-cha{padding:2px 8px 0;font-size:12px;color:var(--mo,#9a9eab);overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#tm .o .phu{display:flex;justify-content:space-between;align-items:center;gap:6px;padding:4px 8px 8px;font-size:12px;color:var(--mo,#9a9eab)}
#tm .o input{width:20px;height:20px;accent-color:var(--chinh,#7aa2ff);cursor:pointer}
#tm .trong{grid-column:1/-1;color:var(--mo,#9a9eab);padding:24px 4px}
@media(max-width:800px){#tm .than{flex-direction:column}#tmXem{flex:0 0 42%;border-left:0;border-top:1px solid var(--vien,#2d3039)}}`;
  document.head.append(css);

  const tao = (the, lop, chu) => { const e = document.createElement(the); if (lop) e.className = lop; if (chu != null) e.textContent = chu; return e; };
  const tm = tao('div'); tm.id = 'tm'; tm.hidden = true; tm.setAttribute('role', 'dialog'); tm.setAttribute('aria-label', 'Folders on this computer');
  tm.innerHTML = `<div class="tmh"><button id="tmLen" title="Go to parent folder">↑ Up</button><input id="tmD" spellcheck="false" aria-label="Folder path" placeholder="D:\\Projects"><button id="tmMo">Open</button><button id="tmDong">Close ✕</button></div>
<div class="tmh"><span id="tmNhanh"></span><button id="tmSau" aria-pressed="false" title="Collect files from all subfolders">Include subfolders</button>
<select id="tmLoai" aria-label="File type"><option value="">All types</option><option value="video" selected>Video</option><option value="anh">Images</option><option value="nhac">Music</option><option value="pdf">PDF</option></select>
<input id="tmTim" type="search" placeholder="Filter by name" aria-label="Filter by name"><span id="tmTt" role="status"></span><button id="tmBo" disabled>Clear selection</button><button id="tmGui" class="pri" disabled>Add to chat</button></div>
<div class="than"><div id="tmLuoi"></div><div id="tmXem"><div class="to">Click a file to view it</div><div class="dd"></div></div></div>`;
  document.body.append(tm);
  const Q = s => tm.querySelector(s);
  const chon = new Set();
  let du = null, dang = '', sau = false, luot = 0;
  const url = f => '/api/file?id=' + encodeURIComponent(cur) + '&f=' + encodeURIComponent(f);
  const co = n => n > 1048576 ? (n / 1048576).toFixed(1) + ' MB' : Math.ceil(n / 1024) + ' KB';
  const ngay = t => new Date(t).toLocaleString('en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
  const nho = () => { try { return localStorage.getItem('tm:' + cur); } catch { return null; } };

  // Ảnh thu nhỏ của video: mỗi lúc chỉ nạp 3 cái, chụp một khung rồi nhả kết nối. Trình duyệt chỉ cho 6 kết nối,
  // để mỗi ô giữ một thẻ <video> thì khung xem và tin nhắn của app bị treo theo.
  const hang = [], dangTai = new Set();
  const nha = v => { v.removeAttribute('src'); v.load(); };
  function bom() {
    while (dangTai.size < 3 && hang.length) {
      const h = hang.shift(), v = document.createElement('video');
      v.muted = true; v.preload = 'auto'; dangTai.add(v);
      const xong = anh => { if (!dangTai.delete(v)) return; clearTimeout(hen); nha(v); if (anh) h.replaceChildren(anh); else h.textContent = '▶'; bom(); };
      const hen = setTimeout(xong, 8000);
      v.onerror = () => xong();
      v.onloadedmetadata = () => { v.currentTime = Math.min(1.5, (v.duration || 0) / 2); };
      v.onseeked = () => {
        const c = document.createElement('canvas'), k = 340 / (v.videoHeight || 340);
        c.width = Math.max(1, v.videoWidth * k); c.height = 340; c.getContext('2d').drawImage(v, 0, 0, c.width, c.height);
        const m = new Image(); m.alt = ''; m.src = c.toDataURL('image/jpeg', .7); xong(m);
      };
      v.src = h.dataset.src;
    }
  }
  const don = () => { hang.length = 0; for (const v of dangTai) nha(v); dangTai.clear(); };
  const nhin = new IntersectionObserver(ds => {
    for (const x of ds) if (x.isIntersecting) {
      nhin.unobserve(x.target);
      if (x.target.tagName === 'IMG') x.target.src = x.target.dataset.src; else hang.push(x.target);
    }
    bom();
  }, { root: Q('#tmLuoi'), rootMargin: '300px' });

  async function mo(d) {
    const so = ++luot;
    Q('#tmTt').textContent = 'Reading…';
    let r, v;
    try { r = await fetch('/api/ds-tep?id=' + encodeURIComponent(cur) + '&d=' + encodeURIComponent(d) + (sau ? '&sau=1' : '') + '&loai=' + Q('#tmLoai').value); v = await r.json(); }
    catch { v = { loi: r && r.status === 404 ? 'The app server has not restarted, so the folder cannot be read' : 'Could not read the folder' }; }
    if (so !== luot) return;
    if (v.loi) { Q('#tmTt').textContent = v.loi; return; }
    du = v; Q('#tmD').value = v.d; Q('#tmLen').disabled = !v.cha;
    try { localStorage.setItem('tm:' + cur, v.d); } catch {}
    ve();
  }

  function oTep(t) {
    const o = tao('div', 'o' + (t.f === dang ? ' dang' : '')); o.tabIndex = 0; o.title = t.f;
    const h = tao('div', 'hinh');
    if (t.l === 'video') { h.textContent = '▶'; h.dataset.src = url(t.f); nhin.observe(h); }
    else if (t.l === 'anh') { const m = tao('img'); m.alt = ''; m.dataset.src = url(t.f); h.append(m); nhin.observe(m); }
    else h.textContent = t.l === 'nhac' ? '♪' : 'PDF';
    const phu = tao('div', 'phu'), tich = tao('input'); tich.type = 'checkbox'; tich.checked = chon.has(t.f); tich.setAttribute('aria-label', 'Select ' + t.ten);
    tich.onclick = e => e.stopPropagation();
    tich.onchange = () => { tich.checked ? chon.add(t.f) : chon.delete(t.f); dem(); };
    phu.append(tao('span', '', ngay(t.luc) + ' · ' + co(t.co)), tich);
    const cha = t.f.slice(0, -t.ten.length - 1), rieng = sau && cha !== du.d ? cha.slice(du.d.length).replace(/^\\/, '') + '\\' : '';
    o.append(h, tao('div', 'ten', t.ten));
    if (rieng) o.append(tao('div', 'o-cha', rieng));
    o.append(phu);
    o.onclick = () => xem(t, o);
    o.onkeydown = e => { if (e.key === 'Enter') xem(t, o); };
    return o;
  }

  function ve() {
    const l = Q('#tmLuoi'), loc = Q('#tmLoai').value, tim = Q('#tmTim').value.trim().toLowerCase();
    nhin.disconnect(); don(); l.replaceChildren();
    const tmc = sau ? [] : du.thuMuc.filter(x => !tim || x.toLowerCase().includes(tim));
    if (tmc.length) {
      const ds = tao('div', 'tm-ds');
      for (const ten of tmc) {
        const o = tao('button', '', '📁 ' + ten);
        o.onclick = () => mo(du.d.replace(/\\$/, '') + '\\' + ten);
        ds.append(o);
      }
      l.append(ds);
    }
    const tep = du.tep.filter(t => (!loc || t.l === loc) && (!tim || t.f.slice(du.d.length).toLowerCase().includes(tim)));
    for (const t of tep) l.append(oTep(t));
    if (!tep.length) l.append(tao('div', 'trong', 'No files of this type here. Press "Include subfolders" or change the file type.'));
    Q('#tmTt').textContent = tep.length + ' files' + (du.cat ? ' (only partly read, open a narrower folder)' : '');
  }

  function xem(t, o) {
    dang = t.f;
    tm.querySelectorAll('.o.dang').forEach(x => x.classList.remove('dang')); o.classList.add('dang');
    const to = Q('#tmXem .to'); let m;
    if (t.l === 'video') { m = tao('video'); m.controls = true; m.autoplay = true; }
    else if (t.l === 'nhac') { m = tao('audio'); m.controls = true; m.autoplay = true; }
    else if (t.l === 'anh') { m = tao('img'); m.alt = t.ten; }
    else m = tao('iframe');
    m.src = url(t.f); to.replaceChildren(m);
    Q('#tmXem .dd').textContent = t.f;
    fetch('/api/xem-tm?id=' + encodeURIComponent(cur), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ f: t.f }) }).catch(() => {});
  }

  function dem() {
    Q('#tmGui').textContent = chon.size ? 'Add ' + chon.size + ' files to chat' : 'Add to chat';
    Q('#tmGui').disabled = Q('#tmBo').disabled = !chon.size;
  }
  const dong = () => { tm.hidden = true; nhin.disconnect(); don(); Q('#tmXem .to').replaceChildren(); };
  function moKhung() {
    if (typeof cur === 'undefined' || !cur) return;
    if (tm.dataset.da !== cur) { chon.clear(); dang = ''; dem(); tm.dataset.da = cur; }
    tm.hidden = false; Q('#tmXem .to').textContent = 'Click a file to view it'; Q('#tmXem .dd').textContent = '';
    du = null; Q('#tmLuoi').replaceChildren();
    mo(nho() || 'D:\\Projects');
  }

  Q('#tmDong').onclick = dong;
  Q('#tmLen').onclick = () => du && du.cha && mo(du.cha);
  Q('#tmMo').onclick = () => mo(Q('#tmD').value.trim().replace(/^"|"$/g, ''));
  Q('#tmD').onkeydown = e => { if (e.key === 'Enter') Q('#tmMo').click(); };
  Q('#tmSau').onclick = () => { sau = !sau; Q('#tmSau').setAttribute('aria-pressed', sau); if (du) mo(du.d); };
  Q('#tmLoai').onchange = () => du && mo(du.d);
  Q('#tmTim').oninput = () => du && ve();
  Q('#tmBo').onclick = () => { chon.clear(); dem(); ve(); };
  Q('#tmGui').onclick = () => {
    const o = document.querySelector('#o'), ds = [...chon];
    o.value = (o.value.trim() ? o.value.trimEnd() + '\n' : '') + ds.map((f, i) => (i + 1) + '. ' + f).join('\n') + '\n';
    o.dispatchEvent(new Event('input', { bubbles: true }));
    chon.clear(); dem(); dong(); o.focus();
  };
  for (const [ten, d] of [['Project', 'D:\\Projects']]) {
    const b = tao('button', '', ten); b.style.marginRight = '6px';
    b.onclick = () => { if (ten === 'Videos') { sau = true; Q('#tmSau').setAttribute('aria-pressed', sau); Q('#tmLoai').value = 'video'; Q('#tmTim').value = ''; } mo(d); }; Q('#tmNhanh').append(b);
  }
  addEventListener('keydown', e => { if (e.key === 'Escape' && !tm.hidden) { e.stopPropagation(); dong(); } }, true);

  const nut = tao('button', '', '📁 Folders'); nut.type = 'button'; nut.id = 'tmNut'; nut.title = 'Browse images, video and music on this computer';
  nut.onclick = moKhung;
  const noi = document.querySelector('#congcu');
  if (noi) noi.insertBefore(nut, document.querySelector('#batMan'));
})();
