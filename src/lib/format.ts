export function formatCurrency(amount: number): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
    maximumFractionDigits: 2,
  }).format(amount);
}

export function formatDateTime(value: string | Date): string {
  // DB timestamps are UTC without a zone suffix — append 'Z' when unzoned so
  // JS parses them as UTC. Rendered in a fixed IST timezone so server and
  // client components display identical values.
  const date =
    typeof value === 'string'
      ? new Date(`${value.replace(' ', 'T')}${/Z$|[+-]\d\d:?\d\d$/.test(value) ? '' : 'Z'}`)
      : value;
  return new Intl.DateTimeFormat('en-IN', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Kolkata',
  }).format(date);
}

export function formatDuration(seconds: number): string {
  if (!seconds) return '0s';
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return m > 0 ? `${m}m ${s}s` : `${s}s`;
}
