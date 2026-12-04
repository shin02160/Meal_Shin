import {HttpError} from './errors';
import {isDate,shiftDate} from './date';
import {sleepStages,SLEEP_SESSION_GAP_MINUTES,SLEEP_MIN_UNBOUNDED_COMPLETE_MINUTES,type SleepSyncInput,type SleepSample,type SleepStage,type SleepSegment,type MeasuredSleep} from './sleep-health-contracts';
const invalid=()=>new HttpError(422,'수면 요청의 날짜·시각·단계·출처를 확인해 주세요.');
const conflict=()=>new HttpError(409,'수면 날짜·측정 시간대 또는 겹치는 출처를 확인해 주세요. 기존 기록은 유지합니다.');
export function offsetMinutes(value:string) {
 const m=value.match(/(Z|[+-]\d{2}:\d{2})$/);if(!m)throw invalid();if(m[1]==='Z')return 0;
 const hour=Number(m[1].slice(1,3)),minute=Number(m[1].slice(4));if(hour>14||minute>59||hour===14&&minute!==0)throw invalid();return (hour*60+minute)*(m[1][0]==='-'?-1:1);
}
export function sleepInstant(value:unknown):number {
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d{1,3})?(?:Z|[+-]\d{2}:\d{2})$/.test(value))throw invalid();
 const offset=offsetMinutes(value),at=Date.parse(value);if(!Number.isFinite(at)||new Date(at+offset*60000).toISOString().slice(0,19)!==value.slice(0,19))throw invalid();return at;
}
export function zoneOffset(at:number,zone:string) {
 if(/^UTC[+-]\d{2}:\d{2}$/.test(zone))return offsetMinutes(zone.slice(3));
 const parts=new Intl.DateTimeFormat('en-US',{timeZone:zone,timeZoneName:'longOffset'}).formatToParts(at).find(p=>p.type==='timeZoneName')!.value;
 return parts==='GMT'?0:offsetMinutes(parts.replace('GMT',''));
}
export function sleepLocalISO(at:number,zone:string) {
 const offset=zoneOffset(at,zone),sign=offset<0?'-':'+';return new Date(at+offset*60000).toISOString().replace('Z','')+sign+String(Math.floor(Math.abs(offset)/60)).padStart(2,'0')+':'+String(Math.abs(offset)%60).padStart(2,'0');
}
export const sleepLocalDay=(at:number,zone:string)=>sleepLocalISO(at,zone).slice(0,10);
function zoneFor(input:SleepSyncInput) {
 let zone=input.timeZone;
 if(zone){try{zoneOffset(Date.now(),zone);}catch{throw invalid();}}
 else {
  const offsets=new Set(input.samples.map(s=>offsetMinutes(s.end)));
  if(offsets.size>1)throw conflict();const sample=input.samples[0];
  if(!sample||sample.end.endsWith('Z'))throw conflict();zone='UTC'+sample.end.slice(-6);
 }
 for(const sample of input.samples)for(const at of [sample.start,sample.end])if(zoneOffset(sleepInstant(at),zone)!==offsetMinutes(at))throw conflict();
 return zone;
}
export function validateSleepSync(value:unknown,now=Date.now(),reprocess=false):SleepSyncInput {
 if(!value||typeof value!=='object'||Array.isArray(value))throw invalid();
 const b=value as Record<string,unknown>;
 if(b.collectionPath!==undefined&&b.collectionPath!=='appleHealth')throw invalid();
 if(b.confirmReduction!==undefined&&typeof b.confirmReduction!=='boolean')throw invalid();
 if(b.confirmReduction===true&&!reprocess)throw new HttpError(403,'수면 축소 정정은 별도 재처리 권한으로 확인해 주세요.');
 if(b.schemaVersion!==1||typeof b.requestId!=='string'||!/^[-a-zA-Z0-9_]{8,100}$/.test(b.requestId)||typeof b.targetSleepDate!=='string'||!isDate(b.targetSleepDate)||b.targetSleepDate<'2000-01-01'||!Array.isArray(b.samples)||b.samples.length>2000||b.timeZone!==undefined&&(typeof b.timeZone!=='string'||b.timeZone.length>80))throw invalid();
 const from=sleepInstant(b.windowStart),to=sleepInstant(b.windowEnd),collected=sleepInstant(b.collectedAt);
 if(to<=from||to-from>72*3600000||to>now+300000||collected>now+300000||collected<to||!reprocess&&now-collected>72*3600000)throw invalid();
 const samples=b.samples.map((raw,index)=>{
  if(!raw||typeof raw!=='object'||Array.isArray(raw))throw invalid();const s=raw as Record<string,unknown>;
  if(!sleepStages.includes(s.stage as SleepStage))throw new HttpError(422,'samples['+index+'].stage: core/deep/rem/awake/inBed/asleepUnspecified 중 하나로 변환해 주세요.');
  if(!['appleWatch','appleHealth','unknown'].includes(s.sourceKind as string))throw new HttpError(422,'samples['+index+'].sourceKind를 확인해 주세요.');
  const start=sleepInstant(s.start),end=sleepInstant(s.end);
  if(end<=start||start<from||end>to||end>now||!sleepStages.includes(s.stage as SleepStage)||!['appleWatch','appleHealth','unknown'].includes(s.sourceKind as string))throw invalid();
  for(const key of ['sourceId','sampleId'])if(s[key]!==undefined&&(typeof s[key]!=='string'||(s[key] as string).length>128))throw invalid();
  return {start:s.start,end:s.end,stage:s.stage,sourceKind:s.sourceKind,...(s.sourceId?{sourceId:s.sourceId}:{}),...(s.sampleId?{sampleId:s.sampleId}:{})} as SleepSample;
 });
 const input={schemaVersion:1,collectionPath:'appleHealth',requestId:b.requestId,...(b.confirmReduction===true?{confirmReduction:true}:{}),targetSleepDate:b.targetSleepDate,timeZone:b.timeZone,windowStart:b.windowStart,windowEnd:b.windowEnd,collectedAt:b.collectedAt,samples} as SleepSyncInput;
 const zone=samples.length?zoneFor(input):input.timeZone||'UTC';let day:string;try{day=sleepLocalDay(now,zone);}catch{throw invalid();}
 if(input.targetSleepDate>day||input.targetSleepDate<shiftDate(day,reprocess?-366:-3))throw invalid();return input;
}
type Span={a:number;b:number;stage:SleepStage};
const asleep=(s:SleepStage)=>!['inBed','awake'].includes(s);
const overlaps=(a:Span,b:Span)=>a.a<b.b&&b.a<a.b;
function union(spans:Span[]):Span[]{const out:Span[]=[];for(const s of [...spans].sort((a,b)=>a.a-b.a||a.b-b.b)){const prev=out.at(-1);if(prev&&prev.stage===s.stage&&s.a<=prev.b)prev.b=Math.max(prev.b,s.b);else out.push({...s});}return out;}
const minutes=(ms:number)=>Math.round(ms/60000*10000)/10000;
export function normalizeSleep(input:SleepSyncInput):MeasuredSleep|null {
 if(!input.samples.length)return null;
 const zone=zoneFor(input),dedup=new Map<string,SleepSample>(),ids=new Map<string,string>();
 for(const s of input.samples){const key=[s.sourceKind,s.sourceId||'',s.stage,sleepInstant(s.start),sleepInstant(s.end)].join('|');if(s.sampleId){const id=s.sourceKind+'|'+s.sampleId,prev=ids.get(id);if(prev&&prev!==key)throw conflict();ids.set(id,key);}dedup.set(key,s);}
 const samples=[...dedup.values()];
 const candidates:{spans:Span[];pool:Span[];a:number;b:number;total:number;device:string;kind:'appleWatch'|'appleHealth'|'unknown'}[]=[];
 function boundary(day:string,hour:number){let at=Date.parse(day+'T'+String(hour).padStart(2,'0')+':00:00Z');for(let i=0;i<3;i++)at=Date.parse(day+'T'+String(hour).padStart(2,'0')+':00:00Z')-zoneOffset(at,zone)*60000;return at;}
 for(const kind of ['appleWatch','appleHealth','unknown'] as const){
 const pool=samples.filter(s=>s.sourceKind===kind),devices=[...new Set(pool.filter(s=>asleep(s.stage)).map(s=>s.sourceId||''))];
 for(const device of devices){
  const raw=pool.filter(s=>(s.sourceId||'')===device).map(s=>({a:sleepInstant(s.start),b:sleepInstant(s.end),stage:s.stage}));
  const details=raw.filter(s=>['core','deep','rem'].includes(s.stage));
  for(let i=0;i<details.length;i++)for(let j=i+1;j<details.length;j++)if(details[i].stage!==details[j].stage&&overlaps(details[i],details[j]))throw conflict();
  const normalized:Span[]=[];
  for(const stage of ['core','deep','rem','awake','inBed'] as SleepStage[])normalized.push(...union(raw.filter(s=>s.stage===stage)));
  for(const span of union(raw.filter(s=>s.stage==='asleepUnspecified'))){let remains=[span];for(const cut of details)remains=remains.flatMap(s=>!overlaps(s,cut)?[s]:[{...s,b:Math.min(s.b,cut.a)},{...s,a:Math.max(s.a,cut.b)}].filter(s=>s.b>s.a));normalized.push(...remains);}
  const sleeping=union(normalized.filter(s=>asleep(s.stage))).sort((a,b)=>a.a-b.a);
  for(const a of normalized.filter(s=>s.stage==='awake'))if(sleeping.some(b=>overlaps(a,b)))throw conflict();
  const groups:Span[][]=[];for(const s of sleeping){const group=groups.at(-1);if(group&&s.a-group.at(-1)!.b<=SLEEP_SESSION_GAP_MINUTES*60000)group.push(s);else groups.push([s]);}
  for(const spans of groups){const a=spans[0].a,b=spans.at(-1)!.b;if(sleepLocalDay(b,zone)!==input.targetSleepDate||b<=boundary(shiftDate(input.targetSleepDate,-1),18)||a>=boundary(input.targetSleepDate,12))continue;
   candidates.push({spans,pool:normalized,a,b,total:spans.reduce((sum,s)=>sum+s.b-s.a,0),device,kind});}
 }
 }
 if(!candidates.length)return null;
 const preferred=candidates.some(c=>c.kind==='appleWatch')?candidates.filter(c=>c.kind==='appleWatch'):candidates.some(c=>c.kind==='appleHealth')?candidates.filter(c=>c.kind==='appleHealth'):candidates;
 if(new Set(preferred.map(c=>c.device)).size>1)throw conflict();
 preferred.sort((a,b)=>b.total-a.total);if(preferred[1]&&preferred[0].total===preferred[1].total)throw conflict();const c=preferred[0];
 const awake=union(c.pool.filter(s=>s.stage==='awake'&&s.a<c.b&&s.b>c.a).map(s=>({...s,a:Math.max(s.a,c.a),b:Math.min(s.b,c.b)})));
 const spans=[...c.spans,...awake].sort((a,b)=>a.a-b.a),timeline:SleepSegment[]=[];let cursor=c.a;
 for(const s of spans){if(s.a>cursor)timeline.push({start:sleepLocalISO(cursor,zone),end:sleepLocalISO(s.a,zone),stage:'gap'});const previous=timeline.at(-1);if(previous&&previous.stage===s.stage&&Date.parse(previous.end)===s.a)previous.end=sleepLocalISO(s.b,zone);else timeline.push({start:sleepLocalISO(s.a,zone),end:sleepLocalISO(s.b,zone),stage:s.stage as SleepSegment['stage']});cursor=Math.max(cursor,s.b);}
 const hasGap=timeline.some(s=>s.stage==='gap'),detailed=c.spans.some(s=>s.stage!=='asleepUnspecified'),unspecified=c.spans.filter(s=>s.stage==='asleepUnspecified').reduce((n,s)=>n+s.b-s.a,0);
 const beds=union(c.pool.filter(s=>s.stage==='inBed'&&s.a<c.b&&s.b>c.a));const bed=beds.length===1&&beds[0].a<=c.a&&beds[0].b>=c.b&&beds[0].b-beds[0].a<=24*3600000?beds[0]:null;
 const warnings:string[]=[];if(c.kind!=='appleWatch')warnings.push('DEVICE_UNVERIFIED','VALIDATION_PENDING');if(!bed)warnings.push('IN_BED_UNAVAILABLE');if(hasGap)warnings.push('UNMEASURED_GAP');if(!detailed)warnings.push('STAGES_UNAVAILABLE');
 const clipped=c.a<=sleepInstant(input.windowStart)+60000||c.b>=sleepInstant(input.windowEnd)-60000;
 const insufficient=!bed&&c.total<SLEEP_MIN_UNBOUNDED_COMPLETE_MINUTES*60000;
 const complete=c.kind==='appleWatch'&&detailed&&!hasGap&&!unspecified&&!clipped&&!insufficient;
 if(insufficient)warnings.push('INSUFFICIENT_COVERAGE');if(!complete)warnings.push('PARTIAL_COVERAGE');
 const total=(stage:SleepStage)=>minutes(c.spans.filter(s=>s.stage===stage).reduce((sum,s)=>sum+s.b-s.a,0));
 return {collectionPath:'appleHealth',deviceVerification:c.kind==='appleWatch'?'identified':'unverified',sleepDate:input.targetSleepDate,measuredStart:sleepLocalISO(c.a,zone),measuredEnd:sleepLocalISO(c.b,zone),timeZone:zone,source:c.kind==='appleWatch'?'Apple Watch':'Apple 건강',syncState:complete?'complete':'partial',timeline:{v:1,segments:timeline},warnings,metrics:{asleepMinutes:minutes(c.total),coreMinutes:detailed?total('core'):null,deepMinutes:detailed?total('deep'):null,remMinutes:detailed?total('rem'):null,unspecifiedMinutes:minutes(unspecified),awakeMinutes:awake.length?minutes(awake.reduce((n,s)=>n+s.b-s.a,0)):complete?0:null,awakeningCount:awake.length||complete?awake.length:null,efficiencyPercent:bed?Math.round(c.total/(bed.b-bed.a)*1000)/10:null}};
}
