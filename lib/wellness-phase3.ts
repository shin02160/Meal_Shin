import {measuredFromPage} from './sleep-health-properties';
import {sleepHealthSummary} from './sleep-health-summary';
import {notionDay,shiftDate,timestamp} from './date';
import {HttpError} from './errors';
import {text,type Page} from './notion';
import {average,checkedNumber,sumDecimal} from './wellness-phase2';
import type {SleepEpisode,ExerciseEvent,Feeling,CaffeineRecord} from './wellness-contracts';
export function projectSleep(pages:Page[]):SleepEpisode[] {
 const seen=new Set<string>(),keys=new Set<string>();
 const rows=pages.flatMap(page=>{
  if(seen.has(page.id))return [];seen.add(page.id);
  const p=page.properties,key=text(p['원본 키']?.rich_text);
  if(key&&keys.has(key))throw new HttpError(409,'동일 수면 episode 원본 키가 중복되어 있습니다.');
  if(key)keys.add(key);
  const measured=measuredFromPage(page);
  const hasAuto=!!text(p['동기화 키']?.rich_text);
  const issues:string[]=[],bed=p['취침']?.date?.start??null,wake=p['기상']?.date?.start??null;
  const start=timestamp(bed),end=timestamp(wake);
  const interval=Number.isFinite(start)&&Number.isFinite(end)&&end>=start?(end-start)/60000:null;
  if((!bed||!wake)&&!measured)issues.push('취침 또는 기상이 기록되지 않아 구간을 계산하지 않습니다.');
  else if(bed&&wake&&interval===null)issues.push('실제 취침·기상 datetime과 시간 순서를 확인해 주세요.');
  const actual=checkedNumber(page,'실제 수면(분)',issues,0,Infinity);
  if(actual!==null&&interval!==null&&actual>interval)issues.push('실제 수면이 취침~기상 구간보다 깁니다.');
  const satisfaction=checkedNumber(page,'수면 만족도',issues,1,5,true),awakenings=checkedNumber(page,'중간 각성 횟수',issues,0,Infinity,true);
  const memo=text(p['메모']?.rich_text);
  return [{id:page.id,key,bed,wake,day:measured?.sleepDate??p['수면 날짜']?.date?.start??notionDay(wake??bed??''),interval,actual,satisfaction,awakenings,accuracy:p['기록 정확도']?.select?.name??'미확인',memo,nap:/낮잠/.test(memo),issues,overlap:false,manual:{bed,wake,actual,awakenings,satisfaction,memo},measured,effective:{actual:measured?.syncState==='complete'?measured.metrics.asleepMinutes:actual,source:measured?.syncState==='complete'?measured.source:'직접 입력'},syncState:measured?.syncState??null,sleepDate:measured?.sleepDate??p['수면 날짜']?.date?.start??(wake?notionDay(wake):null),source:measured?.source??'직접 입력',syncedAt:p['최종 동기화 일시']?.date?.start??null,measurementIssues:hasAuto&&!measured?['저장된 측정 구간을 확인할 수 없어 직접 입력값을 유지합니다.']:[]}];
 });
 for(let i=0;i<rows.length;i++)for(let j=i+1;j<rows.length;j++){
  const a=rows[i],b=rows[j];
  if(a.interval!==null&&b.interval!==null&&timestamp(a.bed)<timestamp(b.wake)&&timestamp(b.bed)<timestamp(a.wake)){
   a.overlap=b.overlap=true;
  }
 }
 for(const row of rows)if(row.overlap)row.issues.push('다른 수면 episode와 겹쳐 합산·평균에서 제외합니다.');
 const order=(row:SleepEpisode)=>Number.isFinite(timestamp(row.wake))?timestamp(row.wake):timestamp(row.bed);
 return rows.sort((a,b)=>order(a)-order(b)||a.id.localeCompare(b.id));
}
export function sleepSummary(rows:SleepEpisode[],start:string,end:string) {
 const selected=rows.filter(row=>row.day>=start&&row.day<=end);
 const valid=selected.filter(row=>!row.nap&&!row.issues.length&&row.interval!==null);
 const dayCount=(Date.parse(shiftDate(end,1))-Date.parse(start))/86400000;
 const days=[...new Set(valid.map(row=>row.day))];
 const daily=days.map(day=>{const episodes=valid.filter(row=>row.day===day);return {interval:episodes.reduce((sum,row)=>sum+row.interval!,0),actual:episodes.every(row=>row.actual!==null)?episodes.reduce((sum,row)=>sum+row.actual!,0):null};});
 return {health:sleepHealthSummary(selected,start,end),rows:selected,nightCount:valid.length,napCount:selected.filter(row=>row.nap).length,invalid:selected.filter(row=>row.issues.length>0).length,missingDays:dayCount-days.length,
 intervalAverage:average(daily.map(row=>row.interval)),actualAverage:average(daily.flatMap(row=>row.actual===null?[]:[row.actual])),actualResponses:daily.filter(row=>row.actual!==null).length,
 satisfactionAverage:average(valid.flatMap(row=>row.satisfaction===null?[]:[row.satisfaction])),days:Array.from({length:dayCount},(_,index)=>{const day=shiftDate(start,index);return {day,episodes:valid.filter(row=>row.day===day).map(row=>({id:row.id,bed:row.bed,wake:row.wake,interval:row.interval,actual:row.actual}))};})};
}
export function projectExercise(pages:Page[],start:string,end:string):ExerciseEvent[] {
 const seen=new Set<string>();
 return pages.flatMap(page=>{
  if(seen.has(page.id))return [];seen.add(page.id);
  const p=page.properties,name=text(p.Name?.title),calendar=text(p['Source Calendar Name']?.rich_text),at=p.Start?.date?.start??'',day=notionDay(at);
  // Only explicit exercise calendars or titles qualify, never all calendar events.
  if(day<start||day>end||!(/^(운동|필라테스|요가|헬스|수영|러닝|걷기)(?:\s|$)/.test(name)||calendar==='운동'))return [];
  const until=p.End?.date?.start??p.Start?.date?.end??null,allDay=p['All Day']?.checkbox===true;
  const minutes=!allDay&&Number.isFinite(timestamp(at))&&Number.isFinite(timestamp(until))&&timestamp(until)>=timestamp(at)?(timestamp(until)-timestamp(at))/60000:null;
  return [{id:page.id,name,start:at,end:until,status:p.Status?.select?.name??'unknown',calendar,allDay,scheduledMinutes:minutes,performed:false as const}];
 });
}
export function caffeineBeforeSleep(rows:CaffeineRecord[],sleep:SleepEpisode[]) {
 return sleep.filter(row=>!row.nap&&!row.issues.length&&Number.isFinite(timestamp(row.bed))).map(row=>{
  const bed=timestamp(row.bed);
  const matched=rows.filter(drink=>Number.isFinite(timestamp(drink.at))&&timestamp(drink.at)>=bed-86400000&&timestamp(drink.at)<bed).sort((a,b)=>timestamp(a.at)-timestamp(b.at));
  const known=matched.filter(drink=>drink.caffeine!==null);
  return {sleepId:row.id,day:row.day,bed:row.bed,matchedIds:matched.map(drink=>drink.id),total:known.length?sumDecimal(known.map(drink=>drink.caffeine!)):null,unknown:matched.length-known.length,estimated:known.filter(drink=>drink.accuracy==='추정값').length,lastAt:known.filter(drink=>drink.caffeine!>0).at(-1)?.at??null,satisfaction:row.satisfaction};
 });
}
type Observation={value:number;day:string;sourceIds:string[];estimated:boolean};
export function compareGroups(title:string,a:Observation[],b:Observation[],missing:number,groupA:string,groupB:string) {
 const ready=a.length>=5&&b.length>=5;
 return {title,status:ready?'관찰':'기록 축적 중',groupA,groupB,countA:a.length,countB:b.length,averageA:ready?average(a.map(row=>row.value)):null,averageB:ready?average(b.map(row=>row.value)):null,missing,estimated:a.concat(b).filter(row=>row.estimated).length,estimatedRatio:a.length+b.length?a.concat(b).filter(row=>row.estimated).length/(a.length+b.length):null,observations:ready?a.concat(b):[],
 limitation:'그룹별 5건은 보수적인 표시 기준이며 통계적 유의성을 뜻하지 않습니다. 자기보고·누락·식사 구성·수면·일정 등 교란요인이 있어 인과관계를 판단할 수 없습니다.'};
}
export function activityPatterns(rows:Feeling[],totalMeals=rows.length) {
 return ['졸림','더부룩함','만족도'].map(metric=>{
  const eligible=rows.filter(row=>row.activityValid&&['활동함','활동 안 함'].includes(row.activity)&&(metric==='만족도'?row.satisfaction!==null:row.conditions.length>0));
  const observations=(activity:string)=>eligible.filter(row=>row.activity===activity).map(row=>({value:metric==='만족도'?row.satisfaction!:Number(row.conditions.includes(metric)),day:row.day,sourceIds:[row.id,row.mealId],estimated:false}));
  return {...compareGroups('식후 활동과 '+metric,observations('활동함'),observations('활동 안 함'),Math.max(0,totalMeals-eligible.length),'활동함','활동 안 함'),orderNotice:'평가 시각과 활동의 선후가 불명확할 수 있어 시간적 선후나 효과로 해석하지 않습니다.'};
 });
}
