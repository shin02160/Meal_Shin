import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { Disclosure } from '../app/review/disclosure';
import { FeedbackMessage } from '../app/review/feedback-message';
import { HydrationTotal } from '../app/review/hydration-total';
import { DiaryNav,DiaryDateNavigator } from '../app/review/diary-ui';
import { summarizeWater } from '../lib/water-summary';
import type { WaterRecord } from '../lib/water-contracts';

test('disclosure starts closed and associates expanded state with its content',()=>{
 const html=renderToStaticMarkup(createElement(Disclosure,{title:'일별 강사 의견'},'원문'));
 assert.match(html,/aria-expanded="false"/);assert.doesNotMatch(html,/<details[^>]*\bopen/);
 const id=html.match(/aria-controls="([^"]+)"/)?.[1];assert(id);assert(html.includes('id="'+id+'"'));
 assert.match(html,/접힘/);assert.match(html,/원문/);
});
test('saved analysis can preserve its existing initially open disclosure',()=>{
 const html=renderToStaticMarkup(createElement(Disclosure,{title:'저장된 AI 분석',defaultOpen:true},'분석 전체'));
 assert.match(html,/<details[^>]*open/);assert.match(html,/aria-expanded="true"/);assert.match(html,/펼침/);
});
for(const active of ['home','records','goals','analysis'] as const){
 test('shared navigation has four routes and selects '+active,()=>{
  const html=renderToStaticMarkup(createElement(DiaryNav,{active,date:'2026-11-30'}));
  assert.equal((html.match(/aria-current="page"/g)||[]).length,1);
  assert.match(html,/\/review\/home\?date=2026-11-30/);assert.match(html,/\/review\/goals/);assert.match(html,/\/review\/weekly/);
  assert.equal((html.match(/<a /g)||[]).length,4);
 });
}
test('date navigator preserves goal date bounds and disables advancing beyond today',()=>{
 const html=renderToStaticMarkup(createElement(DiaryDateNavigator,{date:'2026-11-30',onChange:()=>{},maxDate:'2026-11-30',minDate:'1901-01-01',inputId:'goal-reference-date'}));
 assert.match(html,/id="goal-reference-date"/);assert.match(html,/min="1901-01-01"/);
 assert.match(html,/aria-label="다음 날짜" disabled/);
});
test('feedback shows exact source text and date, escapes markup and invents no author',()=>{
 const html=renderToStaticMarkup(createElement(FeedbackMessage,{text:'원문 <script>bad</script>',date:'2026-11-30'}));
 assert.match(html,/원문 &lt;script&gt;bad&lt;\/script&gt;/);assert.match(html,/<time dateTime="2026-11-30">/);
 assert.match(html,/강사 의견 · 저장된 원문/);assert.doesNotMatch(html,/김지연|AI 요약/);
});
test('hydration no record and an explicitly recorded zero stay distinct',()=>{
 const missing=renderToStaticMarkup(createElement(HydrationTotal,{summary:summarizeWater('2026-11-30',[])}));
 assert.match(missing,/—/);assert.doesNotMatch(missing,/class="hydration-total-value">0mL/);
 const row:WaterRecord={id:'qa',revision:'r1',title:'기록',at:'2026-11-30T08:00:00+09:00',kind:'물',amount:0,accuracy:'확인값',include:true,mealIds:[],memo:''};
 const zero=renderToStaticMarkup(createElement(HydrationTotal,{summary:summarizeWater('2026-11-30',[row])}));
 assert.match(zero,/hydration-total-value">0mL/);
});
test('hydration excess stays numeric while only the progress graphic is capped',()=>{
 const row:WaterRecord={id:'qa',revision:'r1',title:'기록',at:'2026-11-30T08:00:00+09:00',kind:'물',amount:1800,accuracy:'확인값',include:true,mealIds:[],memo:''};
 const html=renderToStaticMarkup(createElement(HydrationTotal,{summary:summarizeWater('2026-11-30',[row])}));
 assert.match(html,/1,800mL/);assert.match(html,/<progress value="1000" max="1000"/);
 assert.match(html,/aria-valuetext="1,800mL \/ 목표 1,000mL"/);
});
test('hydration prior to the management start never fabricates a target',()=>{
 const html=renderToStaticMarkup(createElement(HydrationTotal,{summary:summarizeWater('2026-11-28',[])}));
 assert.match(html,/목표 적용 시작 전/);assert.doesNotMatch(html,/progress|1,000mL/);
});

test('feedback distinguishes the target day from a KST writing day',()=>{
 const html=renderToStaticMarkup(createElement(FeedbackMessage,{text:'원문',date:'2026-11-28',writtenAt:'2026-11-29T15:00:00Z'}));
 assert.match(html,/대상일/);assert.match(html,/작성일/);assert.match(html,/dateTime="2026-11-29T15:00:00Z">2026-11-30/);
});
