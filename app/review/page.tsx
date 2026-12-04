import {reviewEntryScreen} from '../../lib/review-entry';
import { headers } from 'next/headers';
import {redirect} from 'next/navigation';
import { isPublicHost } from '../../lib/public-host';
import { ReviewScreen } from './review-screen';
import { isDate, todayKst } from '../../lib/date';

export const dynamic = 'force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<{date?:string;next?:string;meal?:string;from?:string}>}) {
  const {date,next,meal,from} = await searchParams;
  const publicAccess=isPublicHost((await headers()).get('host')??'');
  if(publicAccess&&reviewEntryScreen({date,meal})==='home')redirect('/review/home');
  return <ReviewScreen initialScreen={reviewEntryScreen({date,meal})} key={typeof date === 'string' ? date : ''} initialDate={typeof date === 'string' && isDate(date) && date !== '9999-12-31' ? date : todayKst()} initialMealId={typeof meal==='string'?meal:undefined} fromHome={from==='home'} nextView={next === 'weekly' || next === 'monthly' || next === 'goals' || next === 'home' || next === 'foods' || next === 'wellness' ? next : undefined} publicAccess={publicAccess}/>;
}
