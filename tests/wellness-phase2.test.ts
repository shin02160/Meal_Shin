import {test} from 'node:test';
import assert from 'node:assert/strict';
import {formatCaffeine,sumDecimal,projectFeelings,feelingSummary,caffeineSnapshot,projectCaffeine,caffeineSummary} from '../lib/wellness-phase2';
import {orderFoods} from '../lib/food-display';
import {projectFood} from '../lib/food-store';
import type {Meal} from '../lib/contracts';
import type {Page} from '../lib/notion';
const rich=(plain_text:string)=>[{plain_text}];
const meal:Meal={id:'m',title:'샘플',category:'아침',startAt:'2026-12-01T05:00:00+09:00',endAt:'2026-12-01T05:20:00+09:00',durationMinutes:20,displayDuration:'20분',foods:'샘플 음식',sharedNote:'',images:[]};
const feeling=(props:Page['properties']={}):Page=>({id:'f',properties:{'관련 식단':{relation:[{id:'m'}]},'원본 키':{rich_text:rich('m:feeling:1')},...props}});
test('P2-02/03/04: 만족도 null·1·5·0·6·소수 및 빈 컨디션은 중립값으로 대체하지 않음',()=>{
 for(const score of [null,1,5,0,6,1.5]){
 const row=projectFeelings([feeling({'만족도':{number:score}})],[meal])[0];
 assert.equal(row.satisfaction,[1,5].includes(score??0)?score:null);
 if(score!==null&&![1,5].includes(score))assert.ok(row.issues.length);
 }
 assert.equal(feelingSummary([],1).satisfaction,null);
});
test('P2-05/06: 복수 선택 표현 보존·중복 식사/원본 키 차단·비공유 관계 제외',()=>{
 const row=projectFeelings([feeling({'식후 컨디션':{multi_select:[{name:'편안함'},{name:'졸림'}]}})],[meal])[0];
 assert.deepEqual(row.conditions,['편안함','졸림']);assert.ok(row.issues.length);
 assert.throws(()=>projectFeelings([feeling(),{...feeling(),id:'f2'}],[meal]),/중복/);
 assert.deepEqual(projectFeelings([feeling()],[]),[]);
});
test('P2-16/17/18/19/21: 활동 단독 기록·null 분모 제외·복수 종류 총합·잘못된 시각/시간',()=>{
 const active=projectFeelings([feeling({'식후 활동 여부':{select:{name:'활동함'}},'식후 활동 종류':{multi_select:[{name:'산책'},{name:'계단 오르기'}]},'식후 활동 시간(분)':{number:10}})],[meal])[0];
 assert.equal(active.fullness,null);assert.equal(active.activityMinutes,10);assert.equal(active.activityValid,true);
 const summary=feelingSummary([active,{...active,id:'no',activity:'활동 안 함',activityMinutes:null},{...active,id:'unknown',activity:'미기록',activityMinutes:null}],3);
 assert.equal(summary.activityRate,.5);assert.equal(summary.activityAverage,10);assert.equal(summary.activityUnknown,1);
 for(const time of [-1,1.5,0])assert.equal(projectFeelings([feeling({'식후 활동 여부':{select:{name:'활동함'}},'식후 활동 시간(분)':{number:time}})],[meal])[0].activityValid,false);
 assert.equal(projectFeelings([feeling({'식후 활동 여부':{select:{name:'활동함'}}})],[meal])[0].activityValid,true);
 assert.equal(projectFeelings([feeling({'식후 활동 여부':{select:{name:'활동함'}},'식후 활동 시작':{date:{start:'2026-12-01T05:19:00+09:00'}}})],[meal])[0].activityValid,false);
});
test('P2-07/08/09: 기준 카페인·부분 섭취 추정·출처/브랜드 미확인·단위 차단',()=>{
 const food={basis:651,unit:'mL',brand:'샘플 브랜드',caffeine:265.9,caffeineSource:'샘플 표시'};
 assert.equal(caffeineSnapshot(food,651,'mL').value,265.9);
 const half=caffeineSnapshot(food,325.5,'mL',true);assert.equal(half.value,132.95);assert.equal(half.accuracy,'추정값');assert.equal(formatCaffeine(half.value!),'133.0');assert.equal(formatCaffeine(sumDecimal([265.9,132.95])),'398.9');
 // UI rounding uses Intl/decimal half-up separately; stored precision must remain 132.95.
 assert.equal(caffeineSnapshot({...food,brand:''},651,'mL').value,null);
 assert.equal(caffeineSnapshot({...food,caffeineSource:''},651,'mL').value,null);
 assert.throws(()=>caffeineSnapshot(food,651,'g'));
});
test('P2-10/12/13/14: 0·null 구분, Water ID 중복 제거·국물/주류 제외·KST 날짜',()=>{
 const water=(id:string,at:string,caffeine:number|null,accuracy='확인값',kind='커피'):Page=>({id,properties:{'섭취 일시':{date:{start:at}},'음료 종류':{select:{name:kind}},'카페인(mg)':{number:caffeine},'카페인 정확도':{select:{name:accuracy}},'카페인 산정 근거':{rich_text:rich('샘플 근거')}}});
 const first=water('1','2026-11-30T14:59:00Z',0);
 const rows=projectCaffeine([first,first,water('2','2026-11-30T15:00:00Z',null,'미확인'),water('3','2026-12-01T01:00:00Z',20,'추정값'),water('x','2026-12-01T01:00:00Z',1,'확인값','주류')],new Set());
 const result=caffeineSummary(rows);assert.equal(rows.length,3);assert.equal(result.confirmed,0);assert.equal(result.includingEstimated,20);assert.equal(result.unknown,1);assert.equal(rows[0].day,'2026-11-30');assert.equal(rows[1].day,'2026-12-01');
});
test('P2-15: 즐겨찾기 우선·최근 사용 정렬·상품 카페인 출처 분리',()=>{
 const foods=[projectFood({id:'a',properties:{'식품명':{title:rich('가')}}}),projectFood({id:'b',properties:{'식품명':{title:rich('나')},'자주 먹는 메뉴':{checkbox:true},'카페인(mg)':{number:0},'카페인 출처':{rich_text:rich('별도 출처')}}})];
 assert.equal(orderFoods(foods,'favorite')[0].id,'b');assert.equal(foods[1].caffeine,0);assert.equal(foods[1].caffeineSource,'별도 출처');
});

