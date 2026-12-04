import {isDate} from './date';
export function reviewEntryScreen(query:{date?:string;meal?:string}):'home'|'records'{
 return query.meal||query.date&&isDate(query.date)&&query.date!=='9999-12-31'?'records':'home';
}
