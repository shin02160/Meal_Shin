'use client';
import {Analytics,type BeforeSendEvent} from '@vercel/analytics/next';

// Only page views; never include diary query values or bearer-link fragments.
export function pageViewOnly(event:BeforeSendEvent):BeforeSendEvent|null {
  if(event.type!=='pageview')return null;
  try {
    const url=new URL(event.url);
    if(url.pathname.startsWith('/review/quick-record')||url.pathname.startsWith('/api/owner'))return null;
    url.search='';
    url.hash='';
    return {...event,url:url.toString()};
  } catch {return null;}
}
export function SiteAnalytics() {
  return <Analytics beforeSend={pageViewOnly}/>;
}
