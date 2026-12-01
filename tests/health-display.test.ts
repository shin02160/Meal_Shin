import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {FeelingRecord,Phase2Panel} from '../app/review/phase2-health';
import {SleepPanel} from '../app/review/sleep-panel';
import {projectFeelings} from '../lib/wellness-phase2';
test('건강 현황은 상위 접힘 없이 로딩되며 식사 상세만 기본 접힘',()=>{
 const meal={id:'m',title:'샘플',category:'아침',startAt:'2026-12-01T05:00:00+09:00',endAt:'2026-12-01T05:20:00+09:00',durationMinutes:20,displayDuration:'20분',foods:'',sharedNote:'',images:[]};
 const row=projectFeelings([{id:'f',properties:{'관련 식단':{relation:[{id:'m'}]},'포만감':{select:{name:'적당'}},'만족도':{number:4},'식후 컨디션':{multi_select:[{name:'편안함'}]},'식후 활동 여부':{select:{name:'활동함'}},'식후 활동 시간(분)':{number:10},'메모':{rich_text:[{plain_text:'샘플 상세 메모'}]}}}],[meal])[0];
 const html=renderToStaticMarkup(createElement(FeelingRecord,{row})),before=html.split('<details')[0];
 for(const value of ['적당','4/5','편안함','활동함','10분'])assert.ok(before.includes(value));
 assert.ok(!before.includes('샘플 상세 메모'));assert.ok(html.includes('샘플 상세 메모'));assert.ok(html.includes('aria-expanded="false"'));assert.ok(!/<details[^>]*\bopen/.test(html));
 for(const element of [createElement(Phase2Panel,{query:'date=2026-12-01'}),createElement(SleepPanel,{date:'2026-12-01'})]){
 const loading=renderToStaticMarkup(element);assert.ok(loading.startsWith('<section'));assert.ok(loading.includes('role="status"'));assert.ok(!loading.includes('<details'));
 }
});
