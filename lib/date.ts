export function isDate(value: string): boolean {
  if (!/^(?!0000)\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(+date) && date.toISOString().slice(0, 10) === value;
}
// Date-only values already name a calendar day; timestamps require KST conversion.
export function notionDay(value: string) {
  if (isDate(value)) return value;
  const millis = timestamp(value);
  return Number.isFinite(millis) ? new Date(millis + 32400000).toISOString().slice(0,10) : '';
}
export function shiftDate(value: string, days: number) {
  const date = new Date(value + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().split('T')[0];
}
export function dateBounds(date: string) {
  return [date + 'T00:00:00+09:00', shiftDate(date, 1) + 'T00:00:00+09:00'] as const;
}
export function todayKst() {
  return new Date(Date.now() + 9 * 60 * 60 * 1000).toISOString().slice(0, 10);
}
export function timestamp(value?: string | null) {
  return value && /T.*(?:Z|[+-]\d\d:\d\d)$/.test(value) ? Date.parse(value) : NaN;
}
