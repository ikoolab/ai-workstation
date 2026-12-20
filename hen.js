// Lượt đã hết nhưng phiên còn hẹn giờ (ScheduleWakeup, CronCreate): phải giữ tiến trình sống,
// đóng stdin là claude thoát và lịch hẹn mất — việc dài đứt giữa chừng.
const DU = 90e3; // giờ hẹn được làm tròn lên phút, chừa dư
function luc(cron, recurring, now) {
  if (recurring !== false) return now + 7 * 864e5; // lịch lặp tự hết hạn sau 7 ngày
  const [m, h, d, th] = String(cron).trim().split(/\s+/).map(x => /^\d+$/.test(x) ? +x : null);
  if ([m, h, d, th].includes(null)) return now + 8 * 864e5;
  const t = new Date(now); t.setMonth(th - 1, d); t.setHours(h, m, 0, 0);
  if (+t < now - 6e4) t.setFullYear(t.getFullYear() + 1);
  return +t;
}
// đọc từng dòng stream-json của claude, ghi lại lịch đang chờ vào c.hen
function ghi(c, o, now = Date.now()) {
  if (o.parent_tool_use_id != null) return;
  const h = c.hen || (c.hen = { wake: 0, wakeId: '', cron: new Map() });
  // lượt mới bắt đầu sau giờ hẹn = lịch một lần đã nổ, khỏi chờ thêm
  if (o.type === 'system' && o.subtype === 'init') {
    if (h.wake && now >= h.wake) h.wake = 0;
    for (const [k, v] of h.cron) if (v.at <= now) h.cron.delete(k);
  }
  const blocks = Array.isArray(o.message?.content) ? o.message.content : [];
  if (o.type === 'assistant') for (const b of blocks) {
    if (b.type !== 'tool_use') continue;
    const a = b.input || {};
    if (b.name === 'ScheduleWakeup') {
      h.wakeId = b.id;
      h.wake = a.stop ? 0 : now + Math.min(Math.max(+a.delaySeconds || 60, 60), 3600) * 1000;
    }
    if (b.name === 'CronCreate') h.cron.set(b.id, { id: '', at: luc(a.cron, a.recurring, now) });
    if (b.name === 'CronDelete') for (const [k, v] of h.cron) if (v.id === a.id) h.cron.delete(k);
  }
  if (o.type === 'user') for (const b of blocks) {
    if (b.type !== 'tool_result') continue;
    const t = JSON.stringify(b.content || '');
    if (b.tool_use_id === h.wakeId) {
      const s = /\(in (\d+)s\)/.exec(t);
      if (b.is_error) h.wake = 0; else if (s && h.wake) h.wake = now + +s[1] * 1000;
    }
    const v = h.cron.get(b.tool_use_id);
    if (v) { if (b.is_error) h.cron.delete(b.tool_use_id); else v.id = /(?:task|job)\s+([0-9a-f]{6,})/i.exec(t)?.[1] || ''; }
  }
}
// mốc hẹn gần nhất còn ở phía trước, 0 = không còn gì để chờ
function cho(c, now = Date.now()) {
  const h = c.hen; if (!h) return 0;
  const l = [h.wake, ...[...h.cron.values()].map(v => v.at)].filter(t => t && t + DU > now);
  return l.length ? Math.min(...l) : 0;
}
module.exports = { ghi, cho };
