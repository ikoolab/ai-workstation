// Đoán cỡ việc để dặn agent cách làm cho đỡ tốn hạn mức. Chỉ thêm lời dặn, không đổi model (đổi model giữa phiên tốn hơn).
const bo = s => String(s || '').toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd');
// động từ so trên chữ còn dấu: "đừng", "dùng" không được hiểu thành "dựng"
const LON = /(?<![\p{L}])(build|make|create|write|design|rebuild)(?![\p{L}]).{0,30}(?<![\p{L}])(web|webapp|app|game|film|system|platform)(?![\p{L}])|new (web|webapp|app|game|film|system)|from scratch|entire (web|app|system|project)/u;
const SUA = /(?<![\p{L}])(fix|edit|change|bug|don’t|use|open|view)(?![\p{L}])/u;
const DUYET = /^(ok[ ,]*)?(go ahead|do it all|just do it|proceed)/;
const NHO = /^(ok|u|duoc|tiep|lam tiep|chay|mo|xem|gui|doi|sua chu|doi mau|bo|them dau|may|sao|the nao|co |la gi)\b/;
function coViec(text) {
  const goc = String(text || '').normalize('NFC').toLowerCase().trim(), t = bo(goc);
  if (DUYET.test(goc)) return 'vua';
  const l = LON.exec(goc), x = SUA.exec(goc);
  if (t.length > 600 || l && !(x && x.index < l.index)) return 'lon';
  if (t.length < 60 && (NHO.test(t) || t.endsWith('?') || t.split(/\s+/).length <= 6)) return 'nho';
  return 'vua';
}
const TD = ' Keep the progress bar accurate: reprint [[TIEN-DO]] right after each step, with (~minutes) per step and % for the current one.';
const DAN = {
  nho: 'Small task: do it directly, no sub-agents, answer briefly.',
  vua: 'Medium task: work alone, take the shortest path; if there is something visual, run one quality review before reporting done.' + TD,
  lon: 'Large task: BEFORE STARTING, state the shortest approach, risks and agents needed, then stop and wait for approval.' + TD
};
// Sếp chọn cách làm cho từng dự án: tự làm đến cùng, hay hỏi hết trước khi làm
const KIEU = {
  tudong: 'RUN TO THE END, DO NOT ASK: no questions, no waiting for approval; choose the most reasonable option and record it; work until complete and self-check before reporting. But never do these yourself: spending money, deleting unrecoverable things, publishing/sending/deploying, logging in or passwords/OTP, taking over the screen. For those, write a [NEEDS YOU] line and continue with the rest.',
  hoiky: 'ASK EVERYTHING FIRST: if this is a new task, list everything the user must decide or provide (numbered, one [NEEDS YOU] line each with your suggested option), then stop and wait. If this message answers your question or is only a question, just answer or do it; ask again if something new is unclear, do not guess.'
};
function dan(text, kieu) {
  const co = coViec(text);
  if (!KIEU[kieu]) return DAN[co];
  return (co === 'lon' ? 'Large task.' + TD : DAN[co]) + ' ' + KIEU[kieu];
}
module.exports = { coViec, DAN, KIEU, dan };
