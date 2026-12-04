// Read-only audit through existing public read APIs. No credentials or write requests.
import {writeFile} from 'node:fs/promises';import {planNutrition} from '../lib/nutrition-planner';
import {isDate,notionDay} from '../lib/date';import type {Meal} from '../lib/contracts';import type {Food,Intake} from '../lib/nutrition-contracts';
async function main(){
const [start,end,output]=process.argv.slice(2);if(!isDate(start)||!isDate(end)||start>end||Date.parse(end)-Date.parse(start)>366*86400000||!output)throw Error('Usage: plan-nutrition-backfill YYYY-MM-DD YYYY-MM-DD output.json');
const origin='https://mealshin-nine.vercel.app';
async function read<T>(path:string):Promise<T>{const response=await fetch(origin+path,{cache:'no-store'});if(!response.ok)throw Error('Read-only audit HTTP '+response.status);return response.json();}
const foods=(await read<{foods:Food[]}>('/api/nutrition/library')).foods;
const months=[];for(let month=start.slice(0,7);month<=end.slice(0,7);){months.push(month);const d=new Date(month+'-15T00:00:00Z');d.setUTCMonth(d.getUTCMonth()+1);month=d.toISOString().slice(0,7);}
const summaries=await Promise.all(months.map(key=>read<{meals:{date:string;items:Intake[]}[];nutritionError:string}>('/api/nutrition/summary?type=monthly&key='+key)));
if(summaries.some(s=>s.nutritionError))throw Error('Nutrition snapshot source unavailable');
const dates=[...new Set(summaries.flatMap(s=>s.meals.map(m=>m.date)))].filter(day=>day>=start&&day<=end).sort();
const meals:Meal[]=[];for(let i=0;i<dates.length;i+=2){const batch=await Promise.all(dates.slice(i,i+2).map(day=>read<{meals:Meal[]}>('/api/meals?date='+day)));meals.push(...batch.flatMap(b=>b.meals));}
const items=[...new Map(summaries.flatMap(s=>s.meals.flatMap(m=>m.items)).map(i=>[i.id,i])).values()];
const plans=meals.filter(m=>notionDay(m.startAt)>=start&&notionDay(m.startAt)<=end).map(m=>planNutrition(m,foods,items.filter(i=>i.mealId.replaceAll('-','')===m.id.replaceAll('-',''))));
const counts={meals:plans.length,linkedMeals:new Set(items.filter(i=>plans.some(p=>p.mealId===i.mealId)).map(i=>i.mealId)).size,skipped:plans.filter(p=>p.state==='not_applicable').length,awaitingConfirmation:plans.filter(p=>p.state==='queued').length,ready:plans.filter(p=>p.state==='complete').length,partial:plans.filter(p=>p.state==='partial').length,needsReview:plans.filter(p=>p.state==='needs_review').length,create:plans.flatMap(p=>p.items).filter(i=>i.action==='create').length,update:plans.flatMap(p=>p.items).filter(i=>i.action==='update').length,existing:plans.flatMap(p=>p.items).filter(i=>i.action==='existing').length,hold:plans.flatMap(p=>p.items).filter(i=>i.action==='hold').length};
await writeFile(output,JSON.stringify({dryRun:true,persisted:false,start,end,counts,plans},null,2),{encoding:'utf8',mode:0o600});
console.log(JSON.stringify({dryRun:true,persisted:false,start,end,counts,output}));

}
main().catch(error=>{console.error(error instanceof Error?error.message:"Audit failed");process.exitCode=1;});
