/* Bàn lập dự án: thay hộp "New project" cũ. Dùng lại el, api, hopThoai, toast, markdown, DC của app.html. */
(() => {
  document.head.append(Object.assign(document.createElement('link'), { rel: 'stylesheet', href: '/lap-du-an.css' }));
  const svg = d => '<svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>';
  const hoiModel = { mo: false, chon: new Set(['sonnet']) };

  async function moBan() {
    if ($('#hm')) return;
    let dau;
    try { const r = await fetch('/api/lap'); if (!r.ok) throw 0; dau = await r.json(); }
    catch { toast('The project planner needs one app restart'); return; }
    let n = dau.nhap, ds = dau.ds, tab = 'noi', henLuu = 0, henHoi = 0, sig = '', dangTai = 0;

    const g = el('div', 'lda');
    const nut = (chu, lop, lam) => { const b = el('button', lop || '', chu); b.type = 'button'; if (lam) b.onclick = lam; return b; };
    const nhan = (chu, x, lop) => { const l = el('label', lop || '', chu); l.append(x); return l; };
    const o = (tag, ph, k) => { const x = el(tag); x.placeholder = ph; x.value = n[k] || ''; x.dataset.k = k; return x; };
    const chon = (ds2, k) => { const s = el('select'); for (const [v, t] of ds2) { const op = el('option', '', t); op.value = v; s.append(op); } s.value = n[k]; s.dataset.k = k; return s; };

    // ---- đầu bảng ----
    const dauBang = el('div', 'lda-dau'), chonNhap = el('select', 'lda-nhap'); chonNhap.setAttribute('aria-label', 'Draft');
    const luuTt = el('span', 'lda-luu', 'Draft autosaves');
    const dongNut = nut('', 'lda-x', () => dong()); dongNut.innerHTML = svg('M6 6l12 12M18 6L6 18'); dongNut.setAttribute('aria-label', 'Close, keep draft');
    dauBang.append(luuTt, chonNhap, nut('New draft', '', async () => { await luuNgay(); n = (await (await api('/api/lap/tao')).json()).nhap; ds.unshift({ id: n.id, ten: '' }); veForm(); }), dongNut);

    // ---- cột trái: thông tin + tài liệu ----
    const trai = el('div', 'lda-trai');
    let ten, folder, muc, link, model, mode, dsTep, doiBox, kh;
    const tha = nut('', 'lda-tha');
    tha.innerHTML = svg('M12 16V4M7 9l5-5 5 5M4 17v2a1 1 0 001 1h14a1 1 0 001-1v-2') + '<b>Drop documents here</b><span>or click to choose · images, PDF, Word, Excel, video… · paste images with Ctrl+V</span>';
    const chonTep = el('input'); chonTep.type = 'file'; chonTep.multiple = true; chonTep.hidden = true;
    tha.onclick = () => chonTep.click();
    chonTep.onchange = () => { taiLen([...chonTep.files]); chonTep.value = ''; };

    // ---- cột phải: thảo luận + kế hoạch ----
    const phai = el('div', 'lda-phai'), tabs = el('div', 'lda-tabs'); tabs.setAttribute('role', 'tablist');
    const tNoi = nut('Discussion', '', () => doiTab('noi')), tKh = nut('Plan', '', () => doiTab('kh'));
    tNoi.setAttribute('role', 'tab'); tKh.setAttribute('role', 'tab'); tabs.append(tNoi, tKh);
    const vungNoi = el('div', 'lda-noi'), tin = el('div', 'lda-tin');
    const models = el('div', 'lda-models'), soan = el('textarea'), goiY = el('div', 'lda-goiy');
    soan.placeholder = 'Ask or discuss before starting… (Enter to send, Shift+Enter for a new line)'; soan.setAttribute('aria-label', 'Discussion message');
    const gui = nut('Send', 'pri', () => hoi(soan.value)), dung = nut('Stop', '', () => api('/api/lap/dung?d=' + n.id));
    const chot = nut('Finalize plan', 'lda-chot', () => chotKh());
    const hang = el('div', 'lda-hang'); hang.append(chot, el('span', 'lda-gian'), dung, gui);
    soan.onkeydown = e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); hoi(soan.value); } };
    const khungSoan = el('div', 'lda-soan'); khungSoan.append(models, soan, hang);
    vungNoi.append(tin, khungSoan);
    const vungKh = el('div', 'lda-kh');
    phai.append(tabs, vungNoi, vungKh);

    const chan = el('div', 'lda-chan'), bao = el('span', 'lda-bao');
    const bo = nut('Discard draft', 'lda-bo', async () => {
      if (bo.dataset.chac !== n.id) { bo.dataset.chac = n.id; bo.textContent = 'Click again to discard'; return; }
      await api('/api/lap/xoa?d=' + n.id); toast('Draft moved to the _bo folder'); dong();
    });
    const taoCho = nut('Create, don’t start', '', () => tao(false)), taoChay = nut('Create and start', 'pri', () => tao(true));
    chan.append(bo, bao, el('span', 'lda-gian'), taoCho, taoChay);

    const than = el('div', 'lda-than'); than.append(trai, phai);
    g.append(dauBang, than, chan, chonTep);
    const tat = hopThoai('Plan a new project', g);
    $('#hm').classList.add('lda-hm');
    const dong = () => { luuNgay(); tat(); };

    function veForm() {
      clearTimeout(henHoi); sig = ''; bo.textContent = 'Discard draft'; delete bo.dataset.chac; bao.textContent = '';
      chonNhap.textContent = '';
      for (const x of ds) { const t = x.id === n.id ? n.ten : x.ten, op = el('option', '', t ? 'Draft: ' + t : 'Untitled draft'); op.value = x.id; chonNhap.append(op); }
      chonNhap.value = n.id; chonNhap.hidden = ds.length < 2;
      trai.textContent = '';
      ten = o('input', 'E.g. Online shop for a flower store', 'ten');
      muc = o('textarea', 'What are we making, for whom, and what does done look like?', 'muc');
      link = o('textarea', 'One link per line (sample sites, Drive, video…)', 'link'); link.className = 'lda-link';
      folder = o('input', 'Leave empty and I will create a new folder', 'folder'); folder.spellcheck = false;
      model = chon(DC.map(d => [d.id, d.ten]), 'model');
      mode = chon([['hoi', 'Ask every time'], ['sua', 'Auto-approve file edits'], ['tu', 'Auto-approve everything']], 'mode');
      dsTep = el('div', 'lda-tep');
      const hai = el('div', 'lda-hai'); hai.append(nhan('Main engine', model), nhan('Approval mode', mode));
      doiBox = el('details', 'lda-doi'); const sm = el('summary', '', 'Agent team to be set up'), ruot = el('div', 'dh'); doiBox.append(sm, ruot);
      doiBox.ontoggle = async () => { if (!doiBox.open) return; await luuNgay(); veDoi(ruot, await (await api('/api/lap/doi-thu?d=' + n.id)).json()); };
      const thu = el('div', 'lda-truong', 'Documents'); thu.append(tha, dsTep);
      trai.append(nhan('Project name', ten), nhan('Goal', muc), thu, nhan('Reference links', link), nhan('Existing folder', folder), hai, doiBox);
      for (const x of [ten, muc, link, folder, model, mode]) x.addEventListener('input', () => { n[x.dataset.k] = x.value; henGhi(); });
      vungKh.textContent = '';
      kh = o('textarea', 'No plan yet.\n\nAfter discussing, press "Finalize plan" in the Discussion tab, or write it here yourself. Edit freely: this is what the team receives when the project is created.', 'keHoach');
      kh.setAttribute('aria-label', 'Plan'); kh.oninput = () => { n.keHoach = kh.value; henGhi(); };
      vungKh.append(kh);
      veModels(); ve(true); theoDoi();
      (n.ten ? soan : ten).focus({ preventScroll: true });
    }
    chonNhap.onchange = async () => { await luuNgay(); n = (await (await fetch('/api/lap?d=' + chonNhap.value)).json()).nhap; veForm(); };

    function veModels() {
      models.textContent = '';
      models.append(el('span', 'lda-nhan', 'Ask:'));
      const tatCa = [...DC.map(d => [d.id, d.ten.replace(/^Claude /, '').replace(/ \(ChatGPT\)$/, '')]), ['chatgpt', 'ChatGPT']];
      for (const [id, t] of tatCa) {
        const b = nut(t, 'lda-chip', () => {
          if (hoiModel.chon.has(id)) hoiModel.chon.delete(id); else if (hoiModel.chon.size < 3) hoiModel.chon.add(id); else toast('Ask at most 3 models at once');
          veModels();
        });
        b.setAttribute('aria-pressed', hoiModel.chon.has(id)); models.append(b);
      }
      if (hoiModel.chon.has('chatgpt')) models.append(el('small', '', 'Attached documents will be uploaded to ChatGPT.'));
    }
    const tenM = id => id === 'chatgpt' ? 'ChatGPT' : (DC.find(d => d.id === id) || { ten: id }).ten;

    function ve(ca) {
      // tệp
      const s = JSON.stringify([n.tep, n.tin.length, n.dangHoi.map(x => x.model), dangTai]);
      dung.hidden = !n.dangHoi.length;
      gui.disabled = chot.disabled = !!n.dangHoi.length;
      taoCho.disabled = taoChay.disabled = !!n.dangHoi.length || !!dangTai;
      tKh.textContent = 'Plan' + (n.keHoach.trim() ? ' ✓' : '');
      for (const x of tin.querySelectorAll('.lda-cho b')) x.textContent = Math.round((Date.now() - x.dataset.tu) / 1000) + ' sec';
      if (s === sig && !ca) return; sig = s;
      dsTep.textContent = '';
      for (const t of n.tep) {
        const d = el('div', 'lda-f'), x = nut('', '', async () => { n = (await (await api('/api/lap/bo-tep?d=' + n.id, { tep: t.ten })).json()); sig = ''; ve(); });
        x.innerHTML = svg('M6 6l12 12M18 6L6 18'); x.setAttribute('aria-label', 'Discard ' + t.ten);
        const ten_ = el('span', '', t.ten); ten_.title = t.ten;
        d.append(ten_, el('small', '', t.co > 1048576 ? (t.co / 1048576).toFixed(1) + ' MB' : Math.max(1, Math.round(t.co / 1024)) + ' KB'), x); dsTep.append(d);
      }
      if (dangTai) dsTep.append(el('div', 'lda-f', 'Uploading ' + dangTai + ' files…'));
      tin.textContent = '';
      if (!n.tin.length) {
        const r = el('div', 'lda-rong');
        r.append(el('b', '', 'Discuss carefully before starting'), el('p', '', 'Drop documents into the Documents box, pick models below (pick several to compare), then discuss. When done press "Finalize plan".'));
        goiY.textContent = '';
        for (const t of ['Read the documents and tell me what information is missing', 'Propose an approach and steps', 'Critique: where could this project fail?']) goiY.append(nut(t, '', () => hoi(t)));
        r.append(goiY); tin.append(r);
      }
      for (const m of n.tin) {
        const d = el('div', 'lda-m ' + (m.vai === 'sep' ? 'lda-sep' : m.loi ? 'lda-loi' : 'lda-tra'));
        if (m.vai === 'sep') d.textContent = m.t;
        else { d.append(el('div', 'lda-ai', tenM(m.model))); const c = el('div'); c.innerHTML = markdown(m.t); d.append(c); }
        tin.append(d);
      }
      for (const x of n.dangHoi) {
        const d = el('div', 'lda-m lda-tra lda-cho'), b = el('b', '', Math.round((Date.now() - x.tu) / 1000) + ' sec'); b.dataset.tu = x.tu;
        d.append(el('div', 'lda-ai', tenM(x.model)), document.createTextNode('Reading and thinking… '), b); tin.append(d);
      }
      tin.scrollTop = n.tin.length || n.dangHoi.length ? tin.scrollHeight : 0;
    }
    function doiTab(t) {
      tab = t; vungNoi.hidden = t !== 'noi'; vungKh.hidden = t !== 'kh';
      tNoi.setAttribute('aria-selected', t === 'noi'); tKh.setAttribute('aria-selected', t === 'kh');
    }

    // ---- lưu, tải, hỏi ----
    const du = () => ({ ten: n.ten, folder: n.folder, muc: n.muc, link: n.link, keHoach: n.keHoach, model: n.model, mode: n.mode });
    function henGhi() { clearTimeout(henLuu); luuTt.textContent = 'Saving…'; henLuu = setTimeout(luuNgay, 500); }
    async function luuNgay() {
      if (!henLuu) return; clearTimeout(henLuu); henLuu = 0;
      try { const r = await api('/api/lap/luu?d=' + n.id, du()); luuTt.textContent = r.ok ? 'Draft saved' : 'Not saved'; } catch { luuTt.textContent = 'Connection lost, not saved'; }
    }
    async function taiLen(files) {
      const id = n.id; dangTai += files.length; ve();
      for (const f of files) {
        try { const r = await fetch('/api/lap/tai?d=' + id + '&ten=' + encodeURIComponent(f.name), { method: 'POST', body: f }); if (!r.ok) toast('Could not load ' + f.name + ((await r.json().catch(() => ({}))).loi ? ': over 100 MB' : '')); }
        catch { toast('Could not load ' + f.name); }
        dangTai--; await capNhat();
      }
    }
    async function capNhat() {
      const id = n.id;
      try {
        const m = (await (await fetch('/api/lap?d=' + id)).json()).nhap;
        if (m.id !== n.id) return;
        const moiKh = m.keHoach !== n.keHoach && !henLuu && m.tin.length > n.tin.length;
        n.tep = m.tep; n.tin = m.tin; n.dangHoi = m.dangHoi;
        if (moiKh) { n.keHoach = m.keHoach; kh.value = m.keHoach; doiTab('kh'); }
        ve();
      } catch {}
    }
    function theoDoi() {
      clearTimeout(henHoi);
      henHoi = setTimeout(async () => { if (!g.isConnected) return; if (n.dangHoi.length) await capNhat(); theoDoi(); }, 1200);
    }
    async function hoi(text) {
      text = text.trim(); if (!text) return soan.focus();
      if (!hoiModel.chon.size) return toast('Pick at least one model to ask');
      if (n.dangHoi.length) return;
      await luuNgay();
      const r = await api('/api/lap/hoi?d=' + n.id, { ...du(), text, models: [...hoiModel.chon] }), j = await r.json();
      if (!r.ok) return toast(j.loi || 'Not sent');
      soan.value = ''; n = j; sig = ''; ve();
    }
    async function chotKh() {
      if (!n.tin.length && !n.muc.trim() && !n.tep.length) return toast('Write a goal, drop a document or discuss a little first');
      await luuNgay();
      const m = [...hoiModel.chon][0] || 'sonnet';
      const r = await api('/api/lap/chot?d=' + n.id, { ...du(), models: [m] }), j = await r.json();
      if (!r.ok) return toast(j.loi || 'Could not finalize');
      n = j; sig = ''; ve(); toast(tenM(m) + ' is writing the plan…');
    }
    async function tao(chay) {
      if (!n.ten.trim()) { bao.textContent = 'Project not named'; return ten.focus(); }
      taoCho.disabled = taoChay.disabled = true; bao.textContent = 'Creating…';
      clearTimeout(henLuu); henLuu = 0;
      try {
        const r = await api('/api/lap/xong?d=' + n.id, du()), j = await r.json();
        if (!r.ok) throw Error(j.loi || 'Could not create the project');
        tat(); await quet(); chonDA(j.id);
        if (chay) { const k = await api('/api/gui?id=' + j.id, { text: j.viec }); if (!k.ok) toast('Project created but the task was not sent; press send again in the chat'); }
        else toast('Project created, not started. Documents and plan are in the project folder.');
      } catch (e) { bao.textContent = e.message; taoCho.disabled = taoChay.disabled = false; }
    }

    // ---- thả + dán ----
    for (const ev of ['dragenter', 'dragover']) g.addEventListener(ev, e => { e.preventDefault(); e.stopPropagation(); tha.classList.add('keo'); });
    g.addEventListener('dragleave', e => { if (!g.contains(e.relatedTarget)) tha.classList.remove('keo'); });
    g.addEventListener('drop', e => { e.preventDefault(); e.stopPropagation(); tha.classList.remove('keo'); if (e.dataTransfer.files.length) taiLen([...e.dataTransfer.files]); });
    g.addEventListener('paste', e => { const f = [...e.clipboardData.files]; if (f.length) { e.preventDefault(); e.stopPropagation(); taiLen(f); } });

    doiTab('noi'); veForm();
  }
  $('#moi').onclick = moBan;
})();
