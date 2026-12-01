import { FoodLibrary } from '../food-library';
import {WellnessScreen} from '../wellness-screen';
import { authenticate, publicOrigin } from '../../../lib/auth';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { todayKst } from '../../../lib/date';
import { completedWeek,periodFor,periodKey } from '../../../lib/period';
import { isPublicHost } from '../../../lib/public-host';
import { DiaryShell } from '../diary-shell';
import { DiaryNav } from '../diary-ui';
import { ReviewHeader } from '../review-header';
import { SignOutButton } from '../sign-out-button';
import { PeriodScreen } from './period-screen';
import { GoalsScreen } from './goals-screen';
import { ReviewScreen } from '../review-screen';
import { isDate } from '../../../lib/date';

export const dynamic = 'force-dynamic';
export default async function Page({params,searchParams}:{params:Promise<{view:string}>;searchParams:Promise<{date?:string;key?:string;food?:string;mode?:string}>}) {
  const {view} = await params;
  if (view !== 'wellness' && view !== 'foods' && view !== 'home' && view !== 'weekly' && view !== 'monthly' && view !== 'goals') notFound();
  const requestHeaders = await headers();
  if (!isPublicHost(requestHeaders.get('host') ?? '')) redirect('/review');
  try {
    await authenticate(new Request(publicOrigin,{headers:{cookie:requestHeaders.get('cookie') ?? ''}}));
  } catch {
    redirect('/review?next=' + view);
  }
  const today = todayKst();
  if(view==='home') {
    const {date}=await searchParams;
    return <ReviewScreen initialScreen="home" initialDate={date&&isDate(date)&&date!=='9999-12-31'?date:today} publicAccess/>;
  }
  if(view==='wellness'){const q=await searchParams;const day=q.date&&isDate(q.date)&&q.date>='1901-01-02'&&q.date<=today?q.date:today;return <DiaryShell className="diary-app editorial-app" header={<ReviewHeader brandHref="/review/home"><SignOutButton/></ReviewHeader>} navigation={<DiaryNav active="analysis" date={day}/>}><WellnessScreen initialDate={day} today={today} initialMode={q.mode==='weekly'||q.mode==='monthly'?q.mode:'day'}/></DiaryShell>;}
  if(view==='foods') {const {food}=await searchParams;return <DiaryShell className="diary-app" header={<ReviewHeader brandHref="/review/home"><SignOutButton/></ReviewHeader>} navigation={<DiaryNav active="records" date={today}/>}><FoodLibrary foodId={food}/></DiaryShell>;}
  const query=await searchParams;
  let initialKey=view==='goals'?'':view==='weekly'?completedWeek(today).key:periodKey(view,today);
  if(view!=='goals'&&query.key){try{initialKey=periodFor(view,query.key).key;}catch{ /* Preserve the existing current-period fallback. */ }}
  return <DiaryShell className={view==='goals'?'diary-app diary-goals-page':'diary-app editorial-app'}
    header={<ReviewHeader brandHref="/review/home"><SignOutButton/></ReviewHeader>}
    navigation={<DiaryNav active={view==='goals'?'goals':'analysis'} date={today}/>}>
    {view==='goals'&&<div className="diary-page-heading"><div><p className="diary-eyebrow">Little steps, every day</p><h1>개선 목표</h1><p className="diary-muted">실천의 결과와 근거를 한곳에서 돌아보세요.</p></div></div>}
    {view === 'goals' ? <GoalsScreen today={today}/> : <PeriodScreen type={view} initialKey={initialKey}/>}
  </DiaryShell>;
}
