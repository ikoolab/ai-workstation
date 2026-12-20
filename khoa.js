// Giữ khoá giao diện trong localStorage (riêng theo cổng, khung webapp nhúng không đọc được) rồi tự gắn vào lời gọi API.
(() => {
  const m = /^#k=([a-f0-9]{48})$/.exec(location.hash);
  if (m) { localStorage.khoaBlv = m[1]; history.replaceState(null, '', location.pathname + location.search); }
  const goc = window.fetch.bind(window), ES = window.EventSource;
  const cuaApp = u => { const x = new URL(u, location.href); return x.origin === location.origin && x.pathname.startsWith('/api/') ? x : null; };
  window.fetch = async (u, o = {}) => {
    if (typeof u !== 'string' || !cuaApp(u)) return goc(u, o);
    const h = new Headers(o.headers); h.set('x-blv-khoa', localStorage.khoaBlv || '');
    const r = await goc(u, { ...o, headers: h });
    if (r.status === 401) bao();
    return r;
  };
  window.EventSource = function (u, o) { const x = cuaApp(u); if (x) x.searchParams.set('k', localStorage.khoaBlv || ''); return new ES(x ? x.href : u, o); };
  function bao() {
    if (document.getElementById('thieuKhoa') || !document.body) return;
    const d = document.createElement('div'); d.id = 'thieuKhoa'; d.setAttribute('role', 'alert');
    d.textContent = 'This window has no access key. Close it and open the app from its shortcut.';
    d.style.cssText = 'position:fixed;left:0;right:0;top:0;z-index:99999;padding:10px 16px;background:#7a1f1f;color:#fff;font:600 14px sans-serif;text-align:center';
    document.body.append(d);
  }
})();
