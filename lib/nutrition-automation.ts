import {canonicalSourceKey} from './nutrition-integrity';
import {nutritionStateKey,intakeReceipt} from './nutrition-job-state';
import {timingSafeEqual,createHash} from 'node:crypto';
import {redis} from './auth';import {HttpError,json} from './errors';
import {NotionError,notion,projectMeals,mealSource,queryNotion,type Page} from './notion';
import {foodSource,foodFields,intakeSource,intakeFields,validateFoodSchema,projectFood,intakesFor,sharedMealsRange,canonicalId} from './food-store';
import {withReportLock,limitWrites,uuid} from './report-storage';import {isDate,notionDay,todayKst} from './date';
import {planNutrition,nutritionHash,mealNutritionVersion,type NutritionPlan} from './nutrition-planner';
import {nutrientNames,type Intake} from './nutrition-contracts';
export function authorizeNutritionAutomation(request:Request){
 const token=request.headers.get('authorization')?.match(/^Bearer ([A-Za-z0-9_-]{32,256})$/)?.[1]??'',expected=process.env.NUTRITION_AUTOMATION_TOKEN;
 const hash=(s:string)=>createHash('sha256').update(s).digest();
 if(!expected||!token||expected.length<32||!timingSafeEqual(hash(token),hash(expected)))throw new HttpError(401,'영양 분석 관리자 인증을 확인해 주세요.');
 if(new URL(request.url).protocol!=='https:')throw new HttpError(403,'HTTPS로 요청해 주세요.');
}
export async function nutritionMeal(id:string){
 if(!uuid.test(id))throw new HttpError(422,'식단 ID를 확인해 주세요.');
 const page=await notion<Page&{parent?:{data_source_id?:string};archived?:boolean;in_trash?:boolean}>('/pages/'+id);
 if(canonicalId(page.parent?.data_source_id??'')!==canonicalId(mealSource())||page.archived||page.in_trash||page.properties['공유 여부']?.checkbox!==true)throw new HttpError(404,'분석할 공유 식단을 찾을 수 없습니다.');
 const day=notionDay(page.properties['식사 시작']?.date?.start??'');const meal=projectMeals([page],day)[0];
 if(!meal)throw new HttpError(422,'식사 시작일을 확인해 주세요.');return meal;
}
async function references(){await Promise.all([validateFoodSchema(foodSource(),foodFields),validateFoodSchema(intakeSource(),intakeFields)]);return (await queryNotion(foodSource(),foodFields,undefined)).map(projectFood);}
const rich=(value:string)=>({rich_text:Array.from({length:Math.ceil(Array.from(value).length/1500)},(_,i)=>({type:'text',text:{content:Array.from(value).slice(i*1500,(i+1)*1500).join('')}}))});
type Job={plan:NutritionPlan;requestId:string;status:'queued'|'analyzing'|'complete'|'partial'|'needs_review'|'not_applicable'|'failed';operations:Record<string,'writing'|'done'>;error?:string;updatedAt:string;receipt?:string};
const jobKey=(mealId:string,requestId:string)=>'meal:nutrition:v1:job:'+canonicalId(mealId)+':'+requestId;
const activeKey=(mealId:string)=>'meal:nutrition:v1:active:'+canonicalId(mealId);
const parseJob=(value:string|null):Job|null=>{if(!value)return null;try{return JSON.parse(value);}catch{throw new HttpError(409,'저장된 영양 작업을 확인해 주세요.');}};
const saveJob=async(job:Job)=>{job.updatedAt=new Date().toISOString();await redis('SET',jobKey(job.plan.mealId,job.requestId),JSON.stringify(job),'EX',2592000);await redis('SET',nutritionStateKey(job.plan.mealId),JSON.stringify({status:job.status,mealVersion:job.plan.expectedMealVersion,updatedAt:job.updatedAt,error:job.error,receipt:job.receipt}),'EX',2592000);};
function expectedItem(item:NutritionPlan['items'][number],mealId:string):Intake{
 const snapshot={calculationVersion:'nutrition-v1',food:item.foodReference,amount:item.amount,unit:item.unit};
 return {id:item.before?.id??'',mealId,foodId:item.foodId,name:item.name,amount:item.amount,unit:item.unit,accuracy:item.accuracy,nutritionAccuracy:item.nutritionAccuracy,
  basis:item.basis+'\n산정 스냅샷 '+JSON.stringify(snapshot),key:item.key,groups:item.before?.groups??[],nutrition:item.nutrition!};
}
function sameIntake(a:Intake,b:Intake){return (!b.id||canonicalId(a.id)===canonicalId(b.id))&&canonicalId(a.mealId)===canonicalId(b.mealId)&&canonicalId(a.foodId??'')===canonicalId(b.foodId??'')&&a.name===b.name&&a.amount===b.amount&&a.unit===b.unit&&a.key===b.key&&a.accuracy===b.accuracy&&a.nutritionAccuracy===b.nutritionAccuracy&&a.basis===b.basis&&JSON.stringify([...a.groups].sort())===JSON.stringify([...b.groups].sort())&&nutrientNames.slice(0,6).every(name=>a.nutrition[name]===b.nutrition[name]);}
function properties(item:Intake){return {'섭취 항목':{title:[{type:'text',text:{content:item.name}}]},'관련 식단':{relation:[{id:item.mealId}]},'관련 식품':{relation:[{id:item.foodId}]},'원본 키':rich(item.key),'섭취량':{number:item.amount},'섭취 단위':{select:{name:item.unit}},'섭취 정확도':{select:{name:item.accuracy}},'영양 정확도':{select:{name:item.nutritionAccuracy}},'식품군':{multi_select:item.groups.map(name=>({name}))},'산정 근거':rich(item.basis),...Object.fromEntries(nutrientNames.slice(0,6).map(name=>[name,{number:item.nutrition[name]??null}]))};}
export async function applyNutritionPlan(plan:NutritionPlan,requestId:string,consumptionConfirmed=false){
 if(process.env.NUTRITION_AUTO_ENABLED!=='true')throw new HttpError(503,'자동 영양 저장이 비활성화되어 있습니다. dry-run 결과를 먼저 확인해 주세요.');
 if(typeof requestId!=='string'||!/^[A-Za-z0-9_-]{16,100}$/.test(requestId))throw new HttpError(422,'16~100자 영양 작업 ID를 지정해 주세요.');
 return withReportLock('nutrition-meal:'+canonicalId(plan.mealId),async guard=>{
  const saved=parseJob(await redis<string|null>('GET',jobKey(plan.mealId,requestId)));
  const job:Job=saved??{plan,requestId,status:'queued',operations:{},updatedAt:new Date().toISOString()};
  if(saved&&saved.plan.expectedMealVersion!==plan.expectedMealVersion)throw new HttpError(409,'식단이 변경되어 이전 작업을 적용하지 않습니다.');
  const active=await redis<string|null>('GET',activeKey(plan.mealId));if(active&&active!==requestId)throw new HttpError(409,'이 식단의 이전 저장 결과를 먼저 확인해 주세요.');
  if(saved&&['complete','partial','needs_review','not_applicable'].includes(saved.status))return {status:'unchanged',job:saved};
  // A retry uses the original exact plan; it must never replay an uncertain write.
  const currentMeal=await nutritionMeal(plan.mealId);
  if(mealNutritionVersion(currentMeal)!==job.plan.expectedMealVersion)throw new HttpError(409,'식단 버전이 변경되었습니다. 다시 dry-run 해 주세요.');
  if(job.plan.state==='not_applicable'){job.status='not_applicable';await saveJob(job);return {status:'not_applicable',job};}
  if(job.plan.state==='queued'){await saveJob(job);return {status:'awaiting_confirmation',job};}
  if(!consumptionConfirmed&&!currentMeal.endAt)throw new HttpError(409,'실제 섭취를 먼저 확정해 주세요.');
  const refs=await references();
  for(const item of job.plan.items){if(item.action==='hold'||!item.foodReference)continue;const food=refs.find(f=>canonicalId(f.id)===canonicalId(item.foodId!));if(!food||nutritionHash({id:food.id,basis:food.basis,unit:food.unit,accuracy:food.accuracy,source:food.source,checked:food.checked,nutrition:food.nutrition})!==nutritionHash(item.foodReference))throw new HttpError(409,'식품 기준이 변경되었습니다. 새 dry-run 결과를 확인해 주세요.');}
  if(!active&&!await redis('SET',activeKey(plan.mealId),requestId,'NX'))throw new HttpError(409,'다른 영양 작업을 처리 중입니다.');
  job.status='analyzing';await saveJob(job);
  try{
   for(const item of job.plan.items){
    if(item.action==='hold'||item.action==='existing')continue;
    await guard.ensure();
    await withReportLock('food-intake:'+canonicalSourceKey(item.key),async itemGuard=>{
    if(mealNutritionVersion(await nutritionMeal(plan.mealId))!==job.plan.expectedMealVersion)throw new HttpError(409,'처리 중 식단이 변경되었습니다.');
    const all=await intakesFor([plan.mealId]),matches=all.filter(row=>canonicalSourceKey(row.key)===canonicalSourceKey(item.key));
    if(matches.length>1)throw new HttpError(409,'중복 섭취 기록을 확인해 주세요.');
    const expected=expectedItem(item,plan.mealId);
    if(job.operations[item.key]){
     if(matches.length===1&&sameIntake(matches[0],expected)){job.operations[item.key]='done';await saveJob(job);return;}
     throw new HttpError(409,'이전 저장 결과가 불확실해 자동 재전송하지 않습니다. 같은 작업 ID로 재조회해 주세요.');
    }
    if(item.before?(matches.length!==1||nutritionHash(matches[0])!==nutritionHash(item.before)):matches.length>0)throw new HttpError(409,'기존 섭취 기록이 변경되었습니다. 새 dry-run으로 검토해 주세요.');
    job.operations[item.key]='writing';await saveJob(job);await itemGuard.ensure();
    try{if(item.before)await notion('/pages/'+item.before.id,'PATCH',{properties:properties(expected)});
    else await itemGuard.create('food-intake:'+canonicalSourceKey(item.key),()=>notion('/pages','POST',{parent:{type:'data_source_id',data_source_id:intakeSource()},properties:properties(expected)}));}catch(error){if(error instanceof NotionError&&[400,401,403,404,429].includes(error.upstreamStatus??0)){delete job.operations[item.key];await saveJob(job);}throw error;}
    const verified=(await intakesFor([plan.mealId])).filter(row=>canonicalSourceKey(row.key)===canonicalSourceKey(item.key));
    if(verified.length!==1||!sameIntake(verified[0],expected))throw new HttpError(503,'영양 저장 후 재조회 값이 일치하지 않습니다. 같은 작업 ID로 확인해 주세요.');
    job.operations[item.key]='done';await saveJob(job);
    });
   }
   job.receipt=intakeReceipt(await intakesFor([plan.mealId]));job.status=job.plan.state==='not_applicable'?'not_applicable':job.plan.state==='complete'?'complete':job.plan.state==='partial'?'partial':'needs_review';await saveJob(job);await redis('DEL',activeKey(plan.mealId));
   return {status:'processed',job};
  }catch(error){job.status='failed';job.error=error instanceof HttpError?error.message:'영양 저장 결과를 확인해 주세요.';await saveJob(job);throw error;}
 });
}
async function readBody(request:Request){
 if(request.headers.get('content-type')?.split(';')[0]!=='application/json')throw new HttpError(422,'JSON 형식으로 요청해 주세요.');
 const reader=request.body?.getReader();if(!reader)throw new HttpError(422,'JSON 요청을 확인해 주세요.');let raw='',size=0;const decoder=new TextDecoder();
 for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>40000){await reader.cancel();throw new HttpError(413,'요청 크기 제한을 초과했습니다.');}raw+=decoder.decode(part.value,{stream:true});}
 try{const body=JSON.parse(raw+decoder.decode());if(!body||typeof body!=='object'||Array.isArray(body))throw Error();return body;}catch{throw new HttpError(422,'JSON 요청을 확인해 주세요.');}
}
export async function nutritionAutomationApi(request:Request,path:string[]){
 try{
  authorizeNutritionAutomation(request);
  if(request.method!=='POST')return json({code:'METHOD_NOT_ALLOWED',error:'관리자 POST 요청만 지원합니다.'},405,{Allow:'POST'});
  const body=await readBody(request);
  const event=path.length===2&&path[1]==='events';
  if(event){if(!['consumption_confirmed','meal_changed'].includes(body.event))throw new HttpError(422,'섭취 확정 또는 식단 변경 이벤트를 지정해 주세요.');body.mode??='apply';if(body.event==='consumption_confirmed')body.consumptionConfirmed=true;}
  if(body.mode!=='dryRun'&&body.mode!=='apply')throw new HttpError(422,'mode를 dryRun 또는 apply로 지정해 주세요.');
  if(body.consumptionConfirmed!==undefined&&typeof body.consumptionConfirmed!=='boolean')throw new HttpError(422,'섭취 확정 값을 확인해 주세요.');
  if(event||path.length===4&&path[1]==='meals'&&path[3]==='analyze'){
   const meal=await nutritionMeal(event?body.mealId:path[2]);const [foods,existing]=await Promise.all([references(),intakesFor([meal.id])]);
   const plan=planNutrition(meal,foods,existing,body.consumptionConfirmed===true);
   if(body.mode==='dryRun')return json({dryRun:true,persisted:false,plan});
   await limitWrites('nutrition-auto',30,3600);
   const saved=/^[A-Za-z0-9_-]{16,100}$/.test(body.requestId??'')?parseJob(await redis<string|null>('GET',jobKey(meal.id,body.requestId))):null;
   if(!event&&(body.expectedMealVersion!==plan.expectedMealVersion||body.planFingerprint!==(saved?.plan.fingerprint??plan.fingerprint)))throw new HttpError(409,'dry-run의 식단 버전·계획 지문을 확인해 주세요.');
   return json(await applyNutritionPlan(saved?.plan??plan,body.requestId,body.consumptionConfirmed===true));
  }
  if(path.length===2&&path[1]==='backfill'){
   if(!isDate(body.start)||!isDate(body.end)||body.start>body.end||body.end>todayKst()||Date.parse(body.end)-Date.parse(body.start)>366*86400000||!Number.isInteger(body.limit??5)||(body.limit??5)<1||(body.limit??5)>10)throw new HttpError(422,'1년 이내 범위와 1~10개 배치 크기를 지정해 주세요.');
   const meals=(await sharedMealsRange(body.start,body.end)).sort((a,b)=>a.id.localeCompare(b.id)),offset=body.cursor?meals.findIndex(m=>m.id===body.cursor)+1:0;
   if(body.cursor&&!offset)throw new HttpError(422,'백필 커서를 확인해 주세요.');
   const batch=meals.slice(offset,offset+(body.limit??5)),[foods,existing]=await Promise.all([references(),intakesFor(batch.map(m=>m.id))]);
   const plans=batch.map(meal=>planNutrition(meal,foods,existing.filter(i=>i.mealId===meal.id)));
   if(body.mode==='dryRun')return json({dryRun:true,persisted:false,totalMeals:meals.length,nextCursor:offset+batch.length<meals.length?batch.at(-1)?.id:null,plans});
   if(!Array.isArray(body.plans)||body.plans.length!==plans.length||plans.length>3)throw new HttpError(422,'백필 적용은 dry-run의 계획을 최대 3개씩 지정해 주세요.');
   // Validate the entire reviewed batch before any Notion mutation.
   for(const plan of plans){const approved=body.plans.find((p:{mealId:string})=>p.mealId===plan.mealId);if(!approved||approved.planFingerprint!==plan.fingerprint||approved.expectedMealVersion!==plan.expectedMealVersion||typeof approved.requestId!=='string'||!/^[A-Za-z0-9_-]{16,100}$/.test(approved.requestId))throw new HttpError(409,'백필 dry-run 계획과 식단 버전을 다시 확인해 주세요.');}
   await limitWrites('nutrition-auto',30,3600);const results=[];
   for(const plan of plans){const approved=body.plans.find((p:{mealId:string})=>p.mealId===plan.mealId);results.push(await applyNutritionPlan(plan,approved.requestId));}
   return json({dryRun:false,results,nextCursor:offset+batch.length<meals.length?batch.at(-1)?.id:null});
  }
  throw new HttpError(404,'영양 자동화 경로를 확인해 주세요.');
 }catch(error){const status=error instanceof NotionError&&error.upstreamStatus===429?429:error instanceof HttpError?error.status:503;return json({code:'NUTRITION_AUTO_'+status,error:error instanceof HttpError?error.message:'영양 분석을 처리하지 못했습니다. 같은 작업 ID로 다시 확인해 주세요.',retryable:[429,502,503].includes(status)},status,status===429?{'Retry-After':'2'}:undefined);}
}
