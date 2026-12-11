import {exactFoodMatches} from './nutrition-analysis';
import {quickPhotoCandidates} from './quick-record-photo-ai';
import {queryNotion} from './notion';
import {foodSource,foodFields,projectFood} from './food-store';
import {readQuickWater,saveQuickWater} from './quick-record-water';
import {HttpError,json} from './errors';
import {isDate,todayKst} from './date';
import {quickEnabled,quickWriteReady,quickWaterWriteReady,requireQuickEnabled,requireQuickOwner,quickLogin,quickLogout} from './quick-record-access';
import {ensureQuickDraft,quickList,quickLoad,quickRepository,reconcileQuickJob,quickSaveDraft,quickPage,quickNutrition} from './quick-record-store';
import {quickId,quickPending,repeatQuickRecord} from './quick-record-contracts';
import {saveQuickRecord} from './quick-record-service';
import {parseQuickText} from './quick-record-input';
import {quickPhotoLimit,uploadQuickPhoto} from './quick-record-photos';
import {imageUrl,mealSource} from './notion';
import {limitWrites} from './report-storage';
async function bounded(request:Request,limit:number){const reader=request.body?.getReader();if(!reader)throw new HttpError(400,'입력 내용이 없습니다.');const chunks:Uint8Array[]=[],lengths:number[]=[];let size=0;for(;;){const part=await reader.read();if(part.done)break;size+=part.value.byteLength;if(size>limit){await reader.cancel();throw new HttpError(413,'입력 크기를 확인해 주세요.');}chunks.push(part.value);lengths.push(part.value.byteLength);}const all=new Uint8Array(size);let at=0;chunks.forEach((chunk,i)=>{all.set(chunk,at);at+=lengths[i];});return all;}
async function body(request:Request){if(!request.headers.get('content-type')?.startsWith('application/json'))throw new HttpError(415,'JSON 입력을 사용해 주세요.');try{const value=JSON.parse(new TextDecoder().decode(await bounded(request,65000)));if(!value||typeof value!=='object'||Array.isArray(value))throw new Error();return value as Record<string,unknown>;}catch(e){if(e instanceof HttpError)throw e;throw new HttpError(400,'입력 내용을 확인해 주세요.');}}
export async function quickRecordApi(request:Request,path:string[]){
 const [,area,id,action]=path;
 if(area==='session'&&request.method==='GET'){
  if(!quickEnabled())return json({enabled:false,authenticated:false});
  try{const owner=await requireQuickOwner(request);return json({enabled:true,authenticated:true,csrf:owner.csrf,subject:owner.subject,writeReady:quickWriteReady(),waterWriteReady:quickWaterWriteReady(),photoAIEnabled:process.env.MEAL_QUICK_RECORD_PHOTO_AI_ENABLED==='true'});}catch(e){if(e instanceof HttpError&&e.status===401)return json({enabled:true,authenticated:false});throw e;}
 }
 requireQuickEnabled();
 if(area==='session'&&request.method==='POST'){const value=await body(request),login=await quickLogin(request,value.password);return json({authenticated:true,csrf:login.csrf},200,{'Set-Cookie':login.cookie});}
 if(area==='session'&&request.method==='DELETE')return json({ok:true},200,{'Set-Cookie':await quickLogout(request)});
 const privateWaterWrite=area==='water'&&path.length===2&&request.method==='POST';
 await requireQuickOwner(request,request.method==='GET'?false:privateWaterWrite?'private-water':'all');
 if(request.method!=='GET')await limitWrites('quick-record',30,60);
 if(area==='library'&&request.method==='GET'){const search=new URL(request.url).searchParams.get('search');if(search!==null&&(!search.trim()||search.length>200))throw new HttpError(422,'메뉴명을 확인해 주세요.');const pages=await queryNotion(foodSource(),foodFields,search!==null?undefined:{property:'자주 먹는 메뉴',checkbox:{equals:true}});const foods=pages.map(projectFood);return json({foods:(search!==null?exactFoodMatches(search,foods):foods).map(({id,name,brand,basis,unit})=>({id,name,brand,basis,unit}))});}
 if(area==='water'&&path.length===2){if(privateWaterWrite)return json(await saveQuickWater(await body(request)));if(request.method==='GET'){const day=new URL(request.url).searchParams.get('date')||todayKst();if(!isDate(day))throw new HttpError(422,'날짜를 확인해 주세요.');return json({records:await readQuickWater(day)});}}
 if(area==='meals'&&!id&&request.method==='GET'){const day=new URL(request.url).searchParams.get('date')||todayKst();if(!isDate(day))throw new HttpError(422,'날짜를 확인해 주세요.');return json({records:await quickList(day),date:day});}
 if(area==='pending'&&request.method==='GET'){const day=new URL(request.url).searchParams.get('date')||todayKst();if(!isDate(day))throw new HttpError(422,'날짜를 확인해 주세요.');const records=await quickList(day);const groups=records.map(record=>({record,pending:quickPending(record)})).filter(x=>x.pending.some(p=>p.state!=='resolved'));return json({groups,mealCount:groups.length,fieldCount:groups.reduce((sum,g)=>sum+g.pending.length,0)});}
 if(area==='operations'&&id&&quickId.test(id)){
  if(action==='reconcile'&&request.method==='POST')return json(await reconcileQuickJob(id));
  if(request.method==='GET'){const job=await quickRepository().job(id);if(!job)throw new HttpError(404,'작업을 찾을 수 없습니다.');return json({requestId:id,recordId:job.recordId,saveState:job.result?.saveState||'unknown_outcome',parts:job.result?.parts||{},warnings:job.result?.warnings||[],retry:job.input?{url:'meals/'+job.recordId,body:job.input}:null});}
 }
 if(area==='photo-candidates'&&request.method==='POST'){await limitWrites('quick-photo-candidates',20,86400);const bytes=await bounded(request,quickPhotoLimit+65536);const form=await new Request('http://localhost',{method:'POST',headers:{'content-type':request.headers.get('content-type')||''},body:bytes}).formData();const file=form.get('file');if(!(file instanceof File))throw new HttpError(422,'식사 사진을 선택해 주세요.');return json(await quickPhotoCandidates(new Uint8Array(await file.arrayBuffer()),file.type,form.get('consent')==='yes',String(form.get('kind')||'')));}
 if(area==='photos'&&request.method==='POST'){
  const url=new URL(request.url),draftId=url.searchParams.get('draftId')||'',photoId=url.searchParams.get('photoId')||'';const bytes=await bounded(request,quickPhotoLimit+65536);const form=await new Request('http://localhost',{method:'POST',headers:{'content-type':request.headers.get('content-type')||''},body:bytes}).formData();const file=form.get('file');if(!(file instanceof File))throw new HttpError(422,'원본 사진을 선택해 주세요.');return json(await uploadQuickPhoto(draftId,photoId,file,url.searchParams.get('register')==='true'));
 }
 if(area==='meals'&&id==='drafts'&&request.method==='POST'){const value=await body(request),draftId=value.draftId;if(typeof draftId!=='string'||!quickId.test(draftId))throw new HttpError(422,'초안 ID를 확인해 주세요.');const input={...value};delete input.draftId;await ensureQuickDraft(draftId);return json(await saveQuickRecord(quickRepository(),draftId,input));}
 if(area==='meals'&&id&&quickId.test(id)){
  if(action==='nutrition'&&request.method==='GET')return json(await quickNutrition(id));
  if(action==='analyze'&&request.method==='POST'){const value=await body(request);return json(await saveQuickRecord(quickRepository(true),id,{...value,intent:'analyze'}));}
  if(!action&&request.method==='GET')return json({record:await quickLoad(id)});
  if(!action&&request.method==='PATCH')return json(await saveQuickRecord(quickRepository(),id,await body(request)));
  if(action==='parse'&&request.method==='POST'){const value=await body(request);if(typeof value.text!=='string'||value.text.length>3000)throw new HttpError(422,'간단 메모를 확인해 주세요.');return json(parseQuickText(value.text,await quickLoad(id)));}
  if(action==='repeat'&&request.method==='POST'){const value=await body(request),draftId=value.draftId;if(typeof draftId!=='string'||!quickId.test(draftId))throw new HttpError(422,'새 초안 ID를 확인해 주세요.');await ensureQuickDraft(draftId);const existing=await quickLoad(draftId);if(existing.updatedAt)return json({record:existing});return json({record:await quickSaveDraft(repeatQuickRecord(await quickLoad(id),draftId))});}
  if(action==='media'&&path[4]&&request.method==='GET'){
   const record=await quickLoad(id);if(!record.mealId||!/^\d{1,3}$/.test(path[4]))throw new HttpError(404,'사진을 찾을 수 없습니다.');const page=await quickPage(record.mealId,mealSource()),url=imageUrl(page.properties['식단 사진']?.files?.[Number(path[4])]);if(!url)throw new HttpError(404,'사진을 찾을 수 없습니다.');const response=await fetch(url,{redirect:'error',cache:'no-store',signal:AbortSignal.timeout(10000)});if(!response.ok||!/^image\/(jpeg|png|webp)$/.test(response.headers.get('content-type')?.split(';')[0]||''))throw new HttpError(502,'사진을 불러올 수 없습니다.');return new Response(response.body,{headers:{'Content-Type':response.headers.get('content-type')!,'Cache-Control':'private, no-store','Cross-Origin-Resource-Policy':'same-origin','X-Content-Type-Options':'nosniff'}});
  }
 }
 throw new HttpError(404,'기록 요청을 찾을 수 없습니다.');
}
