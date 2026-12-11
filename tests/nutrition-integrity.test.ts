import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {exactFoodMatches,nutritionPeriod,normalizedFoodName} from '../lib/nutrition-analysis';
import {intakeIntegrity,foodIdentityProperties,auditNutrition,canonicalSourceKey} from '../lib/nutrition-integrity';
import {withFoodReferences,projectIntakes} from '../lib/food-store';
import {nutritionSubtotal,mealNutrition,eatingRhythm} from '../lib/nutrition';
import {newQuickRecord,validateQuickPatch,repeatQuickRecord} from '../lib/quick-record-contracts';
import {NutritionOverview} from '../app/review/nutrition-overview';
import {MealComposition} from '../app/review/meal-composition';
import {nutrientNames,type Intake,type Food,type Nutrients} from '../lib/nutrition-contracts';
import type {Meal} from '../lib/contracts';
const mid='11111111-1111-4111-8111-111111111111',fid='22222222-2222-4222-8222-222222222222',iid='33333333-3333-4333-8333-333333333333';
const nutrition=(n:Partial<Nutrients>={})=>Object.fromEntries(nutrientNames.map(k=>[k,n[k]??null])) as Nutrients;
const food=(x:Partial<Food>={}):Food=>({id:fid,name:'가상 두부',brand:'',aliases:'가상 콩 두부',basis:null,unit:'',description:'메뉴 연결용',accuracy:'미확인',source:'미확인',checked:null,note:'',nutrition:nutrition(),...x});
const item=(x:Partial<Intake>={}):Intake=>({id:iid,mealId:mid,foodId:fid,name:'가상 두부',amount:null,unit:'',accuracy:'미확인',nutritionAccuracy:'미확인',basis:'제공 메뉴 기준',key:mid+':tofu:1',groups:['단백질'],nutrition:nutrition(),...x});
const meal=(x:Partial<Meal>={}):Meal=>({id:mid,title:'가상 식사',category:'아침',foods:'가상 두부',startAt:'2026-12-01T08:00:00+09:00',endAt:null,durationMinutes:null,displayDuration:'',sharedNote:'',images:[],...x});
test('N QA-01: NFC, whitespace and case normalization only; exact verified aliases reuse identity',()=>{
 assert.equal(normalizedFoodName('  가상   두부  '),'가상 두부');assert.equal(exactFoodMatches('가상 콩 두부',[food()]).length,1);
 assert.equal(exactFoodMatches('가상두부',[food()]).length,0);assert.notEqual(normalizedFoodName('A+B'),normalizedFoodName('AB'));
 assert.equal(normalizedFoodName('가상 두부'),normalizedFoodName('가상 두부'));
});
test('N QA-02/05: identity-only new food has no numerical or fabricated source fields',()=>{
 const p=foodIdentityProperties(' 가상 신메뉴 ');assert.equal(p['정보 정확도'].select.name,'미확인');assert.equal(p['정보 출처'].rich_text[0].text.content,'미확인');assert.doesNotMatch(JSON.stringify(p),/number|확인일|영양성분표/);
});
test('N QA-03/04: aliases cannot erase cuts, brands, cooking or rice distinctions',()=>{
 for(const [name,canonical] of [['닭가슴살','닭다리살'],['백미','현미'],['등심','안심'],['가상 튀김','가상 찜'],['닭고기','닭다리살']])assert.equal(exactFoodMatches(name,[food({name:canonical,aliases:name})]).length,0);
 assert.equal(exactFoodMatches('가상 두부',[food({brand:'가상 브랜드'})]).length,0);
});
test('N QA-06: three all-null meals retain composition and have no manufactured nutrition totals',()=>{
 const meals=['아침','점심','저녁'].map((category,i)=>meal({id:mid.slice(0,-1)+i,category})),items=meals.map((m,i)=>item({id:String(i),mealId:m.id}));
 const data=nutritionPeriod(meals,items,'2026-12-01','2026-12-01');assert.equal(data.composition.recordedMeals,3);assert.equal(data.composition.meals[0].menus[0].groups[0],'단백질');assert.equal(data.totals['열량(kcal)'].knownSum,null);
});
test('N QA-07: linked identity and confirmed composition do not certify nutrition source',()=>{
 const state=intakeIntegrity(item(),food());assert.equal(state.foodLinkStatus,'linked');assert.equal(state.compositionStatus,'confirmed');assert.equal(state.sourceStatus,'unknown');assert.equal(item().amount,null);
});
test('N QA-08: intake absence is a distinct, readable empty state',()=>assert.match(renderToStaticMarkup(createElement(MealComposition,{items:[]})),/메뉴별 상세 정보가 아직 등록되지 않았어요/));
test('N QA-09: unavailable food reference keeps composition and shows fetch error, never empty state',async t=>{
 const old=fetch,env={...process.env};t.after(()=>{global.fetch=old;process.env=env;});process.env.NOTION_TOKEN='fixture';process.env.NOTION_FOOD_LIBRARY_DATA_SOURCE_ID=fid;
 global.fetch=async()=>new Response('',{status:403});const rows=await withFoodReferences([item()]);assert.equal(rows.length,1);assert.deepEqual(rows[0].groups,['단백질']);assert.equal(rows[0].integrity?.foodLinkStatus,'unavailable');
 const html=renderToStaticMarkup(createElement(MealComposition,{items:rows}));assert.match(html,/식품 정보를 불러오지 못했어요/);assert.doesNotMatch(html,/아직 등록되지/);
});
test('N QA-11/24: canonical keys compare escapes/UUIDs; audit reports conflicts without renaming or deletion',()=>{
 const key=mid+'\\:tofu\\:1';assert.equal(canonicalSourceKey(key),canonicalSourceKey(mid.replaceAll('-','')+':tofu:1'));
 const rows=[item({key}),item({id:'other',key:mid.replaceAll('-','')+':tofu:1'})],before=JSON.stringify(rows);
 assert.deepEqual(auditNutrition(rows,[food()]).map(r=>r.action),['conflict','conflict']);assert.equal(JSON.stringify(rows),before);
 const ambiguous=auditNutrition([item({foodId:null})],[food(),food({id:'other'})]);assert.equal(ambiguous[0].action,'ambiguous');assert.deepEqual(ambiguous[0].after,{});
});
test('N QA-12: repeated menus retain identity and groups only, with new item and meal identities',()=>{
 const record=newQuickRecord(mid);record.items=[{id:iid,name:'가상 두부',foodId:fid,groups:['단백질'],portion:'all',basis:'personal_serving',amount:100,unit:'g',fraction:1,accuracy:'확인값',note:'이전 섭취'}];record.start={value:'2026-12-01',source:'user'};
 const repeated=repeatQuickRecord(record,fid);assert.equal(repeated.items[0].foodId,fid);assert.notEqual(repeated.items[0].id,iid);assert.equal(repeated.items[0].amount,null);assert.equal(repeated.items[0].unit,null);assert.equal(repeated.start.value,null);assert.deepEqual(repeated.photos,[]);assert.equal(repeated.feeling.satisfaction,null);
});
test('N QA-13/14: provided meal composition and photos never imply consumed weights',()=>{
 const state=intakeIntegrity(item({basis:'공동 주문 메뉴 기준'}));assert.equal(state.consumptionLabel,'제공 메뉴 기준');const unknown=intakeIntegrity(item({basis:'사진에서 확인한 메뉴'}));assert.equal(unknown.consumptionLabel,'섭취 여부 미확인');assert.equal(item().amount,null);
});
test('N QA-20: private meal existence and references are excluded before projection',()=>{
 const p={id:iid,properties:{'관련 식단':{relation:[{id:mid}]},'섭취 항목':{title:[{plain_text:'개인 가상 메뉴'}]}}};assert.deepEqual(projectIntakes([p],['public-only']),[]);
});
test('N QA-25/26: verified/reference/unknown sources are separate and null never becomes zero',()=>{
 assert.equal(intakeIntegrity(item(),food({accuracy:'공식 자료',source:'https://example.invalid/source',checked:'2026-12-01'})).sourceStatus,'verified');assert.equal(intakeIntegrity(item(),food({accuracy:'추정'})).sourceStatus,'reference');
 const rows=[item(),item({id:'zero',nutrition:nutrition({'당류(g)':0})})];assert.equal(nutritionSubtotal(rows)['열량(kcal)'].value,null);assert.equal(nutritionSubtotal(rows)['당류(g)'].value,0);
});
test('N QA-27: period source IDs, fetched time and partial source validation; no source or confirmed review mutation',()=>{
 const m=meal(),rows=[{...item(),integrity:intakeIntegrity(item(),null,true)}],before=JSON.stringify({m,rows});const data=nutritionPeriod([m],rows,'2026-12-01','2026-12-31');assert.deepEqual(data.composition.mealIds,[mid]);assert.equal(data.composition.sourceValidation,'partial');assert.ok(Date.parse(data.composition.fetchedAt));assert.equal(JSON.stringify({m,rows}),before);
 assert.equal(mealNutrition({...m,id:mid.replaceAll('-','')},rows).items.length,1);
});
test('N QA-28: composition analysis does not add Water Log or inferred nutrition',()=>{
 const result=nutritionPeriod([meal()],[item()],'2026-12-01','2026-12-01');assert.equal(result.totals['열량(kcal)'].knownSum,null);assert.equal('water' in result,false);
});
test('N owner patch accepts only explicit supported groups and identity request without numeric entry',()=>{
 const record=newQuickRecord(mid);const next=validateQuickPatch({items:[{id:iid,name:'가상 두부',groups:['단백질'],resolveFood:true}]},record);assert.equal(next.items[0].amount,null);assert.equal(next.items[0].resolveFood,true);assert.throws(()=>validateQuickPatch({items:[{id:iid,name:'가상',groups:['자동 추정']}]},record));
});

test('N QA-06/29: composition-first overview has all three meals with collapsed legacy figures',()=>{const meals=['아침','점심','저녁'].map((category,i)=>meal({id:mid.slice(0,-1)+i,category})),items=meals.map((m,i)=>item({id:String(i),mealId:m.id}));const date='2026-12-01';const html=renderToStaticMarkup(createElement(NutritionOverview,{view:{analysis:nutritionPeriod(meals,items,date,date),start:date,end:date,rhythm:eatingRhythm(meals,date,date),meals:[],subtotal:nutritionSubtotal(items),nutritionError:''}}));assert.match(html,/구성 상세 등록 3건/);assert.match(html,/아침/);assert.match(html,/점심/);assert.match(html,/저녁/);assert.match(html,/<details/);assert.doesNotMatch(html,/<details[^>]*open/);});
test('N QA-08/09/27: intake API failure retains original menus without showing a false unregistered state',()=>{
 const date='2026-12-01',html=renderToStaticMarkup(createElement(NutritionOverview,{view:{analysis:nutritionPeriod([meal()],[],date,date),start:date,end:date,rhythm:eatingRhythm([meal()],date,date),meals:[],subtotal:null,nutritionError:'가상 조회 장애'}}));assert.match(html,/가상 두부/);assert.match(html,/가상 조회 장애/);assert.match(html,/불러오지 못했어요/);assert.doesNotMatch(html,/아직 등록되지 않았어요/);
});
