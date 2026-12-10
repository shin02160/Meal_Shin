import {notFound} from 'next/navigation';
import {QuickRecordScreen} from './quick-record-screen';
export const dynamic='force-dynamic';
export default function QuickRecordPage(){if(process.env.MEAL_QUICK_RECORD_ENABLED!=='true')notFound();return <QuickRecordScreen/>;}
