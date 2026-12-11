import type { ReactNode } from 'react';
import Link from 'next/link';

export function ReviewHeader({children,brandHref='/review'}:{children?:ReactNode;brandHref?:string}) {
  return <header className="app-header">
    <Link className="brand" href={brandHref} prefetch={false}><svg width="25" height="25" viewBox="0 0 24 24" fill="none" aria-hidden="true"><path d="M4 4h6c2 0 3 1 3 3v14c0-2-2-3-4-3H4V4Zm9 3c0-2 2-3 6-3v14c-3 0-6 1-6 3"/></svg><span>Meal Note</span></Link>
    {children && <div className="header-actions">{children}</div>}
  </header>;
}
