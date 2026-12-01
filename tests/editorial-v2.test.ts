import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { ReportMarkdown } from '../app/review/[view]/report-markdown';
import { ReviewClaims } from '../app/review/[view]/review-content';
import { ReviewMetrics,GoalReading,MonthlyReading } from '../app/review/[view]/review-metrics';
import { ReportAvailability,ReportValidationNotice } from '../app/review/[view]/analysis-status';
import { editorialSections } from '../lib/report-editorial';
import { comparableReportFingerprint } from '../lib/report-fingerprint';
import { validateDraft } from '../lib/report-ai';
import { mealIndicators } from '../lib/meal-indicators';
import { collectPeriod } from '../lib/analysis-input';
import { reviewContext } from '../lib/review-context';
import { periodFor } from '../lib/period';
import type { ReportVersion,ReportView,Claim } from '../lib/report-contracts';
const period=periodFor('weekly','2026-W48');
const meals=Array.from({length:20},(_,i)=>({id:'sample-'+i,date:'2026-11-23',title:'샘플',category:'점심',start:'2026-11-23T12:00:00+09:00',end:new Date(Date.parse('2026-11-23T12:00:00+09:00')+(i<6?14:20)*60000).toISOString(),foods:'두부'}));
const indicators=mealIndicators(meals,period);
const stats={recordedDays:7,mealCount:27,reviewCount:6,starts:{},durations:{count:20,min:14,max:20,average:18},weeks:[],limitations:[],indicators,quality:{duplicateReviewDays:[],missingReviewDays:[],photos:{withProperty:0,withValidFile:0},timeConflicts:[]}};
const claim:Claim={text:'관찰된 샘플',evidence:['sample-1'],detail:{title:'기록 사례',basis:'샘플 식사 1의 기록',pattern:'해당 기록만 확인됨',action:'다음 식사 중 수저를 한 번 내려놓기',check:'다음 식사 시작·종료 시간 기록'}};
const draft={summary:{text:'요약',evidence:['sample-1']},observations:[],strengths:[claim],interpretations:[],improvements:[claim],goalAssessments:[],proposedGoals:[],limitations:[]};
const row:ReportVersion={id:'sample',version:1,revision:'r',state:'확정',confirmedAt:'2026-11-30',createdAt:'',feedback:'',draft,sources:[],fingerprint:'',model:'sample',actor:'anonymous',stats,weeklyRefs:[],imported:{evidence:'샘플',body:[{id:'h',type:'heading_2',text:'주간 결론',children:[]},{id:'p',type:'paragraph',text:'자연스러운 결론입니다. 다음 실천을 살펴봅니다.',children:[]},{id:'h2',type:'heading_2',text:'긍정적 변화',children:[]},{id:'p2',type:'paragraph',text:'기존 긍정 원문',children:[]}]}};
const view:ReportView={period,stats,reportExists:true,savedAnalysis:{version:1,state:'확정',access:'visible',validation:'unverified',publicationApproved:true},validation:'unverified',analysis:row,current:row,final:row,needsReview:false,currentStale:false,daily:[]};
test('QA-31: separate metric cards use validated main-meal denominator and provisional sugar',()=>{
 const html=renderToStaticMarkup(createElement(ReviewMetrics,{view}));assert.match(html,/주요 식사/);assert.match(html,/20/);assert.match(html,/6\/20회/);assert.match(html,/30/);assert.match(html,/단맛 간식·음료/);assert.match(html,/검증 중/);assert.match(html,/수분 기록/);
 assert.match(renderToStaticMarkup(createElement(GoalReading,{view})),/미달/);
});
test('QA-32/33: detailed claims render titles, source, pattern, action and check without adding new claims',()=>{
 const before=JSON.stringify(claim);const html=renderToStaticMarkup(createElement(ReviewClaims,{label:'개선',claims:[claim],row}));
 for(const text of ['기록 사례','근거','발생 패턴','실천 방법','다음 확인 기준',claim.detail!.action])assert.ok(html.includes(text));assert.equal(JSON.stringify(claim),before);
});
test('QA-34/36: routine approval/legacy messages disappear from the main view, necessary warnings remain',()=>{
 assert.equal(renderToStaticMarkup(createElement(ReportAvailability,{view})),'');
 assert.equal(renderToStaticMarkup(createElement(ReportValidationNotice,{validation:'unverified',needsReview:false})),'');
 assert.match(renderToStaticMarkup(createElement(ReportValidationNotice,{validation:'unverified',needsReview:false,details:true})),/데이터 검증 미수행/);
 assert.match(renderToStaticMarkup(createElement(ReportValidationNotice,{validation:'changed',needsReview:true})),/재검토/);
 assert.match(renderToStaticMarkup(createElement(ReportAvailability,{view:{...view,analysis:null,savedAnalysis:{...view.savedAnalysis!,access:'protected'}}})),/본문을 보호/);
});
test('QA-37: Markdown headings, paragraphs, lists and tables escape HTML, reject active URLs and preserve text',()=>{
 const text='# 제목\n\n**강조** 와 <b>기존 강조</b>\n\n1. 첫째\n2. 둘째\n\n| 항목 | 설명 |\n| --- | --- |\n| 식사 | 원문 |\n\n<script>alert(1)</script> <img src=x onerror=alert(2)>\n[jump](javascript:alert) [file](data:text/html)';
 const html=renderToStaticMarkup(createElement(ReportMarkdown,{text}));
 for(const tag of ['<h3>','<strong>','<ol>','<table>'])assert.ok(html.includes(tag));assert.match(html,/&lt;script&gt;/);assert.doesNotMatch(html,/<script|<img|href="(?:javascript|data):/);assert.match(html,/원문/);
});
test('QA-32/37/40: body sections reuse original text once and never mutate legacy records',()=>{
 const before=JSON.stringify(row),result=editorialSections(row);assert.equal(result.summary,'자연스러운 결론입니다. 다음 실천을 살펴봅니다.');assert.equal(result.sections.strengths[0].text,'기존 긍정 원문');assert.equal(result.sections.other.length,0);assert.equal(JSON.stringify(row),before);
});
test('QA-39: monthly week trends are dated and distinguish partial periods and meal patterns',()=>{
 const monthly={...view,period:periodFor('monthly','2026-11'),context:{comparison:{status:'error' as const,message:'미확인'},trends:[{key:'2026-W48',start:'2026-11-23',end:'2026-11-29',main:20,fast:6,valid:20,rate:30}]}};
 const html=renderToStaticMarkup(createElement(MonthlyReading,{view:monthly}));assert.match(html,/2026-W48/);assert.match(html,/6\/20/);assert.match(html,/일부 주차/);assert.match(html,/점심/);
});
test('QA-26: unsupported fingerprints are unverified rather than changed',()=>{
 assert.equal(comparableReportFingerprint('a'.repeat(64)),true);for(const value of ['','legacy-v9:abc','unsupported'])assert.equal(comparableReportFingerprint(value),false);
});
test('QA-32/33: future detailed analysis accepts legacy fields and validates grounded details',()=>{
 const valid=validateDraft(draft,new Set(['sample-1']),new Set());assert.deepEqual(valid.improvements[0].detail,claim.detail);
 assert.throws(()=>validateDraft({...draft,improvements:[{...claim,detail:{title:'incomplete'}}]},new Set(['sample-1']),new Set()));
 assert.throws(()=>validateDraft({...draft,improvements:[{...claim,evidence:['invented-id']}]},new Set(['sample-1']),new Set()));
});
test('QA-20/39: a previous-period API failure remains an explicit comparison failure',async t=>{
 const env={...process.env},fetch=global.fetch;process.env.NOTION_TOKEN='sample';Object.assign(process.env,{NOTION_MEAL_LOG_DATA_SOURCE_ID:'meals',NOTION_DAILY_REVIEW_DATA_SOURCE_ID:'daily'});t.after(()=>{global.fetch=fetch;process.env=env;});
 global.fetch=async()=>Response.json({results:[],next_cursor:null});const current=await collectPeriod(period);
 global.fetch=async()=>Response.json({}, {status:503});const context=await reviewContext(period,current);assert.equal(context.comparison.status,'error');
});


test('QA-37: numbered third-level headings preserve current legacy report sections and nested topics',()=>{
 const blocks=[{id:'s',type:'heading_3',text:'01. 종합 총평',children:[]},{id:'p',type:'paragraph',text:'새 저장 결론',children:[]},{id:'m',type:'heading_3',text:'02. 핵심 지표',children:[]},{id:'mp',type:'paragraph',text:'저장 지표',children:[]},{id:'g',type:'heading_3',text:'03. 목표 달성 현황',children:[]},{id:'gp',type:'paragraph',text:'저장 평가',children:[]},{id:'i',type:'heading_3',text:'05. 개선 필요사항',children:[]},{id:'ii',type:'heading_3',text:'저녁 속도',children:[]},{id:'ip',type:'paragraph',text:'기록된 실천',children:[]}];
 const result=editorialSections({...row,imported:{evidence:'sample',body:blocks}});
 assert.equal(result.summary,'새 저장 결론');assert.equal(result.sections.goals[0].text,'저장 평가');assert.equal(result.sections.other[0].text,'02. 핵심 지표');assert.equal(result.sections.improvements[0].text,'저녁 속도');assert.equal(result.sections.improvements[1].text,'기록된 실천');
});


test('QA-37: native Notion bold text survives projection and remains escaped',async t=>{
 const {readReportBody}=await import('../lib/report-body');const fetch=global.fetch,env={...process.env};process.env.NOTION_TOKEN='sample';t.after(()=>{global.fetch=fetch;process.env=env;});
 global.fetch=async()=>Response.json({results:[{id:'p',type:'paragraph',paragraph:{rich_text:[{plain_text:'유지할 행동',annotations:{bold:true}},{plain_text:' <script>unsafe</script>'}]}}],next_cursor:null});
 const blocks=await readReportBody('sample');assert.match(blocks[0].text,/\*\*유지할 행동\*\*/);const html=renderToStaticMarkup(createElement(ReportMarkdown,{text:blocks[0].text}));assert.match(html,/<strong>유지할 행동<\/strong>/);assert.doesNotMatch(html,/<script>/);
});


test('QA-20/37: partial and repeated-cursor report bodies fail explicitly',async t=>{
 const {readReportBody}=await import('../lib/report-body');const fetch=global.fetch,env={...process.env};process.env.NOTION_TOKEN='sample';t.after(()=>{global.fetch=fetch;process.env=env;});
 global.fetch=async()=>Response.json({results:[],has_more:true,next_cursor:null});await assert.rejects(readReportBody('sample'));
 global.fetch=async()=>Response.json({results:[],has_more:true,next_cursor:'repeat'});await assert.rejects(readReportBody('sample'));
});
