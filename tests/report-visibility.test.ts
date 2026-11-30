import assert from 'node:assert/strict';
import { test,type TestContext } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { GET } from '../app/api/[...path]/route';
import { digest } from '../lib/auth';
import { periodFor } from '../lib/period';
import { collectPeriod } from '../lib/analysis-input';
import { isReportPublished } from '../lib/report-publication';
import { readPeriod,reportHistory } from '../lib/period-reviews';
import { ReportAvailability,ReportValidationNotice } from '../app/review/[view]/analysis-status';
import type { Page } from '../lib/notion';
import type { ReportView } from '../lib/report-contracts';

const rich=(plain_text:string)=>({rich_text:[{plain_text}]});
const rid='11111111-1111-1111-1111-000000000001';
const mid='11111111-1111-1111-1111-000000000002';
const period=periodFor('weekly','2026-W48');
function fixture(t:TestContext) {
 const env={...process.env},originalFetch=global.fetch;
 const verifier='00'.repeat(16)+':'+ '11'.repeat(32);
 Object.assign(process.env,{NOTION_TOKEN:'test-only',NOTION_MEAL_LOG_DATA_SOURCE_ID:'meals',NOTION_DAILY_REVIEW_DATA_SOURCE_ID:'daily',NOTION_PERIOD_REVIEW_DATA_SOURCE_ID:'reports',AUTH_STORE_URL:'https://auth.test',AUTH_STORE_TOKEN:'test-only',OWNER_PASSWORD_HASH:verifier});
 t.after(()=>{process.env=env;global.fetch=originalFetch;});
 const report:Page={id:rid,properties:{'기간 키':rich(period.key),'분석 단위':{select:{name:'주간'}},'분석 상태':{select:{name:'AI 초안'}},'분석 버전':{number:1},'AI 분석 초안':rich('샘플 AI 초안'),'최종 종합 총평':rich(''),'분석 근거':rich('공유 식단 기준 샘플 분석'),'데이터 지문':rich('')}};
 const meal:Page={id:mid,properties:{'공유 여부':{checkbox:true},'식사 시작':{date:{start:'2026-11-23T12:00:00+09:00'}},'식사 종료':{date:{start:'2026-11-23T12:20:00+09:00'}},'식사 구분':{select:{name:'점심'}},'음식 내용':rich('샘플 두부')}};
 const state={present:true,privateSource:false,failSource:false,failBody:false,writes:0,bodyReads:0};
 global.fetch=async (input,options)=>{
  const url=new URL(String(input));const body=options?.body?JSON.parse(String(options.body)):{};
  if(url.hostname==='auth.test')return Response.json({result:'site:'+digest(verifier)});
  if(url.pathname.includes('/query')) {
   if(url.pathname.includes('/meals/')){
    if(state.failSource)return Response.json({}, {status:503});
    const conditions=body.filter?.and??[];
    const wantsPrivate=conditions.some((x:{checkbox?:{equals:boolean}})=>x.checkbox?.equals===false);
    return Response.json({results:wantsPrivate?(state.privateSource?[{id:'private',properties:{'공유 여부':{checkbox:false}}}]:[]):[meal],next_cursor:null,has_more:false});
   }
   if(url.pathname.includes('/reports/'))return Response.json({results:state.present?[report]:[],next_cursor:null,has_more:false});
   return Response.json({results:[],next_cursor:null,has_more:false});
  }
  if((options?.method??'GET')!=='GET'){state.writes++;throw new Error('Notion writes forbidden');}
  if(url.pathname.includes('/blocks/')){
   state.bodyReads++;if(state.failBody)return Response.json({}, {status:503});
   return Response.json({results:[{id:'sample-body',type:'paragraph',paragraph:rich('샘플 페이지 상세 본문')}],next_cursor:null});
  }
  if(url.pathname==='/v1/pages/'+rid)return Response.json({...report,parent:{data_source_id:'reports'}});
  if(url.pathname==='/v1/pages/33333333-3333-3333-3333-333333333333')return Response.json({id:'33333333-3333-3333-3333-333333333333',parent:{data_source_id:'meals'},properties:{'공유 여부':{checkbox:false},'식사 시작':{date:{start:'2026-11-23T12:00:00+09:00'}},'식사 메모':rich('PRIVATE-NOTE'),'식단 사진':{files:[{type:'file',file:{url:'https://file.notion.so/private-photo'}}]}}});
  throw new Error('Unexpected upstream');
 };
 const api=(authenticated=true)=>GET(new Request('https://mealshin-nine.vercel.app/api/reports?type=weekly&key=2026-W48',{headers:authenticated?{cookie:'meal_note_session='+'s'.repeat(43)}:{}}),{params:Promise.resolve({path:['reports']})});
 return {report,meal,state,api};
}
function notices(view:ReportView){return renderToStaticMarkup(createElement('div',null,createElement(ReportAvailability,{view}),createElement(ReportValidationNotice,{validation:view.validation,needsReview:view.needsReview,details:true})));}

test('TC-23: W48 record existence survives a source-sharing restriction',async t=>{
 const {state,api}=fixture(t);state.privateSource=true;
 const response=await api();assert.equal(response.status,200);const view=await response.json();
 assert.equal(view.reportExists,true);assert.deepEqual(view.savedAnalysis,{version:1,state:'AI 초안',access:'protected',validation:'unverified'});
 assert.equal(view.analysis,null);assert.equal(state.bodyReads,0);assert.equal(state.writes,0);
 assert.match(notices(view),/본문을 보호/);assert.doesNotMatch(notices(view),/저장된 AI 분석이 없습니다|재검토가 필요/);
});
test('TC-24: authenticated user with verified shared sources receives both draft and page body',async t=>{
 const {state,api}=fixture(t);const response=await api();assert.equal(response.status,200);const view=await response.json();
 assert.equal(view.savedAnalysis.access,'visible');assert.equal(view.analysis.draft.summary.text,'샘플 AI 초안');
 assert.equal(view.analysis.imported.body[0].text,'샘플 페이지 상세 본문');assert.equal(state.bodyReads,1);assert.equal(state.writes,0);
});
test('TC-25: blank final feedback permits legacy draft and body-only records',async t=>{
 const {report,state}=fixture(t);let view=await readPeriod(period);assert.equal(view.analysis?.feedback,'');assert.ok(view.analysis?.draft);
 report.properties['AI 분석 초안']=rich('');view=await readPeriod(period);
 assert.equal(view.reportExists,true);assert.equal(view.analysis?.draft,null);assert.equal(view.analysis?.imported?.body?.[0].text,'샘플 페이지 상세 본문');
 assert.doesNotMatch(notices(view),/없습니다|비어 있습니다/);assert.equal(state.writes,0);
});
test('TC-26: empty/whitespace legacy fingerprint is unverified, never a change warning',async t=>{
 const {report,state}=fixture(t);
 for(const fingerprint of ['', '   ','unknown-v9:123','unsupported-hash']){report.properties['데이터 지문']=rich(fingerprint);for(const privateSource of [false,true]){
  state.privateSource=privateSource;const view=await readPeriod(period);
  assert.equal(view.validation,'unverified');assert.equal(view.needsReview,false);assert.equal(view.currentStale,false);
  assert.match(notices(view),/데이터 검증 미수행/);assert.doesNotMatch(notices(view),/재검토가 필요/);
 }}
});
test('TC-27: legacy fingerprint is retained; only a verified mismatch requests review',async t=>{
 const {report,meal,state}=fixture(t);report.properties['데이터 지문']=rich((await collectPeriod(period)).fingerprint);
 let view=await readPeriod(period);assert.equal(view.validation,'matched');assert.equal(view.needsReview,false);
 report.properties['데이터 지문']=rich((await collectPeriod(period)).fingerprint.toUpperCase());view=await readPeriod(period);assert.equal(view.validation,'matched');
 meal.properties['음식 내용']=rich('실제 변경된 샘플 음식');view=await readPeriod(period);
 assert.equal(view.validation,'changed');assert.equal(view.needsReview,true);assert.equal(view.currentStale,true);assert.match(notices(view),/재검토가 필요/);
 state.privateSource=true;view=await readPeriod(period);assert.equal(view.validation,'unavailable');assert.equal(view.needsReview,false);assert.equal(view.currentStale,false);
});
test('TC-28: unauthenticated and source-restricted callers never receive protected body',async t=>{
 const {state,api}=fixture(t);let response=await api(false);assert.equal(response.status,401);assert.equal(state.bodyReads,0);
 state.privateSource=true;response=await api();const json=await response.json();assert.equal(json.analysis,null);assert.equal(json.current,null);
 assert.ok(!JSON.stringify(json).includes('샘플 AI 초안'));assert.ok(!JSON.stringify(json).includes('샘플 페이지 상세 본문'));assert.equal(state.bodyReads,0);
});
test('TC-29: only a period with no report displays the missing-analysis message',async t=>{
 const {state}=fixture(t);state.present=false;const view=await readPeriod(period);
 assert.equal(view.reportExists,false);assert.equal(view.savedAnalysis,null);assert.match(notices(view),/저장된 AI 분석이 없습니다/);assert.equal(state.bodyReads,0);
});
test('TC-30: W47 and monthly legacy analysis preserve state/version/body without writes',async t=>{
 const {report,meal,state}=fixture(t);
 for(const [type,key,version] of [['weekly','2026-W47',3],['monthly','2026-11',1]] as const){
  report.properties['기간 키']=rich(key);report.properties['분석 단위']={select:{name:type==='weekly'?'주간':'월간'}};report.properties['분석 버전']={number:version};
  meal.properties['식사 시작']={date:{start:periodFor(type,key).start+'T12:00:00+09:00'}};
  const view=await readPeriod(periodFor(type,key));assert.equal(view.savedAnalysis?.version,version);assert.equal(view.analysis?.state,'AI 초안');assert.equal(view.analysis?.imported?.body?.[0].text,'샘플 페이지 상세 본문');
  assert.equal(view.validation,'unverified');assert.equal(view.needsReview,false);
 }
 assert.equal(state.writes,0);
});
test('B-09: upstream failures remain explicit failures instead of missing reports',async t=>{
 const {state,api}=fixture(t);state.failSource=true;assert.equal((await api()).status,502);
 state.failSource=false;state.failBody=true;assert.equal((await api()).status,502);
});


test('publication requires both confirmed state and a valid confirmation date',()=>{
 for(const state of ['AI 초안','검토중','확정'] as const) for(const confirmedAt of [undefined,'','invalid','2026-02-30','2026-02-30T00:00:00Z','2026-11-30','2026-11-30T09:00:00+09:00']) {
  assert.equal(isReportPublished({state,confirmedAt}),state==='확정' && (confirmedAt==='2026-11-30'||confirmedAt==='2026-11-30T09:00:00+09:00'));
 }
});
test('confirmed and dated legacy report publishes its body without changing source sharing or Notion data',async t=>{
 const {report,state,api}=fixture(t);state.privateSource=true;
 report.properties['분석 상태']={select:{name:'확정'}};report.properties['확정 일시']={date:{start:'2026-11-30'}};
 const before=JSON.stringify(report);const response=await api();assert.equal(response.status,200);const view=await response.json();
 assert.equal(view.savedAnalysis.publicationApproved,true);assert.equal(view.savedAnalysis.access,'visible');
 assert.equal(view.analysis.draft.summary.text,'샘플 AI 초안');assert.equal(view.analysis.imported.body[0].text,'샘플 페이지 상세 본문');
 assert.equal(view.needsReview,false);assert.equal(view.validation,'unverified');assert.doesNotMatch(notices(view),/확정 승인된 보고서/);
 assert.equal(JSON.stringify(report),before);assert.equal(state.privateSource,true);assert.equal(state.writes,0);
 const reads=state.bodyReads;assert.equal((await api(false)).status,401);assert.equal(state.bodyReads,reads);
 const media=await GET(new Request('https://mealshin-nine.vercel.app/api/media/2026-11-23/33333333-3333-3333-3333-333333333333/0',{headers:{cookie:'meal_note_session='+'s'.repeat(43)}}),{params:Promise.resolve({path:['media','2026-11-23','33333333-3333-3333-3333-333333333333','0']})});
 assert.equal(media.status,404);assert.ok(!(await media.text()).includes('private-photo'));
});
test('one missing publication condition retains protection; removing a condition revokes report access',async t=>{
 const {report,state}=fixture(t);state.privateSource=true;
 for(const [status,date] of [['AI 초안','2026-11-30'],['검토중','2026-11-30'],['확정',''],['확정','invalid']]) {
  report.properties['분석 상태']={select:{name:status}};report.properties['확정 일시']={date:{start:date}};
  const view=await readPeriod(period);assert.equal(view.analysis,null);assert.equal(view.savedAnalysis?.access,'protected');
 }
 assert.equal(state.bodyReads,0);
 report.properties['분석 상태']={select:{name:'확정'}};report.properties['확정 일시']={date:{start:'2026-11-30'}};
 assert.ok((await readPeriod(period)).analysis);report.properties['확정 일시']={date:null};
 assert.equal((await readPeriod(period)).analysis,null);assert.equal(state.writes,0);
});
test('publication of a native report and history exposes approved text but strips private source links',async t=>{
 const {report,state}=fixture(t);const {stats}=await collectPeriod(period);state.privateSource=true;
 const privateId='33333333-3333-3333-3333-333333333333';
 const claim={text:'공개 승인된 샘플 내용',evidence:[privateId]};
 const draft={summary:claim,observations:[claim],strengths:[claim],interpretations:[claim],improvements:[claim],goalAssessments:[{...claim,goalId:'sample-goal'}],proposedGoals:[{...claim,title:'sample',kind:'기타'}],limitations:[]};
 report.properties['AI 분석 초안']=rich(JSON.stringify(draft));
 report.properties['분석 근거']=rich(JSON.stringify({sources:[{id:privateId,date:period.start,kind:'meal',updatedAt:''}],stats,weeklyRefs:['PRIVATE-REPORT-ID'],actor:'anonymous'}));
 report.properties['분석 상태']={select:{name:'확정'}};report.properties['확정 일시']={date:{start:'2026-11-30T00:00:00+09:00'}};report.properties['데이터 지문']=rich('a'.repeat(64));
 const before=JSON.stringify(report);const view=await readPeriod(period);
 assert.equal(view.analysis?.draft?.summary.text,claim.text);assert.deepEqual(view.analysis?.draft?.summary.evidence,[]);
 assert.deepEqual(view.analysis?.sources,[]);assert.deepEqual(view.analysis?.weeklyRefs,[]);
 assert.equal(view.validation,'unavailable');assert.equal(view.needsReview,false);assert.ok(!JSON.stringify(view).includes(privateId));
 const history=await reportHistory(rid);assert.ok(!JSON.stringify(history).includes(privateId));assert.ok(!JSON.stringify(history).includes('PRIVATE-REPORT-ID'));
 assert.equal(JSON.stringify(report),before);assert.equal(state.writes,0);
});
