// 30-day trial and offline licence keys (Ed25519). Local checks deter casual misuse; they are not tamper-proof.
const fs = require('node:fs'), path = require('node:path'), os = require('node:os'), crypto = require('node:crypto');
const TRIAL_DAYS = 30, DAY = 864e5;
const PUBLIC_KEY = `-----BEGIN PUBLIC KEY-----
MCowBQYDK2VwAyEAsJp49OEkKN0MXZ+ysz5Rj0RPHMvpEOBbJI3ofGaTlls=
-----END PUBLIC KEY-----`;

function licenceInfo(key, now = Date.now(), pub = PUBLIC_KEY) {
  try {
    const [body, sig] = String(key).trim().split('.');
    if (!crypto.verify(null, Buffer.from(body), pub, Buffer.from(sig, 'base64url'))) return null;
    const x = JSON.parse(Buffer.from(body, 'base64url'));
    return x.app === 'ai-workstation' && (!x.exp || x.exp > now) ? x : null;
  } catch { return null; }
}

function open(data, { now = () => Date.now(), mirror = path.join(process.env.APPDATA || os.homedir(), 'ikoolab', 'aiws.dat'), pub = PUBLIC_KEY } = {}) {
  const files = [path.join(data, 'trial.json'), mirror], keyFile = path.join(data, 'license.key');
  const secret = crypto.createHash('sha256').update(os.hostname() + '|' + os.userInfo().username + '|aiws').digest();
  const mac = s => crypto.createHmac('sha256', secret).update([s.first, s.last, s.accepted].join('|')).digest('hex');
  const write = s => { s.mac = mac(s); for (const f of files) { fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, JSON.stringify(s)); } };
  const read = () => {
    const found = []; let bad = false;
    for (const f of files) {
      let t; try { t = fs.readFileSync(f, 'utf8'); } catch { continue; }
      try { const s = JSON.parse(t); if (s.mac !== mac(s)) throw 0; found.push(s); } catch { bad = true; }
    }
    // Hồ sơ hỏng (đổi tên máy, bị sửa): coi như hết dùng thử, nhưng vẫn nhận điều khoản và khoá mua.
    if (!found.length) return { first: bad ? 0 : now(), last: now(), accepted: 0 };
    return { first: bad ? 0 : Math.min(...found.map(s => s.first)), last: Math.max(...found.map(s => s.last)), accepted: Math.max(...found.map(s => s.accepted)) };
  };
  function status() {
    const s = read(), t = now();
    const rolledBack = t < s.last - DAY;
    if (s.accepted) write({ first: s.first, last: Math.max(s.last, t), accepted: s.accepted });
    let key = ''; try { key = fs.readFileSync(keyFile, 'utf8'); } catch {}
    const lic = licenceInfo(key, t, pub);
    const daysLeft = rolledBack ? 0 : Math.max(0, Math.ceil((s.first + TRIAL_DAYS * DAY - t) / DAY));
    return { accepted: !!s.accepted, licensed: !!lic, name: lic ? lic.name : '', daysLeft, trialDays: TRIAL_DAYS, active: !!s.accepted && (!!lic || daysLeft > 0) };
  }
  return {
    status,
    accept() { const s = read(), t = now(); if (!s.accepted) write({ first: s.first && t, last: Math.max(s.last, t), accepted: t }); return status(); },
    activate(key) { if (!licenceInfo(key, now(), pub)) return false; fs.writeFileSync(keyFile, String(key).trim()); return true; },
  };
}
module.exports = { open, licenceInfo, TRIAL_DAYS };
