import {HttpError} from './errors';
import {isDate} from './date';
export const quickMealTypes=['아침','점심','저녁','간식','야식'] as const;
export const quickConditions=['편안함','졸림','더부룩함','속쓰림','기타'] as const;
export type TimeFact={value:string|null;source:'user'|'capture_metadata'|'record_time'|'unknown';zone?:string};
export type QuickItem={id:string;name:string;portion:'all'|'fraction'|'little'|'none'|'unknown';basis:'personal_serving'|'ordered_portion'|'unknown';fraction:number|null;amount:number|null;unit:'g'|'mL'|null;accuracy:'확인값'|'추정값'|'미확인';foodId:string|null;note:string;groups?:string[];resolveFood?:boolean};
export type QuickDrink={id:string;kind:string;amount:number|null;accuracy:'확인값'|'추정값'|'미확인';at:TimeFact;note:string};
export type QuickFeeling={fullness:string|null;satisfaction:number|null;conditions:string[];memo:string;activity:'활동함'|'활동 안 함'|'미기록';activityKinds:string[];activityMinutes:number|null};
export type QuickPhoto={id:string;name:string;hash:string;type:string;size:number;state:'pending'|'attached'|'failed';uploadId?:string};
export type QuickRecord={id:string;mealId:string|null;revision:string;pendingRequestId?:string;mode:'draft'|'in_progress'|'finished'|'historical';mealType:string|null;start:TimeFact;end:TimeFact;memo:string;items:QuickItem[];broth:'all'|'some'|'none'|'not_applicable'|'unknown';feeling:QuickFeeling;drinks:QuickDrink[];photos:QuickPhoto[];deferred:string[];keptEstimated:string[];analysisState:'not_started'|'pending'|'partial'|'ready'|'failed'|'stale';updatedAt:string;shared:boolean};
export type QuickResult={record:QuickRecord;requestId:string;syncPending?:boolean;saveState:'saved'|'partial'|'unknown_outcome'|'conflict';storage:'server_draft'|'notion';parts:Record<string,'verified'|'failed'|'unknown_outcome'|'pending'>;warnings:string[]};
export const quickId=/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i;
export const unknownTime=():TimeFact=>({value:null,source:'unknown'});
export const emptyFeeling=():QuickFeeling=>({fullness:null,satisfaction:null,conditions:[],memo:'',activity:'미기록',activityKinds:[],activityMinutes:null});
export function newQuickRecord(id:string):QuickRecord{return {id,mealId:null,revision:'new',mode:'draft',mealType:null,start:unknownTime(),end:unknownTime(),memo:'',items:[],broth:'unknown',feeling:emptyFeeling(),drinks:[],photos:[],deferred:[],keptEstimated:[],analysisState:'not_started',updatedAt:'',shared:false};}
const invalid=(field:string):never=>{throw new HttpError(422,field+' 값을 확인해 주세요.');};
const object=(v:unknown):Record<string,unknown>=>{if(!v||typeof v!=='object'||Array.isArray(v))invalid('입력');return v as Record<string,unknown>;};
function str(v:unknown,field:string,max=2000){if(typeof v!=='string'||v.length>max)invalid(field);return v as string;}
function choice<T extends string>(v:unknown,values:readonly T[],field:string):T{if(!values.includes(v as T))invalid(field);return v as T;}
function positive(v:unknown,field:string,max=100000):number|null{if(v===null)return null;if(typeof v!=='number'||!Number.isFinite(v)||v<0||v>max)invalid(field);return v as number;}
function list(v:unknown,field:string,max=30){if(!Array.isArray(v)||v.length>max)invalid(field);return v as unknown[];}
function names(v:unknown,values:readonly string[],field:string){return [...new Set(list(v,field).map(x=>choice(x,values,field)))];}
export function validateQuickTime(v:unknown):TimeFact{
 const t=object(v),value=t.value,source=choice(t.source,['user','capture_metadata','record_time','unknown'],'시각 출처');
 if(value===null)return {value:null,source:'unknown'};
 const s=str(value,'시각',50);
 if(!isDate(s.slice(0,10)))invalid('날짜');
 if(s.length!==10){if(!/^\d{4}-\d{2}-\d{2}T(?:[01]\d|2[0-3]):[0-5]\d(?::[0-5]\d(?:\.\d{1,3})?)?(?:Z|[+-](?:0\d|1[0-4]):[0-5]\d)$/.test(s)||!Number.isFinite(Date.parse(s))||/[+-]14:(?!00)/.test(s))invalid('시간대가 포함된 시각');}
 if(source==='unknown')invalid('시각 출처');
 if(t.zone!==undefined){str(t.zone,'시간대',80);try{new Intl.DateTimeFormat('en',{timeZone:t.zone as string});}catch{invalid('시간대');}}
 return {value:s,source,...(t.zone?{zone:t.zone as string}:{})};
}
function mergeById<T extends {id:string}>(previous:T[],incoming:unknown,field:string,decode:(v:Record<string,unknown>)=>T):T[]{
 const entries=list(incoming,field),seen=new Set<string>(),next=[...previous];
 for(const raw of entries){const v=object(raw),id=str(v.id,field+' ID',40);if(!quickId.test(id)||seen.has(id))invalid(field+' ID');seen.add(id);const index=next.findIndex(x=>x.id===id);const item=decode({...next[index],...v});if(index<0)next.push(item);else next[index]=item;}
 return next;
}
export function validateQuickPatch(raw:unknown,base:QuickRecord):QuickRecord{
 const p=object(raw);if(p.intent!==undefined)choice(p.intent,['draft','commit','start','finish','analyze'],'저장 동작');const allowed=['requestId','expectedRevision','intent','mode','mealType','start','end','memo','items','broth','feeling','drinks','deferred','keptEstimated'];
 if(Object.keys(p).some(key=>!allowed.includes(key)))invalid('지원하지 않는 항목');
 const r:QuickRecord=structuredClone(base);
 if('mode'in p)r.mode=choice(p.mode,['draft','in_progress','finished','historical'],'진행 상태');
 if('mealType'in p)r.mealType=p.mealType===null?null:choice(p.mealType,quickMealTypes,'식사 구분');
 if('memo'in p){r.memo=str(p.memo,'메모',5000);if(r.memo.includes('[meal-note:quick'))invalid('메모의 예약된 관리 표식');}
 if('start'in p)r.start=validateQuickTime(p.start);
 if('end'in p)r.end=validateQuickTime(p.end);
 if(r.start.value&&r.end.value&&r.start.value.length>10&&r.end.value.length>10&&Date.parse(r.end.value)<Date.parse(r.start.value))invalid('시작보다 이른 종료');
 if(base.mode==='finished'&&p.intent==='finish'&&r.end.value!==base.end.value)throw new HttpError(409,'이미 종료된 식사입니다. 기존 종료 시각을 확인한 뒤 편집해 주세요.');
 if('broth'in p)r.broth=choice(p.broth,['all','some','none','not_applicable','unknown'],'국물');
 if('items'in p)r.items=mergeById(r.items,p.items,'메뉴',v=>{
  const item={id:v.id,name:v.name??'',portion:v.portion??'unknown',basis:v.basis??'unknown',fraction:v.fraction??null,amount:v.amount??null,unit:v.unit??null,accuracy:v.accuracy??'미확인',foodId:v.foodId??null,note:v.note??''};
  if(v.resolveFood!==undefined&&typeof v.resolveFood!=='boolean')invalid('식품 연결');
  const amount=positive(item.amount,'섭취량'),fraction=positive(item.fraction,'비율',1);
  if(item.foodId!==null&&!quickId.test(String(item.foodId)))invalid('식품 ID');
  if(amount!==null&&item.unit===null)invalid('섭취 단위');
  return {id:String(item.id),name:str(item.name,'메뉴명',200),portion:choice(item.portion,['all','fraction','little','none','unknown'],'섭취'),basis:choice(item.basis,['personal_serving','ordered_portion','unknown'],'섭취 기준'),fraction,amount,unit:item.unit===null?null:choice<'g'|'mL'>(item.unit,['g','mL'],'단위'),accuracy:amount===null?'미확인':choice(item.accuracy,['확인값','추정값','미확인'],'정확도'),foodId:item.foodId as string|null,note:str(item.note,'섭취 메모',1000),...(v.groups!==undefined?{groups:names(v.groups,['탄수화물','단백질','채소','과일','지방','기타'],'식품군')}:{}),...(v.resolveFood!==undefined?{resolveFood:v.resolveFood as boolean}:{})};
 });
 if('drinks'in p)r.drinks=mergeById(r.drinks,p.drinks,'음료',v=>({id:String(v.id),kind:choice(v.kind??'물',['물','탄산수','차','커피','두유·우유','주스·기타','주류','국물'],'음료 종류'),amount:positive(v.amount??null,'음료 용량'),accuracy:v.amount===null||v.amount===undefined?'미확인':choice(v.accuracy??'확인값',['확인값','추정값','미확인'],'음료 정확도'),at:validateQuickTime(v.at??unknownTime()),note:str(v.note??'','음료 메모',800)}));
 if('feeling'in p){const f={...r.feeling,...object(p.feeling)};r.feeling={fullness:f.fullness===null?null:choice(f.fullness,['부족','적당','배부름','과식 느낌'],'포만감'),satisfaction:positive(f.satisfaction,'만족도',5),conditions:names(f.conditions,quickConditions,'컨디션'),memo:str(f.memo,'컨디션 메모',1000),activity:choice(f.activity,['활동함','활동 안 함','미기록'],'활동 여부'),activityKinds:names(f.activityKinds,['산책','계단 오르기','스트레칭','집안일','운동','기타'],'활동 종류'),activityMinutes:positive(f.activityMinutes,'활동 시간',1440)};if(r.feeling.satisfaction!==null&&(!Number.isInteger(r.feeling.satisfaction)||r.feeling.satisfaction<1))invalid('만족도');if(r.feeling.activityMinutes!==null&&(!Number.isInteger(r.feeling.activityMinutes)||r.feeling.activityMinutes<1))invalid('활동 시간');if(r.feeling.activity!=='활동함'&&(r.feeling.activityKinds.length||r.feeling.activityMinutes!==null))invalid('활동 여부와 상세');}
 for(const field of ['deferred','keptEstimated'] as const)if(field in p)r[field]=list(p[field],field).map(x=>str(x,field,80));
 if(!r.memo.trim()&&!r.items.some(x=>x.name.trim())&&!r.photos.length&&r.mode!=='in_progress')invalid('사진 또는 메뉴·메모');
 if(r.items.some(x=>!x.name.trim()))invalid('빈 메뉴명');
 if(r.mode==='in_progress'&&(!r.start.value||r.start.value.length===10))invalid('식사 시작 시각');
 return r;
}
export function quickPending(r:QuickRecord){const fields:string[]=[];if(!r.start.value)fields.push('start');if(!r.mealType)fields.push('mealType');if(!r.items.length)fields.push('menu');if(r.items.some(x=>x.portion==='unknown'||x.basis==='unknown'))fields.push('consumption');if(r.photos.some(x=>x.state!=='attached'))fields.push('photo');if(r.analysisState==='failed'||r.analysisState==='stale')fields.push('analysis');return fields.map(field=>({field,state:r.deferred.includes(field)?'deferred':field==='consumption'&&r.keptEstimated.includes(field)&&r.items.some(x=>x.accuracy==='추정값'||x.portion==='little'||x.portion==='fraction')?'resolved':'open'}));}
export function repeatQuickRecord(source:QuickRecord,id:string){return {...newQuickRecord(id),items:source.items.map(item=>({...item,id:crypto.randomUUID(),portion:'unknown' as const,basis:'unknown' as const,fraction:null,amount:null,unit:null,accuracy:'미확인' as const,note:'',resolveFood:false})),memo:source.items.map(item=>item.name).join(', ')};}

export function stableQuick(value:unknown):string {return JSON.stringify(value,(_key,v)=>v&&typeof v==='object'&&!Array.isArray(v)?Object.fromEntries(Object.keys(v).sort().map(k=>[k,v[k]])):v);}
