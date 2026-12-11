import {isDate,todayKst} from './date';
export function reviewEntryDate(value:unknown,fallback=todayKst()):string {
 return typeof value==='string'&&isDate(value)&&value!=='9999-12-31'?value:fallback;
}
export function reviewEntryScreen(query:{date?:string;meal?:string}):'home'|'records'{
 return query.meal||query.date&&isDate(query.date)&&query.date!=='9999-12-31'?'records':'home';
}
