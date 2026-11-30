import { authenticate, publicOrigin } from '../../../lib/auth';
import { headers } from 'next/headers';
import { notFound, redirect } from 'next/navigation';
import { todayKst } from '../../../lib/date';
import { periodKey } from '../../../lib/period';
import { isPublicHost } from '../../../lib/public-host';
import { ReviewNav } from '../review-nav';
import { ReviewHeader } from '../review-header';
import { SignOutButton } from '../sign-out-button';
import { PeriodScreen } from './period-screen';
import { GoalsScreen } from './goals-screen';
import { ReviewScreen } from '../review-screen';
import { isDate } from '../../../lib/date';

export const dynamic = 'force-dynamic';
export default async function Page({params,searchParams}:{params:Promise<{view:string}>;searchParams:Promise<{date?:string}>}) {
  const {view} = await params;
  if (view !== 'home' && view !== 'weekly' && view !== 'monthly' && view !== 'goals') notFound();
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
  return <main className="review-page">
    <ReviewHeader><SignOutButton/></ReviewHeader>
    <ReviewNav active={view}/>
    <div className="page-heading"><div><h1>{view === 'goals' ? '개선 목표' : view === 'weekly' ? '주간 식단 리뷰' : '월간 식단 리뷰'}</h1>
    <p>{view === 'goals' ? '목표를 먼저 확인하고 필요한 통계를 펼쳐보세요.' : '기록 현황, 저장 분석, 강사 의견을 차례로 확인하세요.'}</p></div></div>
    {view === 'goals' ? <GoalsScreen today={today}/> : <PeriodScreen type={view} initialKey={periodKey(view,today)}/>}
  </main>;
}
