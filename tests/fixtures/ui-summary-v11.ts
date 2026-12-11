// Fictional fixtures from UI v1.1; no operational identifiers or meal data.
import type {Meal,Review} from '../../lib/contracts';
import type {Intake,Nutrients} from '../../lib/nutrition-contracts';
import type {Feeling} from '../../lib/wellness-contracts';
import type {NutritionView} from '../../lib/food-store';
import type {WellnessSummaryView} from '../../lib/wellness-summary';
import {nutrientNames} from '../../lib/nutrition-contracts';
import {intakeIntegrity} from '../../lib/nutrition-integrity';
import {nutritionPeriod} from '../../lib/nutrition-analysis';
import {mealNutrition,nutritionSubtotal,eatingRhythm} from '../../lib/nutrition';
import {feelingSummary,caffeineSummary} from '../../lib/wellness-phase2';
import {sleepSummary} from '../../lib/wellness-phase3';
import {waterPeriodSummary} from '../../lib/water-summary';
export function uiFixture({partial=false,missingGroup=false,withSource=false}={}){
 const date='2026-12-01';
 const menus=['달걀 토스트와 배','두부 덮밥','양배추와 달걀 요리'];
 const meals:Meal[]=['아침','점심','저녁'].map((category,i)=>({id:'sample-meal-'+i,category,title:menus[i],foods:menus[i],startAt:date+'T'+['08','12','19'][i]+':00:00+09:00',endAt:date+'T'+['08','12','19'][i]+':20:00+09:00',durationMinutes:20,displayDuration:'20분',sharedNote:'합성 제공 메뉴 예시',mealNote:'합성 식사 메모 원문 · 개인 섭취량은 미확인',images:['/api/media/'+date+'/sample-meal-'+i+'/0']}));
 const rows:[number,string,string[]][]=[[0,'식빵',['탄수화물']],[0,'달걀',['단백질']],[0,'달걀',['단백질']],[0,'배',['과일']],[1,'쌀밥',['탄수화물']],[1,'두부',['단백질']],[1,'채소',['채소']],[2,'양배추',['채소']],[2,'달걀',['단백질']]];
 const items:Intake[]=rows.map(([m,name,groups],i)=>{const nutrition=Object.fromEntries(nutrientNames.map(k=>[k,null])) as Nutrients;if(partial&&i===0){nutrition['열량(kcal)']=83.7;nutrition['당류(g)']=0;}const item:Intake={id:'sample-item-'+i,mealId:meals[m].id,foodId:'sample-food-'+i,name,groups:missingGroup&&i===0?[]:groups,amount:null,unit:'',accuracy:'미확인',nutritionAccuracy:'미확인',basis:'제공 메뉴 기준. 실제 섭취량 및 정량 영양 자료 미확인.',key:'sample-key-'+i,nutrition};const food={id:item.foodId!,name,brand:'',source:withSource&&i===0?'https://example.invalid/food?reference='+('sample%20%3C%3E%26'.repeat(60)):'미확인',accuracy:'미확인',checked:null,description:'합성 식별 항목'};return {...item,integrity:intakeIntegrity(item,food)};});
 const nutrition:NutritionView={start:date,end:date,analysis:nutritionPeriod(meals,items,date,date),meals:meals.map(meal=>({...mealNutrition(meal,items),date,title:meal.category,job:null,intakeUnavailable:false})),subtotal:nutritionSubtotal(items),rhythm:eatingRhythm(meals,date,date),nutritionError:''};
 const feelings:Feeling[]=[{id:'sample-feeling',mealId:meals[0].id,day:date,at:date+'T08:25:00+09:00',fullness:'적당',satisfaction:4,conditions:['편안함'],memo:'합성 사용자가 직접 남긴 식후 경험 원문',key:'sample-feeling-key',activity:'활동함',activityKinds:['산책'],activityStart:null,activityMinutes:10,activityMemo:'합성 활동 메모',activityValid:true,issues:[]}];
 const section=<T,>(data:T)=>({data,error:'',fetchedAt:'2026-12-01T01:00:00Z'});
 const phase2={start:date,end:date,feelings:section({rows:feelings,summary:feelingSummary(feelings,meals.length)}),caffeine:section(caffeineSummary([]))};
 const wellness:WellnessSummaryView={start:date,end:date,phase2,nutrition:section({...nutrition,analysis:nutrition.analysis!,subtotal:nutrition.subtotal!}),water:section(waterPeriodSummary([],date,'2026-12-02')),sleep:section(sleepSummary([],date,date))};
 const review:Review={date,status:'saved',feedback:'합성 강사 의견 원문 · 기존 평가를 보존합니다.'};
 return {date,meals,items,nutrition,feelings,phase2,wellness,review};
}
