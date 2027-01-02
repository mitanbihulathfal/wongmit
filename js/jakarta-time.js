export const JAKARTA = "Asia/Jakarta";
const dayFormat = new Intl.DateTimeFormat("en-CA", {
  timeZone: JAKARTA, year: "numeric", month: "2-digit", day: "2-digit"
});

export function jakartaDate(date = new Date()) {
  const parts = Object.fromEntries(dayFormat.formatToParts(date).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function homeworkReminderWindow(value, now = new Date()) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value || "")) return null;
  const end = new Date(`${value}T12:30:00+07:00`);
  if (!Number.isFinite(+end) || jakartaDate(end) !== value) return null;
  const start = new Date(+new Date(`${value}T18:00:00+07:00`) - 86400000);
  return {
    dateLabel: new Intl.DateTimeFormat("id-ID", { timeZone: JAKARTA, weekday: "short", day: "numeric", month: "short", year: "numeric" }).format(end),
    timeLabel: jakartaDate(now) === value ? "Hari ini · s.d. 12:30" : "Besok",
    active: now >= start && now <= end,
    nextTransition: now < start ? start : now <= end ? new Date(+end + 1) : null
  };
}
