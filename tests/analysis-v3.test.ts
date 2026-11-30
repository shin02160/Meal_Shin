import assert from 'node:assert/strict';
import { test } from 'node:test';
import { collectPeriod } from '../lib/analysis-input';
import { sugarComparison,storedMetric } from '../lib/analysis-consistency';
import { mealIndicators,sugarEvidence } from '../lib/meal-indicators';
import { periodFor } from '../lib/period';
import type { ReportVersion,ReportView } from '../lib/report-contracts';

const period=periodFor('weekly','2026-W48');
const meal=(id:string,day='2026-11-23',foods='샐러드, 롤케이크')=>({id,date:day,category:'아침',title:'샘플 식사',foods,start:day+'T08:00:00+09:00',end:day+'T08:14:00+09:00'});
test('TC-42/44: explicit skipped, missing registration and duplicate page IDs stay separate',()=>{
 const m=meal('one');const rows=[m,{...m}, {...meal('skipped','2026-11-28',''),'title':'저녁 미섭취',category:'저녁',start:'2026-11-28',end:null}];
 const result=mealIndicators(rows,period);assert.deepEqual(result.counts,{main:1,other:0,skipped:1});assert.equal(result.speed.valid,1);assert.equal(result.days[0].sugar,1);assert.equal(result.days[1].status,'미등록');
});
test('TC-43/44: negative syrup wording is not counted as added syrup; unsupported items are not silently confirmed',()=>{
 assert.equal(sugarEvidence('카페라떼(저지방 우유, 시럽 추가 없음), 1잔(용량 미확인)').confirmed,0);
 assert.equal(sugarEvidence('카페라떼, 시럽 추가').confirmed,1);assert.equal(sugarEvidence('사과, 무가당 두유, 아메리카노').confirmed,0);
 assert.equal(sugarEvidence('저당두유').uncertain,1);
 // No new classification of juice or Baumkuchen without the requested criterion decision.
 assert.deepEqual(sugarEvidence('딸기주스, 바움쿠헨'),{confirmed:0,uncertain:0});
 const result=mealIndicators([meal('dessert'),meal('drink','2026-11-23','시럽 추가 없음')],period);
 assert.equal(result.days[0].sugar,1);assert.equal(result.days[0].trace.length,2);assert.equal(result.days[0].status,'후보');assert.equal(result.sugar.unverifiedDays,7);
});
test('TC-43/47: every date exposes matched records, uncertain evidence and missing coverage',()=>{
 const result=mealIndicators([meal('a'),meal('b','2026-11-24','에그타르트, 저당두유')],period);
 assert.deepEqual(result.days.slice(0,3).map(d=>d.status),['후보','불명확','미등록']);assert.equal(result.days[0].trace[0].id,'a');assert.equal(result.days[0].trace[0].category,'아침');assert.equal(result.sugar.provisional,true);
});
test('TC-45/46: timestamp/date-only KST scope, duplicate pagination and conflicts never become false zero',async t=>{
 const env={...process.env},fetch=global.fetch;t.after(()=>{process.env=env;global.fetch=fetch;});Object.assign(process.env,{NOTION_TOKEN:'fixture',NOTION_MEAL_LOG_DATA_SOURCE_ID:'meals',NOTION_DAILY_REVIEW_DATA_SOURCE_ID:'daily'});
 const row={id:'skip',properties:{'공유 여부':{checkbox:true},'식사 시작':{date:{start:'2026-11-28'}},'기록명':{title:[{plain_text:'저녁 미섭취'}]},'식사 구분':{select:{name:'저녁'}}}};
 let conflict=false;
 global.fetch=async input=>Response.json({results:String(input).includes('/meals/')?[row,conflict?{...row,properties:{...row.properties,'식사 시작':{date:{start:'2026-11-29'}}}}:row]:[],next_cursor:null});
 const before=JSON.stringify(row);const input=await collectPeriod(period);assert.equal(input.stats.mealCount,1);assert.equal(input.stats.indicators.counts.skipped,1);assert.equal(input.stats.indicators.speed.valid,0);assert.equal(JSON.stringify(row),before);
 conflict=true;await assert.rejects(collectPeriod(period),/서로 다른 응답/);
 global.fetch=async()=>Response.json({}, {status:403});await assert.rejects(collectPeriod(period));
});
test('TC-47: legacy stored table and current aggregation remain separate without interpreting prose as verified values',()=>{
 const block={id:'t',type:'table',text:'',children:[{id:'r',type:'table_row',text:'',cells:['단맛 간식·음료','기록상 7/7일, 잠정'],children:[]}]};
 const indicators=mealIndicators([meal('a')],period);
 const stats={indicators,recordedDays:1,mealCount:1,reviewCount:0,starts:{},durations:{count:1,min:14,max:14,average:14},weeks:[],limitations:[],quality:{duplicateReviewDays:[],missingReviewDays:[],photos:{withProperty:0,withValidFile:0},timeConflicts:[]}};
 const row:ReportVersion={id:'sample',version:1,revision:'r',state:'AI 초안',createdAt:'',draft:null,feedback:'',sources:[],fingerprint:'',model:'',actor:'anonymous',stats,weeklyRefs:[],imported:{evidence:'',body:[block]},storedCounts:{mealCount:27}};
 const view:ReportView={analysis:row,current:row,final:null,period,stats,daily:[],reportExists:true,savedAnalysis:null,validation:null,needsReview:false,currentStale:false};
 assert.equal(storedMetric(row,'단맛 간식·음료'),'기록상 7/7일, 잠정');assert.equal(sugarComparison(view).checking,true);assert.match(sugarComparison(view).current!,/후보 1일/);assert.equal(row.storedCounts?.mealCount,27);
 assert.equal(storedMetric({...row,imported:{evidence:'',body:[{id:'prose',type:'paragraph',text:'단맛 7/7일 확정',children:[]}]}},'단맛 간식·음료'),null);
});
