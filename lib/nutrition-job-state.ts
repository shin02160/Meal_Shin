import {redis} from './auth';
import type {Meal} from './contracts';import type {Intake} from './nutrition-contracts';
import {mealNutritionVersion,nutritionHash} from './nutrition-planner';
const canonical=(s:string)=>s.replaceAll('-','').toLowerCase();
export const nutritionStateKey=(mealId:string)=>'meal:nutrition:v1:state:'+canonical(mealId);
export const intakeReceipt=(items:Intake[])=>nutritionHash([...items].sort((a,b)=>a.key.localeCompare(b.key)).map(item=>({...item,id:canonical(item.id)})));
export type NutritionJobState={status:string;mealVersion:string;updatedAt:string;error?:string;receipt?:string};
export async function nutritionJobStates(meals:Meal[],items:Intake[]):Promise<Map<string,NutritionJobState>>{
 const states=new Map<string,NutritionJobState>();if(!meals.length||!process.env.AUTH_STORE_URL)return states;
 try{const values=await redis<(string|null)[]>('MGET',...meals.map(m=>nutritionStateKey(m.id)));if(!Array.isArray(values))return states;
  values.forEach((value,index)=>{if(!value)return;const state=JSON.parse(value) as NutritionJobState,meal=meals[index];
   if(state.mealVersion!==mealNutritionVersion(meal))state.status='stale';
   else if(state.status==='complete'&&state.receipt!==intakeReceipt(items.filter(i=>canonical(i.mealId)===canonical(meal.id))))state.status='stale';
   states.set(meal.id,state);
  });
 }catch{/* Notion snapshots remain readable if the optional job status store is unavailable. */}
 return states;
}
