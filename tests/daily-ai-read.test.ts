import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {dailyAIFields,projectDailyAI,readDailyAI} from '../lib/daily-ai-store';
import {DailyAIContent} from '../app/review/daily-ai-review';
import type {Page} from '../lib/notion';
const rt=(plain_text:string)=>[{plain_text}];
const saved=(id:string,version='1',change:Page['properties']={}):Page=>({id,properties:{'기록명':{title:rt('샘플 하루 총평')},'분석 날짜':{date:{start:'2026-12-02'}},'종합 분석':{rich_text:rt('샘플 외부 ChatGPT 분석')},'긍정적 변화':{rich_text:rt('샘플 긍정 현황')},'개선 필요사항':{rich_text:rt('샘플 확인할 점')},'목표 실천 현황':{rich_text:rt('샘플 목표 현황')},'실천 제안':{rich_text:rt('샘플 제안')},'분석 상태':{select:{name:'중간 분석'}},'분석 일시':{date:{start:'2026-12-02T08:00:00+09:00'}},'분석 버전':{rich_text:rt(version)},...change}});
test('외부 AI: 날짜별 최고 유효 버전, 페이지 중복 제거·다른 날짜 제외',()=>{
 const a=saved('a'),b=saved('b','2');const view=projectDailyAI([a,b,b,saved('other','9',{'분석 날짜':{date:{start:'2026-12-01'}}})],'2026-12-02');
 assert.equal(view.status,'saved');assert.equal(view.result?.version,2);assert.equal(view.result?.state,'중간 분석');assert.ok(!JSON.stringify(view).includes('properties'));assert.equal(projectDailyAI([],'2026-12-02').status,'empty');
});
test('외부 AI: 날짜·버전 중복은 원본을 임의 덮어쓰지 않고 충돌',()=>{
 assert.throws(()=>projectDailyAI([saved('a'),saved('b')],'2026-12-02'),/중복/);
});
test('외부 AI: 미완성 상위 버전이 있으면 마지막 유효 저장본 및 안내 유지',()=>{
 const view=projectDailyAI([saved('a'),saved('broken','2',{'종합 분석':{rich_text:[]}})],'2026-12-02');assert.equal(view.result?.version,1);assert.match(view.notice,/마지막 유효/);
});
test('외부 AI: 무효 날짜·시각·상태·버전을 미작성으로 바꾸지 않음',()=>{
 for(const p of [{'분석 일시':{date:{start:'2026-12-02'}}},{'분석 날짜':{date:{start:'2026-12-02T00:00:00+09:00'}}},{'분석 버전':{rich_text:rt('0')}},{'분석 버전':{rich_text:rt('v1')}},{'분석 상태':{select:{name:'생성 중'}}}] as Page['properties'][]){assert.throws(()=>projectDailyAI([saved('a','1',p)],'2026-12-02'),/확인/);}
});
test('외부 AI: 명시적 완료·재분석 상태 보존, 날짜 경과로 상태 생성 안 함',()=>{
 for(const state of ['완료','재분석 필요'])assert.equal(projectDailyAI([saved('a','1',{'분석 상태':{select:{name:state}}})],'2026-12-02').result?.state,state);
});
test('외부 AI: 미연결/미작성/저장·원문 escape·상세 기본 접힘·웹 작성 제어 없음',()=>{
 for(const status of ['unavailable','empty'] as const){const html=renderToStaticMarkup(createElement(DailyAIContent,{view:{date:'2026-12-02',status,result:null,notice:''}}));assert.match(html,status==='unavailable'?/연결을 준비/:/저장된 AI 하루 총평이 없습니다/);assert.ok(!html.includes('<button'));}
 const view=projectDailyAI([saved('a','1',{'종합 분석':{rich_text:rt('<script>alert(1)</script>')}})],'2026-12-02');
 const html=renderToStaticMarkup(createElement(DailyAIContent,{view}));assert.ok(!html.includes('<script>'));assert.match(html,/&lt;script&gt;/);for(const title of ['긍정적 변화','개선 필요사항','목표 실천 현황','다음 실천 제안'])assert.match(html,new RegExp(title));assert.match(html,/aria-expanded="false"/);assert.ok(!/<details[^>]*\bopen/.test(html));assert.ok(!html.includes('<form'));assert.ok(!html.includes('<textarea'));
});
test('외부 AI: DB 미연결은 Notion 요청 없이 unavailable, 연결 시 schema와 날짜 읽기 query만',async t=>{
 const original=global.fetch,source=process.env.NOTION_DAILY_AI_REVIEW_DATA_SOURCE_ID,token=process.env.NOTION_TOKEN;t.after(()=>{global.fetch=original;if(source===undefined)delete process.env.NOTION_DAILY_AI_REVIEW_DATA_SOURCE_ID;else process.env.NOTION_DAILY_AI_REVIEW_DATA_SOURCE_ID=source;if(token===undefined)delete process.env.NOTION_TOKEN;else process.env.NOTION_TOKEN=token;});
 let reads=0;global.fetch=async()=>{throw Error('No request before setup');};delete process.env.NOTION_DAILY_AI_REVIEW_DATA_SOURCE_ID;assert.equal((await readDailyAI('2026-12-02')).status,'unavailable');
 Object.assign(process.env,{NOTION_DAILY_AI_REVIEW_DATA_SOURCE_ID:'ai-read-only',NOTION_TOKEN:'fixture-only'});
 global.fetch=async(input,options)=>{reads++;const u=new URL(String(input));if(u.pathname==='/v1/data_sources/ai-read-only'){assert.ok(!options?.method||options.method==='GET');return Response.json({properties:Object.fromEntries(Object.entries(dailyAIFields).map(([name,type])=>[name,{type}]))});}assert.equal(u.pathname,'/v1/data_sources/ai-read-only/query');assert.equal(options?.method,'POST');const body=JSON.parse(String(options?.body));assert.deepEqual(body.filter,{property:'분석 날짜',date:{equals:'2026-12-02'}});return Response.json({results:[saved('a')],next_cursor:null});};
 assert.equal((await readDailyAI('2026-12-02')).result?.version,1);assert.equal(reads,2);await assert.rejects(()=>readDailyAI('invalid'),/날짜/);
});
