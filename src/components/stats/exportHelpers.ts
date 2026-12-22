export { formatDate, formatMinutes, formatNumber } from '@/lib/format';

export function nowStamp(): string {
  return new Date().toLocaleDateString('de-DE', { day: '2-digit', month: '2-digit', year: 'numeric' });
}
