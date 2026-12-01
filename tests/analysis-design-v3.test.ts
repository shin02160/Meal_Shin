import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readFileSync } from 'node:fs';
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { analysisItems,explicitAnalysisFields } from '../lib/analysis-content';
import { periodFor } from '../lib/period';
import { AnalysisNavigator,periodLabel } from '../app/review/[view]/analysis-navigator';
import { AnalysisStatus,ComparisonBars } from '../app/review/[view]/analysis-ui';
import { CoachAnalysis,StoredAnalysisItems } from '../app/review/[view]/review-content';
import { mealIndicators } from '../lib/meal-indicators';
import type { ReportBodyBlock } from '../lib/report-body-contracts';
const block=(id:string,type:string,text:string):ReportBodyBlock=>({id,type,text,children:[]});
test('TC-49: analysis tokens reuse the actual Editorial palette and meet text/control contrast',()=>{
 const css=readFileSync('app/review/[view]/analysis-v3.css','utf8').replace(/\r\n/g,'\n');
 assert.ok(css.includes('--analysis-radius:var(--radius-control)'));assert.ok(css.includes('--analysis-positive:var(--success)'));assert.ok(css.includes('--analysis-water:var(--water-ink)'));
 const tokens=new Map<string,string>();
 for(const [path,selector] of [['app/review/diary.css','.diary-app'],['app/review/phase2.css','.editorial-app'],['app/review/[view]/analysis-v3.css','.analysis-v3']]){
  const source=readFileSync(path,'utf8'),pattern=new RegExp('(?:^|\\n)'+selector.replaceAll('.','\\.')+'\\{([^}]+)\\}','g');
  for(const match of source.matchAll(pattern))for(const declaration of match[1].matchAll(/(--[\w-]+)\s*:\s*([^;\n}]+)/g))tokens.set(declaration[1],declaration[2].trim());
 }
 const color=(key:string):string=>{const value=tokens.get(key)!;return value.startsWith('var(')?color(value.slice(4,-1)):value;};
 const lum=(s:string)=>s.slice(1).match(/../g)!.map(x=>parseInt(x,16)/255).map(x=>x<=.04045?x/12.92:((x+.055)/1.055)**2.4).reduce((a,v,i)=>a+v*[.2126,.7152,.0722][i],0);
 const contrast=(a:string,b:string)=>(Math.max(lum(a),lum(b))+.05)/(Math.min(lum(a),lum(b))+.05);
 for(const [fg,bg] of [['--analysis-brand','--surface'],['--analysis-positive','--analysis-positive-soft'],['--analysis-attention','--analysis-attention-soft'],['--muted','--alt'],['--accent-hover','--soft']])assert.ok(contrast(color(fg),color(bg))>=4.5,fg+' contrast');
 assert.ok(contrast(color('--analysis-control'),color('--bg'))>=3);
 assert.equal((css.slice(css.indexOf('}\n')+2).match(/#[0-9a-f]{6}\b/gi)??[]).length,0,'Component rules must reference tokens');
});
test('TC-50: one period label, ISO year, month boundary and direct date selection remain available',()=>{
 assert.deepEqual(periodLabel(periodFor('weekly','2026-W48')),{main:'11월 23일–29일',detail:'2026년 · 48주차'});
 assert.equal(periodLabel(periodFor('weekly','2026-W01')).detail,'2026년 · 1주차');
 assert.match(periodLabel(periodFor('weekly','2026-W53')).main,/2027년 1월 3일/);assert.equal(periodLabel(periodFor('monthly','2026-11')).main,'2026년 11월');
 const html=renderToStaticMarkup(createElement(AnalysisNavigator,{period:periodFor('weekly','2026-W48'),disabled:false,change:()=>{},previous:()=>{},next:()=>{}}));
 assert.equal(html.split('11월 23일–29일').length-1,1);assert.match(html,/type="date"/);assert.match(html,/aria-expanded="false"/);
});
test('TC-53: status text survives without color; chart distinguishes unknown from measured zero and marks 25 percent',()=>{
 for(const [tone,text] of [['success','달성'],['attention','미달'],['provisional','잠정'],['unknown','판단 보류'],['checking','검증 중'],['error','오류']] as const){const html=renderToStaticMarkup(createElement(AnalysisStatus,{tone},text));assert.match(html,new RegExp(text));assert.match(html,new RegExp('analysis-status--'+tone));}
 const html=renderToStaticMarkup(createElement(ComparisonBars,{title:'기록',rows:[{label:'0',value:0},{label:'unknown',value:null}],target:25,source:'공유 원본'}));
 assert.match(html,/--analysis-target:25%/);assert.match(html,/--analysis-fill:0%/);assert.match(html,/판단불가/);
 assert.doesNotMatch(renderToStaticMarkup(createElement(ComparisonBars,{title:'빈 기록',rows:[{label:'unknown',value:null}],source:'원본'})),/analysis-bar-fill/);
});
test('TC-54/55/61: explicit bold headings retain four positive/three improvement items and all original evidence',()=>{
 for(const n of [4,3]){
  const blocks=Array.from({length:n},(_,i)=>[block('t'+i,'paragraph','**항목 '+i+'**'),block('p'+i,'paragraph','나누지 않은 근거·해석·실천 전체 원문 '+i)]).flat();
  const before=JSON.stringify(blocks),items=analysisItems(blocks,'원문');assert.equal(items.length,n);assert.equal(items[0].blocks[0].text,blocks[1].text);
  const html=renderToStaticMarkup(createElement(StoredAnalysisItems,{blocks,kind:n===4?'positive':'improvement'}));for(let i=0;i<n;i++)assert.ok(html.includes('전체 원문 '+i));assert.equal(JSON.stringify(blocks),before);
 }
});
test('TC-55/58: only explicit field labels become evidence/interpretation/action/check; unknown prose is never guessed',()=>{
 const blocks=[block('b','paragraph','근거: 정확한 원문'),block('i','paragraph','해석: 기록 범위 해석'),block('a','paragraph','실천: 수저 내려놓기'),block('c','paragraph','측정 기준: 다음 식사 시각'),block('o','paragraph','근거와 행동이 섞인 문단은 그대로 유지합니다.')];
 assert.deepEqual(explicitAnalysisFields(blocks).map(x=>x.kind),['basis','interpretation','action','check','original']);
 const html=renderToStaticMarkup(createElement(StoredAnalysisItems,{blocks,kind:'improvement'}));for(const text of ['핵심 근거','해석','실천 방법','측정 기준','그대로 유지'])assert.ok(html.includes(text));
});
test('TC-56: stored coach summary, AI interpretation and explicit coach categories stay separate and escaped',()=>{
 const blocks=[block('c','paragraph','강사 직접 의견 요약: 원문'),block('ai','paragraph','AI 해석: 별도 해석'),block('r','paragraph','반복 권고: <script>text</script>')];
 const html=renderToStaticMarkup(createElement(CoachAnalysis,{blocks}));assert.match(html,/강사 의견 요약 · 저장 보고서/);assert.match(html,/AI 해석 · 저장된 분석/);assert.match(html,/<h3>반복 권고<\/h3>/);assert.doesNotMatch(html,/<script>/);
});
test('TC-58/61/64: three visible action groups keep methods/measurements and extra original content accessible',()=>{
 const blocks=Array.from({length:4},(_,i)=>[block('t'+i,'heading_4','행동 '+i),block('m'+i,'paragraph','방법: 전체 방법 '+i),block('c'+i,'paragraph','측정 기준: 기존 목표 '+i)]).flat();
 const html=renderToStaticMarkup(createElement(StoredAnalysisItems,{blocks,kind:'action'}));assert.equal((html.match(/class="analysis-item"/g)??[]).length,3);assert.match(html,/그 밖의 저장 제안 원문/);assert.match(html,/전체 방법 3/);assert.match(html,/aria-expanded="false"/);assert.doesNotMatch(html,/목표 등록|완료 처리/);
});
test('TC-44/46: conflicting duplicate IDs stop rather than picking arbitrary meal contents',()=>{
 const m={id:'same',date:'2026-11-23',category:'아침',title:'샘플',foods:'두부',start:'2026-11-23T08:00:00+09:00',end:null};
 assert.throws(()=>mealIndicators([m,{...m,foods:'샘플 디저트'}],periodFor('weekly','2026-W48')),/집계 내용이 다릅니다/);
});
