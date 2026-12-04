import {test} from 'node:test';import assert from 'node:assert/strict';
import {normalizeSleep,validateSleepSync,sleepLocalDay} from '../lib/sleep-health-normalize';
import {sleepRich,sleepAutomaticProperties,measuredFromPage,measuredEqual,sleepNotionDateMatches,sleepSyncStampMatches} from '../lib/sleep-health-properties';
import {sleepHealthSummary} from '../lib/sleep-health-summary';
import {projectSleep,sleepSummary} from '../lib/wellness-phase3';
import type {Page} from '../lib/notion';
import {sleepInput,healthNow} from './sleep-health-fixture';
const rich=(plain_text:string)=>[{plain_text}];
const page=(id:string,day:string,actual:number|null):Page=>({id,properties:{'기록명':{title:rich(day+' 수면')},'기상':{date:{start:day+'T07:00:00+09:00'}},'취침':{date:{start:day+'T00:00:00+09:00'}},'실제 수면(분)':{number:actual},'수면 만족도':{number:4}}});
function readProps(properties:Record<string,unknown>):Page['properties']{return JSON.parse(JSON.stringify(properties),(key,value)=>key==='rich_text'||key==='title'?value.map((p:{text:{content:string}})=>({plain_text:p.text.content})):value);}
test('SL13/17/20/21 fixture: 290 actual, 170 core, 10 awake, 1 awakening, efficiency 92.1',()=>{
 const row=normalizeSleep(validateSleepSync(sleepInput(),healthNow))!;
 assert.deepEqual(row.metrics,{asleepMinutes:290,coreMinutes:170,deepMinutes:60,remMinutes:60,unspecifiedMinutes:0,awakeMinutes:10,awakeningCount:1,efficiencyPercent:92.1});assert.equal(row.sleepDate,'2026-12-03');assert.equal(row.syncState,'complete');assert.equal(row.source,'Apple Watch');
 const input=sleepInput();input.samples=input.samples.filter(s=>s.stage!=='inBed');assert.equal(normalizeSleep(input)!.metrics.efficiencyPercent,null);
 input.samples=input.samples.filter(s=>s.stage!=='awake');const partial=normalizeSleep(input)!;assert.equal(partial.metrics.asleepMinutes,290);assert.equal(partial.metrics.awakeMinutes,null);assert.equal(partial.syncState,'partial');assert.ok(partial.timeline.segments.some(s=>s.stage==='gap'));
});
test('SL04/16: shuffled duplicate samples and overlapping iPhone source never double count',()=>{
 const input=sleepInput(),a=normalizeSleep(input)!;input.samples=[...input.samples.reverse(),...input.samples,...input.samples.map(s=>({...s,sourceKind:'appleHealth' as const,sourceId:'sample-phone'}))];assert.ok(measuredEqual(a,normalizeSleep(input)!));
});
test('SL18: unspecified is trimmed by detailed stages, residual only',()=>{
 const i=sleepInput();i.samples.push({...i.samples[1],stage:'asleepUnspecified',start:'2026-12-03T00:00:00+09:00',end:'2026-12-03T02:05:00+09:00'});const r=normalizeSleep(i)!;assert.equal(r.metrics.unspecifiedMinutes,5);assert.equal(r.metrics.asleepMinutes,295);assert.equal(r.syncState,'partial');
});
test('SL19: conflicting detailed stages and multiple Watch sources fail closed',()=>{
 const i=sleepInput();i.samples.push({...i.samples[1],stage:'deep'});assert.throws(()=>normalizeSleep(i),/확인/);
 const j=sleepInput();j.samples.push(...j.samples.map(s=>({...s,sourceId:'second-watch'})));assert.throws(()=>normalizeSleep(j),/확인/);
});
test('SL20: adjacent awake spans merge into one; true gap stays unknown',()=>{
 const i=sleepInput();i.samples=i.samples.filter(s=>s.stage!=='awake');i.samples.push({...i.samples[0],stage:'awake',start:'2026-12-03T03:05:00+09:00',end:'2026-12-03T03:10:00+09:00'},{...i.samples[0],stage:'awake',start:'2026-12-03T03:10:00+09:00',end:'2026-12-03T03:15:00+09:00'});assert.equal(normalizeSleep(i)!.metrics.awakeningCount,1);
});
test('SL22/34: Health total sleep remains partial; unknown provenance is not Watch',()=>{
 const i=sleepInput();i.samples=[{...i.samples[1],stage:'asleepUnspecified',sourceKind:'appleHealth',end:'2026-12-03T05:00:00+09:00'}];const r=normalizeSleep(i)!;assert.equal(r.source,'Apple 건강');assert.equal(r.metrics.coreMinutes,null);assert.equal(r.metrics.awakeningCount,null);assert.equal(r.syncState,'partial');i.samples[0].sourceKind='unknown';assert.equal(normalizeSleep(i)!.deviceVerification,'unverified');assert.equal(normalizeSleep(i)!.syncState,'partial');
});
test('SL23: daytime nap excluded; tied night sessions need confirmation',()=>{
 const i=sleepInput();i.samples.push({...i.samples[1],start:'2026-12-03T13:00:00+09:00',end:'2026-12-03T14:00:00+09:00'});assert.equal(normalizeSleep(i)!.metrics.asleepMinutes,290);
 const j=sleepInput();j.samples=[{...j.samples[1],start:'2026-12-02T21:00:00+09:00',end:'2026-12-03T01:00:00+09:00'},{...j.samples[1],start:'2026-12-03T03:00:00+09:00',end:'2026-12-03T07:00:00+09:00'}];assert.throws(()=>normalizeSleep(j));
});
test('SL14/15: local day +08, DST elapsed and unresolved offset changes',()=>{
 const i=sleepInput();i.timeZone='Asia/Macau';i.samples=i.samples.map(s=>({...s,start:s.start.replace('+09:00','+08:00'),end:s.end.replace('+09:00','+08:00')}));i.windowStart=i.windowStart.replace('+09:00','+08:00');i.windowEnd=i.windowEnd.replace('+09:00','+08:00');i.collectedAt=i.collectedAt.replace('+09:00','+08:00');const r=normalizeSleep(validateSleepSync(i,healthNow+3600000))!;assert.equal(r.sleepDate,'2026-12-03');assert.equal(r.metrics.asleepMinutes,290);assert.equal(sleepLocalDay(Date.parse('2026-12-02T16:30:00Z'),'Asia/Macau'),'2026-12-03');
 const j=sleepInput();j.timeZone='America/New_York';j.targetSleepDate='2026-11-01';j.samples=[{start:'2026-11-01T01:00:00-04:00',end:'2026-11-01T02:00:00-05:00',stage:'core',sourceKind:'appleWatch'}];j.windowStart='2026-10-31T07:00:00-04:00';j.windowEnd='2026-11-01T07:00:00-05:00';j.collectedAt=j.windowEnd;const dst=normalizeSleep(validateSleepSync(j,Date.parse(j.collectedAt)))!;assert.equal(dst.metrics.asleepMinutes,120);delete j.timeZone;assert.throws(()=>normalizeSleep(j));
 const spring={...j,timeZone:'America/New_York',targetSleepDate:'2026-03-08',samples:[{...j.samples[0],start:'2026-03-08T01:00:00-05:00',end:'2026-03-08T04:00:00-04:00'}]};assert.equal(normalizeSleep(spring)!.metrics.asleepMinutes,120);
});
test('SL24: strict JSON model/time/date/limits, 72h window, explicit historic permission',()=>{
 const i=sleepInput();for(const mutate of [(x:typeof i)=>x.samples[0].end=x.samples[0].start,(x:typeof i)=>x.samples[0].stage='bad' as never,(x:typeof i)=>x.targetSleepDate='2026-02-30',(x:typeof i)=>x.samples[0].start='2026-02-30T00:00:00+09:00']){const c=structuredClone(i);mutate(c);assert.throws(()=>validateSleepSync(c,healthNow));}
 assert.throws(()=>validateSleepSync({...i,samples:Array(2001).fill(i.samples[0])},healthNow));assert.throws(()=>validateSleepSync(i,healthNow+10*86400000));assert.ok(validateSleepSync(i,healthNow+10*86400000,true));
});
test('SL25: long timeline chunks preserve Unicode and parse exactly, invalid saved metrics rejected',()=>{
 const value='🛌한글'.repeat(4000),chunks=sleepRich(value);assert.ok(chunks.every(c=>c.text.content.length<=1800));assert.equal(chunks.map(c=>c.text.content).join(''),value);
 const row=normalizeSleep(sleepInput())!,p={id:'sample',properties:readProps(sleepAutomaticProperties(row,new Date(healthNow).toISOString()))};assert.ok(measuredEqual(row,measuredFromPage(p)!));p.properties['측정 실제 수면(분)'].number=400;assert.equal(measuredFromPage(p),null);
});
test('SL27: measured-first DTO preserves manual 303, satisfaction4, memo and key',()=>{
 const row=normalizeSleep(sleepInput())!,p=page('sample','2026-12-03',303);p.properties['메모']={rich_text:rich('샘플 수동 메모')};p.properties['원본 키']={rich_text:rich('sample-manual')};Object.assign(p.properties,readProps(sleepAutomaticProperties(row,new Date(healthNow).toISOString())));const out=projectSleep([p])[0];assert.equal(out.actual,303);assert.equal(out.satisfaction,4);assert.equal(out.memo,'샘플 수동 메모');assert.equal(out.effective?.actual,290);assert.equal(out.manual?.actual,303);assert.equal(out.key,'sample-manual');
});
test('SL28/29: 7 days, 3 valid/1 partial/3 missing; observed zeros and month bounds',()=>{
 const rows=projectSleep([page('a','2026-12-01',420),page('b','2026-12-02',300),page('c','2026-12-03',0)]);const partial=normalizeSleep({...sleepInput(),samples:sleepInput().samples.filter(s=>s.stage!=='awake')})!;partial.sleepDate='2026-12-04';rows.push({...rows[0],id:'d',day:'2026-12-04',actual:null,effective:{actual:null,source:'직접 입력'},measured:partial});const s=sleepHealthSummary(rows,'2026-12-01','2026-12-07',420);assert.equal(s.validDays,3);assert.equal(s.partialDays,1);assert.equal(s.missingDays,3);assert.equal(s.average,240);assert.equal(s.coverage,3/7*100);assert.equal(s.achievementRate,1/3*100);assert.equal(s.days[2].actual,0);
 assert.equal(sleepSummary(rows,'2026-11-30','2026-12-01').health.periodDays,2);const duplicate=sleepHealthSummary([...rows,rows[0]],'2026-12-01','2026-12-01');assert.equal(duplicate.validDays,0);
});

test('SL25 long normalized timeline survives multi-chunk Notion roundtrip',()=>{
 const input=sleepInput(),base=Date.parse('2026-12-03T00:05:00Z');
 input.samples=[input.samples[0],...Array.from({length:300},(_,i)=>({start:new Date(base+i*60000).toISOString(),end:new Date(base+(i+1)*60000).toISOString(),stage:(i%2?'deep':'core') as 'deep'|'core',sourceKind:'appleWatch' as const,sourceId:'sample-watch'}))];
 // The fixture declares UTC explicitly for each sample, as required by the API contract.
 input.timeZone='UTC';input.targetSleepDate='2026-12-03';input.windowStart='2026-12-01T07:00:00Z';input.windowEnd='2026-12-03T07:00:00Z';input.samples=input.samples.slice(1);
 const row=normalizeSleep(input)!;assert.ok(row);const props=sleepAutomaticProperties(row,new Date(healthNow).toISOString());
 assert.ok(props['수면 구간 JSON'].rich_text.length>1);assert.ok(measuredEqual(row,measuredFromPage({id:'sample-long',properties:readProps(props)})!));
});

test('SL16 target-day Watch priority: previous-night Watch does not suppress current Health fallback',()=>{
 const input=sleepInput();const phone=input.samples.map(s=>({...s,sourceKind:'appleHealth' as const,sourceId:'sample-phone'}));const previous=input.samples.map(s=>({...s,start:s.start.replace('2026-12-03','2026-12-02'),end:s.end.replace('2026-12-03','2026-12-02')}));input.samples=[...previous,...phone];const r=normalizeSleep(input)!;assert.equal(r.source,'Apple 건강');assert.equal(r.syncState,'partial');assert.equal(r.metrics.asleepMinutes,290);
});

test('SL API contract short core/deep sample is partial and does not invent observed-zero awakenings',()=>{
 const input=sleepInput();input.samples=[{...input.samples[1],start:'2026-12-03T00:10:00+09:00',end:'2026-12-03T00:40:00+09:00'},{...input.samples[2],start:'2026-12-03T00:40:00+09:00',end:'2026-12-03T01:10:00+09:00'}];const row=normalizeSleep(input)!;assert.equal(row.syncState,'partial');assert.equal(row.metrics.asleepMinutes,60);assert.equal(row.metrics.awakeMinutes,null);assert.equal(row.metrics.awakeningCount,null);assert.equal(row.metrics.efficiencyPercent,null);
});


test('V1.1 unknown device crosses midnight, deduplicates and excludes unverified period totals',()=>{
 const i=sleepInput();i.samples=[{...i.samples[1],sourceKind:'unknown',start:'2026-12-02T23:00:00+09:00',end:'2026-12-03T05:00:00+09:00'}];i.samples.push({...i.samples[0]});
 const m=normalizeSleep(validateSleepSync(i,healthNow))!;assert.equal(m.metrics.asleepMinutes,360);assert.equal(m.collectionPath,'appleHealth');assert.equal(m.deviceVerification,'unverified');assert.equal(m.syncState,'partial');assert.ok(m.warnings.includes('VALIDATION_PENDING'));
 const rows=projectSleep([{id:'synthetic',properties:readProps(sleepAutomaticProperties(m,new Date(healthNow).toISOString()))}]);const summary=sleepHealthSummary(rows,'2026-12-03','2026-12-03');assert.equal(summary.unverifiedDays,1);assert.equal(summary.validDays,0);assert.equal(summary.average,null);assert.equal(summary.stageDays,0);
});
test('V1.1 localized stages produce actionable 422 without reflecting health values',()=>{
 const i=sleepInput();const raw=JSON.parse(JSON.stringify(i));raw.samples[0].stage='코어 수면';assert.throws(()=>validateSleepSync(raw,healthNow),/samples\[0\].stage/);
});


test('pending persistence round-trip retains provenance and excludes observed totals without discarding manual values',()=>{
 const input=sleepInput();input.samples=input.samples.map(s=>({...s,sourceKind:'unknown'}));const m=normalizeSleep(input)!;
 const props=readProps(sleepAutomaticProperties(m,new Date(healthNow).toISOString()));const saved=measuredFromPage({id:'sample-pending',properties:props})!;
 assert.equal(saved.deviceVerification,'unverified');assert.equal(saved.syncState,'partial');assert.ok(saved.warnings.includes('VALIDATION_PENDING'));assert.ok(saved.warnings.includes('DEVICE_UNVERIFIED'));assert.ok(measuredEqual(m,saved));
 const rows=projectSleep([{id:'sample-pending',properties:props}]);const summary=sleepHealthSummary(rows,'2026-12-03','2026-12-03');assert.equal(summary.average,null);assert.equal(summary.validDays,0);assert.equal(summary.stageDays,0);assert.equal(summary.stageRatios,null);assert.equal(summary.unverifiedDays,1);
 const manualRows=projectSleep([{id:'sample-pending',properties:{...props,'실제 수면(분)':{number:303}}}]);assert.equal(manualRows[0].effective?.actual,303);assert.equal(sleepHealthSummary(manualRows,'2026-12-03','2026-12-03').average,303);
});


test('minute-indexed date roundtrip preserves exact timeline instants and rejects other discrepancies',()=>{
 const input=sleepInput();input.samples=input.samples.map(s=>({...s,start:s.start.replace(':00+09',':16+09'),end:s.end.replace(':00+09',':16+09')}));
 const m=normalizeSleep(input)!,stamp='2026-12-03T07:00:12.345+09:00';const props=readProps(sleepAutomaticProperties(m,stamp));const p={id:'sample-minute-dates',properties:props};
 const decoded=measuredFromPage(p)!;assert.ok(decoded);assert.equal(decoded.measuredStart,m.measuredStart);assert.equal(decoded.measuredEnd,m.measuredEnd);assert.ok(measuredEqual(decoded,m));assert.ok(sleepSyncStampMatches(p,stamp));assert.equal(sleepSyncStampMatches(p,'2026-12-03T07:00:13.345+09:00'),false);
 assert.equal(sleepNotionDateMatches('2026-12-02T15:05:00Z','2026-12-03T00:05:16+09:00'),true);assert.equal(sleepNotionDateMatches('2026-12-02T15:05:10Z','2026-12-03T00:05:16+09:00'),false);
 for(const change of [(p:Page)=>{p.properties['측정 수면 시작']={date:{start:'2026-12-03T00:04:00+09:00'}};},(p:Page)=>{p.properties['측정 실제 수면(분)']={number:999};},(p:Page)=>{p.properties['최종 동기화 일시']={date:{start:'2026-12-03T07:01:00+09:00'}};}]){const bad=structuredClone(p);change(bad);assert.equal(measuredFromPage(bad),null);}
 const legacy=structuredClone(p),timeline=JSON.parse(legacy.properties['수면 구간 JSON'].rich_text!.map(t=>t.plain_text).join(''));delete timeline.syncedAt;legacy.properties['수면 구간 JSON']={rich_text:rich(JSON.stringify(timeline))};assert.ok(measuredEqual(measuredFromPage(legacy)!,m));assert.ok(sleepSyncStampMatches(legacy,stamp));
});


test('Health observations use recorded local days without promoting pending or changing manual values',()=>{
 const i=sleepInput();i.samples=i.samples.filter(s=>s.stage!=='inBed').map(s=>({...s,sourceKind:'unknown'}));const m=normalizeSleep(i)!;
 const rows=projectSleep([{id:'synthetic-observed',properties:readProps(sleepAutomaticProperties(m,new Date(healthNow).toISOString()))}]);
 const h=sleepHealthSummary(rows,'2026-12-01','2026-12-07');
 assert.equal(h.observed.average,290);assert.equal(h.observed.recordedDays,1);assert.equal(h.observed.missingDays,6);assert.equal(h.observed.partialDays,1);assert.equal(h.observed.unverifiedDays,1);
 assert.deepEqual(h.observed.core,{average:170,days:1});assert.deepEqual(h.observed.efficiency,{average:null,days:0});
 assert.equal(h.observed.days[0].actual,null);assert.equal(h.observed.days[2].actual,290);assert.equal(h.average,null);assert.equal(h.achievementRate,null);assert.equal(h.stageRatios,null);
 rows[0].actual=303;assert.equal(sleepHealthSummary(rows,'2026-12-03','2026-12-03').average,303);assert.equal(sleepHealthSummary(rows,'2026-12-03','2026-12-03').observed.average,290);assert.equal(rows[0].actual,303);
});

test('Health observations exclude ambiguous dates, naps, overlaps and absent measurements; zero is observed',()=>{
 const m=normalizeSleep(sleepInput())!;const rows=projectSleep([{id:'synthetic-observed',properties:readProps(sleepAutomaticProperties(m,new Date(healthNow).toISOString()))}]);
 const summary=(rs:typeof rows)=>sleepHealthSummary(rs,'2026-12-03','2026-12-03').observed;
 for(const rs of [[...rows,{...rows[0],id:'second'}],[{...rows[0],nap:true}],[{...rows[0],overlap:true}],[{...rows[0],measured:null}]]){assert.equal(summary(rs).average,null);assert.equal(summary(rs).recordedDays,0);}
 const zero=structuredClone(rows);zero[0].measured!.metrics.deepMinutes=0;zero[0].measured!.metrics.coreMinutes=null;
 assert.deepEqual(summary(zero).deep,{average:0,days:1});assert.deepEqual(summary(zero).core,{average:null,days:0});
 assert.equal(summary(rows).recordedDays,1);assert.equal(sleepHealthSummary(rows,'2026-12-04','2026-12-05').observed.recordedDays,0);
});
