// Terms acceptance, trial countdown and licence key dialog.
(() => {
  const el = (t, css, text) => { const n = document.createElement(t); if (css) n.style.cssText = css; if (text) n.textContent = text; return n; };
  const BTN = 'font:inherit;padding:8px 16px;border-radius:8px;border:1px solid var(--vien,#2c3a3f);background:transparent;color:inherit;cursor:pointer';
  const MAIN = BTN + ';background:#58d9cc;border-color:#58d9cc;color:#04201d;font-weight:600';
  let box, chip;
  const days = n => n + (n === 1 ? ' day' : ' days');
  const call = (url, data) => fetch(url, data && { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(data) }).then(async r => ({ ok: r.ok, v: await r.json() }));
  const close = () => { box?.remove(); box = null; };
  function dialog(title) {
    close();
    box = el('div', 'position:fixed;inset:0;z-index:99999;background:rgba(0,0,0,.82);display:flex;align-items:center;justify-content:center;padding:16px');
    box.setAttribute('role', 'dialog'); box.setAttribute('aria-modal', 'true'); box.setAttribute('aria-label', title);
    const card = el('div', 'background:#10181b;color:#e8f0f0;border:1px solid #2c3a3f;border-radius:14px;width:min(720px,100%);max-height:92vh;display:flex;flex-direction:column;gap:12px;padding:22px');
    card.append(el('h2', 'margin:0;font-size:20px', title)); box.append(card); document.body.append(box);
    return card;
  }
  const row = card => { const r = el('div', 'display:flex;gap:10px;justify-content:flex-end;flex-wrap:wrap'); card.append(r); return r; };
  const button = (r, text, css, fn) => { const b = el('button', css, text); b.type = 'button'; b.onclick = fn; r.append(b); return b; };
  function terms(s, review) {
    const c = dialog('Licence agreement and privacy notice');
    const t = el('pre', 'flex:1;min-height:180px;overflow:auto;white-space:pre-wrap;margin:0;padding:12px;border:1px solid #2c3a3f;border-radius:8px;font:13px/1.55 system-ui', s.terms); t.tabIndex = 0; c.append(t);
    if (review) return button(row(c), 'Close', MAIN, close);
    const lab = el('label', 'display:flex;gap:8px;align-items:flex-start'), ck = el('input'); ck.type = 'checkbox';
    lab.append(ck, el('span', '', 'I have read and accept the terms, and I understand that agents can read, change and run things on this computer.')); c.append(lab);
    const go = button(row(c), 'Accept and start 30-day trial', MAIN, () => call('/api/license/accept', {}).then(load));
    go.disabled = true; go.style.opacity = .45; ck.onchange = () => { go.disabled = !ck.checked; go.style.opacity = ck.checked ? 1 : .45; };
  }
  function licence(s) {
    const c = dialog(s.active ? 'Licence' : 'Your trial or licence has ended');
    c.append(el('p', 'margin:0', s.licensed ? 'Licensed to ' + s.name + '.' : s.active ? days(s.daysLeft) + ' left in your trial.' : 'You can still read your projects. Enter a licence key to run agents again.'));
    if (!s.licensed) {
      const who = el('p', 'margin:0', 'To get a licence key, email '), a = el('a', 'color:#58d9cc', 'ikova.media@gmail.com');
      a.href = 'mailto:ikova.media@gmail.com?subject=AI%20Workstation%20licence';
      who.append(a); c.append(who);
    }
    const i = el('input', 'font:inherit;padding:9px;border-radius:8px;border:1px solid #2c3a3f;background:#0b1113;color:inherit'); i.placeholder = 'Licence key'; i.setAttribute('aria-label', 'Licence key'); c.append(i);
    const msg = el('p', 'margin:0;color:#ff8f7a;min-height:1.4em'); msg.setAttribute('aria-live', 'polite'); c.append(msg);
    const r = row(c);
    button(r, 'View terms', BTN, () => terms(s, true));
    button(r, s.active ? 'Close' : 'Read only', BTN, close);
    button(r, 'Activate', MAIN, () => call('/api/license', { key: i.value }).then(x => x.ok ? load() : (msg.textContent = x.v.loi)));
  }
  function show(s) {
    close();
    if (!chip) { chip = el('button', 'margin:6px 12px;flex:none;font:12px system-ui;padding:4px 10px;border-radius:99px;border:1px solid #2c3a3f;background:#10181b;color:#e8f0f0;cursor:pointer'); chip.type = 'button'; const foot = document.getElementById('chan'); if (foot) foot.before(chip); else document.body.append(chip); }
    chip.textContent = s.licensed ? 'Licensed' : s.daysLeft ? 'Trial: ' + days(s.daysLeft) + ' left' : 'Trial ended';
    chip.onclick = () => call('/api/license').then(x => licence(x.v));
    if (!s.accepted) terms(s); else if (!s.active) licence(s);
  }
  const load = () => call('/api/license').then(x => show(x.v));
  load();
})();
