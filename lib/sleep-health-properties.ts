import {HttpError} from './errors';
import {text,type Page} from './notion';
import {sleepAutomaticFields,sleepManualFields,type MeasuredSleep} from './sleep-health-contracts';
import {sleepInstant,sleepLocalDay,zoneOffset} from './sleep-health-normalize';
export const sleepSyncKey=(day:string)=>'sleep:health:'+day;
export function sleepRich(value:string) {
 const chunks:{type:'text';text:{content:string}}[]=[];let current='';
 for(const character of value){if(current.length+character.length>1800){chunks.push({type:'text',text:{content:current}});current='';}current+=character;}
 if(current)chunks.push({type:'text',text:{content:current}});if(chunks.length>100)throw new HttpError(422,'수면 구간이 너무 많습니다. 대표 수면의 조회 범위를 확인해 주세요.');return chunks;
}
// Notion date fields are a minute-precision index. Exact sample instants stay in the JSON.
export function sleepNotionDateMatches(actual:string|undefined,expected:string){
 if(!actual?.includes('T')||!expected.includes('T'))return false;
 const a=Date.parse(actual),b=Date.parse(expected);return Number.isFinite(a)&&Number.isFinite(b)&&(a===b||a%60000===0&&a===Math.floor(b/60000)*60000);
}
export function sleepSyncStampMatches(page:Page,expected:string){
 try{const timeline=JSON.parse(text(page.properties['수면 구간 JSON']?.rich_text));return (timeline.syncedAt===undefined||timeline.syncedAt===expected)&&sleepNotionDateMatches(page.properties['최종 동기화 일시']?.date?.start,expected);}catch{return false;}
}
export function sleepSyncedAt(page:Page){
 const indexed=page.properties['최종 동기화 일시']?.date?.start??null;
 try{const exact=JSON.parse(text(page.properties['수면 구간 JSON']?.rich_text)).syncedAt;if(typeof exact==='string'&&sleepSyncStampMatches(page,exact))return exact;}catch{}
 return indexed;
}
export function sleepAutomaticProperties(row:MeasuredSleep,syncedAt:string) {
 const date=(start:string)=>({date:{start:start.includes('T')?new Date(Math.floor(sleepInstant(start)/60000)*60000).toISOString():start}}),rich=(value:string)=>({rich_text:sleepRich(value)}),number=(value:number|null)=>({number:value});
 return {'수면 날짜':date(row.sleepDate),'측정 수면 시작':date(row.measuredStart),'측정 수면 종료':date(row.measuredEnd),'측정 실제 수면(분)':number(row.metrics.asleepMinutes),'측정 중간 각성 횟수':number(row.metrics.awakeningCount),'코어 수면(분)':number(row.metrics.coreMinutes),'깊은 수면(분)':number(row.metrics.deepMinutes),'REM 수면(분)':number(row.metrics.remMinutes),'단계 미분류 수면(분)':number(row.metrics.unspecifiedMinutes),'각성 시간(분)':number(row.metrics.awakeMinutes),'수면 효율(%)':number(row.metrics.efficiencyPercent),'수면 구간 JSON':rich(JSON.stringify({...row.timeline,syncedAt})),'측정 시간대':rich(row.timeZone),'수집 출처':{select:{name:row.source}},'동기화 키':rich(sleepSyncKey(row.sleepDate)),'동기화 상태':{select:{name:row.syncState==='complete'?'완료':'부분 측정'}},'최종 동기화 일시':date(syncedAt)};
}
export function measuredFromPage(page:Page):MeasuredSleep|null {
 const p=page.properties;if(!text(p['동기화 키']?.rich_text))return null;
 try {
  const sleepDate=p['수면 날짜']?.date?.start??'',indexedStart=p['측정 수면 시작']?.date?.start,indexedEnd=p['측정 수면 종료']?.date?.start,timeZone=text(p['측정 시간대']?.rich_text);
  const source=p['수집 출처']?.select?.name,sync=p['동기화 상태']?.select?.name;
  if(!['Apple Watch','Apple 건강'].includes(source??'')||!['완료','부분 측정'].includes(sync??'')||text(p['동기화 키']?.rich_text)!==sleepSyncKey(sleepDate))return null;
  const timeline=JSON.parse(text(p['수면 구간 JSON']?.rich_text));
  if(timeline.v!==1||!Array.isArray(timeline.segments)||!timeline.segments.length||timeline.segments.length>4000)return null;
  const measuredStart=timeline.segments[0].start,measuredEnd=timeline.segments.at(-1).end;
  const start=sleepInstant(measuredStart),end=sleepInstant(measuredEnd);zoneOffset(start,timeZone);
  if(end<=start||sleepLocalDay(end,timeZone)!==sleepDate||!sleepNotionDateMatches(indexedStart,measuredStart)||!sleepNotionDateMatches(indexedEnd,measuredEnd)||timeline.syncedAt!==undefined&&!sleepSyncStampMatches(page,timeline.syncedAt))return null;
  let cursor=start,total=0;const sums:Record<string,number>={core:0,deep:0,rem:0,asleepUnspecified:0,awake:0};
  for(const segment of timeline.segments){const a=sleepInstant(segment.start),b=sleepInstant(segment.end);if(a!==cursor||b<=a||b>end||!['core','deep','rem','asleepUnspecified','awake','gap'].includes(segment.stage))return null;if(segment.stage!=='gap'){sums[segment.stage]+=((b-a)/60000);if(segment.stage!=='awake')total+=(b-a)/60000;}cursor=b;}
  const number=(name:string)=>{const n=p[name]?.number;return typeof n==='number'&&Number.isFinite(n)&&n>=0?n:null;};
  const metrics={asleepMinutes:number('측정 실제 수면(분)'),coreMinutes:number('코어 수면(분)'),deepMinutes:number('깊은 수면(분)'),remMinutes:number('REM 수면(분)'),unspecifiedMinutes:number('단계 미분류 수면(분)'),awakeMinutes:number('각성 시간(분)'),awakeningCount:number('측정 중간 각성 횟수'),efficiencyPercent:number('수면 효율(%)')};
  if(cursor!==end||metrics.asleepMinutes===null||metrics.unspecifiedMinutes===null||Math.abs(total-metrics.asleepMinutes)>.001||metrics.efficiencyPercent!==null&&metrics.efficiencyPercent>100)return null;
  for(const [name,key] of [['core','coreMinutes'],['deep','deepMinutes'],['rem','remMinutes'],['asleepUnspecified','unspecifiedMinutes'],['awake','awakeMinutes']] as const)if(metrics[key]!==null&&Math.abs(metrics[key]!-sums[name])>.001)return null;
  if(metrics.awakeningCount!==null&&(!Number.isInteger(metrics.awakeningCount)||metrics.awakeningCount!==timeline.segments.filter((s:{stage:string})=>s.stage==='awake').length))return null;
  if(sync==='완료'&&([metrics.coreMinutes,metrics.deepMinutes,metrics.remMinutes,metrics.awakeMinutes,metrics.awakeningCount].some(n=>n===null)||timeline.segments.some((s:{stage:string})=>['gap','asleepUnspecified'].includes(s.stage))||source!=='Apple Watch'))return null;
  return {collectionPath:'appleHealth',deviceVerification:source==='Apple Watch'?'identified':'unverified',sleepDate,measuredStart,measuredEnd,timeZone,source:source as MeasuredSleep['source'],syncState:sync==='완료'?'complete':'partial',metrics:metrics as MeasuredSleep['metrics'],timeline,warnings:[...(source==='Apple 건강'?['DEVICE_UNVERIFIED','VALIDATION_PENDING']:[]),...(metrics.efficiencyPercent===null?['IN_BED_UNAVAILABLE']:[]),...(timeline.segments.some((s:{stage:string})=>s.stage==='gap')?['UNMEASURED_GAP']:[]),...(metrics.coreMinutes===null?['STAGES_UNAVAILABLE']:[]),...(sync==='부분 측정'?['PARTIAL_COVERAGE']:[])]};
 }catch{return null;}
}
export function measuredSignature(r:MeasuredSleep){return JSON.stringify({day:r.sleepDate,zone:r.timeZone,source:r.source,state:r.syncState,metrics:r.metrics,segments:r.timeline.segments.map(s=>[Date.parse(s.start),Date.parse(s.end),s.stage])});}
export function measuredEqual(a:MeasuredSleep,b:MeasuredSleep){return measuredSignature(a)===measuredSignature(b);}

export function sleepPropertiesMatch(page:Page,expected:ReturnType<typeof sleepAutomaticProperties>) {
 return Object.entries(expected).every(([name,value])=>{const got=page.properties[name];if('rich_text'in value)return text(got?.rich_text)===value.rich_text.map(p=>p.text.content).join('');if('date'in value)return name==='수면 날짜'?got?.date?.start===value.date.start:Date.parse(got?.date?.start??'')===Date.parse(value.date.start);if('number'in value)return (got?.number??null)===value.number;return got?.select?.name===value.select.name;});
}
export const allSleepFields={...sleepManualFields,...sleepAutomaticFields};
