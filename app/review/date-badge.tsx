import { shortDiaryDate } from '../../lib/diary-display';

export function DateBadge({date}:{date:string}) {
  return <time className="pill diary-date-badge" dateTime={date}>{shortDiaryDate.format(new Date(date+'T00:00:00+09:00'))}</time>;
}
