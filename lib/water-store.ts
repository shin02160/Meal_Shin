import {isQuickPrivate} from './quick-record-privacy';
import { dateBounds, isDate, timestamp } from './date';
import { HttpError } from './errors';
import { mealsFor, notion, queryNotion, text, type Page } from './notion';
import { uuid } from './report-storage';
import { waterAccuracies, waterKinds, type WaterInput, type WaterRecord } from './water-contracts';
import { waterDay } from './water-summary';

export const waterSource = () => process.env.NOTION_WATER_LOG_DATA_SOURCE_ID || '4276d8c5-8de1-8153-b32a-000bbc11574b';
export const waterFields = {
  '기록명':'title','섭취 일시':'date','음료 종류':'select','섭취량(mL)':'number',
  '기록 정확도':'select','목표 집계 여부':'checkbox','관련 식단':'relation','메모':'rich_text',
};
function hasKnownWaterKind(page:Page) {
  const kind=page.properties['음료 종류']?.select?.name;
  return waterKinds.some(value=>value===kind);
}
export function decodeWater(page:Page):WaterRecord {
  const p=page.properties;
  const amount=p['섭취량(mL)']?.number;
  const kind=p['음료 종류']?.select?.name as WaterRecord['kind'];
  const accuracy=p['기록 정확도']?.select?.name as WaterRecord['accuracy'];
  if(p['관련 식단']?.has_more) throw new HttpError(409,'수분 기록의 식단 연결을 모두 확인할 수 없습니다.');
  if(!hasKnownWaterKind(page)) throw new HttpError(409,'수분 기록의 음료 종류를 확인해 주세요.');
  return {
    id:page.id,revision:page.last_edited_time ?? '',title:text(p['기록명']?.title),
    at:p['섭취 일시']?.date?.start ?? '',kind,
    amount:typeof amount==='number' && Number.isFinite(amount) && amount>=0 ? amount : null,
    accuracy:waterAccuracies.includes(accuracy) ? accuracy : '미확인',
    include:p['목표 집계 여부']?.checkbox===true,
    mealIds:p['관련 식단']?.relation?.map(row=>row.id) ?? [],memo:text(p['메모']?.rich_text),
  };
}
export function validateWaterDay(day:unknown):string {
  if(typeof day!=='string' || !isDate(day) || day==='9999-12-31') throw new HttpError(400,'수분 기록 날짜를 확인해 주세요.');
  return day;
}
export async function readWaterRange(start:string,until:string) {
  const rows=await queryNotion(waterSource(),waterFields,{and:[
    {property:'섭취 일시',date:{on_or_after:start+'T00:00:00+09:00'}},
    {property:'섭취 일시',date:{before:until+'T00:00:00+09:00'}},
  ]});
  const records=rows.filter(page=>!isQuickPrivate(text(page.properties['메모']?.rich_text)))
    .filter(page=>hasKnownWaterKind(page) && Number.isFinite(timestamp(page.properties['섭취 일시']?.date?.start)))
    .map(decodeWater).filter(row=>waterDay(row.at)>=start && waterDay(row.at)<until);
  const shared=new Map<string,Promise<Set<string>>>();
  const visible=await Promise.all(records.map(async row=>{
    if(!row.mealIds.length) return row;
    const day=waterDay(row.at);
    if(!shared.has(day)) shared.set(day,mealsFor(day).then(rows=>new Set(rows.map(row=>row.id))));
    const ids=await shared.get(day)!;
    return row.mealIds.every(id=>ids.has(id)) ? row : null;
  }));
  return visible.filter((row):row is WaterRecord=>row!==null).sort((a,b)=>timestamp(a.at)-timestamp(b.at) || a.id.localeCompare(b.id));
}
export async function readWaterDay(day:string) {
  const [,until]=dateBounds(day);
  return readWaterRange(day,until.slice(0,10));
}
export async function waterPage(id:string) {
  if(!uuid.test(id)) throw new HttpError(404,'수분 기록을 찾을 수 없습니다.');
  const page=await notion<Page & {parent?:{data_source_id?:string};archived?:boolean;in_trash?:boolean}>('/pages/'+id);
  if(page.parent?.data_source_id!==waterSource()) throw new HttpError(404,'수분 기록을 찾을 수 없습니다.');
  return page;
}
export async function ownedWater(id:string) {
  const page=await waterPage(id);
  if(page.archived || page.in_trash) throw new HttpError(404,'수분 기록을 찾을 수 없습니다.');
  const record=decodeWater(page);
  const visible=await readWaterDay(waterDay(record.at));
  if(!visible.some(row=>row.id===id)) throw new HttpError(404,'공개 가능한 수분 기록을 찾을 수 없습니다.');
  return record;
}
export function validateWaterInput(body:Record<string,unknown>,privateOwner=false):WaterInput {
  const {at,kind,accuracy,amount,include,memo=''}=body;
  if(!privateOwner&&typeof memo==='string'&&memo.includes('[meal-note:quick'))throw new HttpError(400,'앱 관리 표식은 수분 메모에 직접 입력할 수 없습니다.');
  if(typeof at!=='string' || !isDate(at.slice(0,10)) || !Number.isFinite(timestamp(at))) throw new HttpError(400,'섭취 시각을 확인해 주세요.');
  validateWaterDay(waterDay(at));
  if(!waterKinds.includes(kind as never) || !waterAccuracies.includes(accuracy as never)) throw new HttpError(400,'음료 종류와 기록 정확도를 확인해 주세요.');
  if(amount!==null && (typeof amount!=='number' || !Number.isFinite(amount) || amount<0 || amount>Number.MAX_SAFE_INTEGER)) {
    throw new HttpError(400,'섭취량을 0 이상의 숫자 또는 미확인으로 입력해 주세요.');
  }
  if((accuracy==='미확인')!==(amount===null)) throw new HttpError(400,'미확인 용량은 빈값으로 유지해 주세요.');
  if(typeof include!=='boolean' || typeof memo!=='string' || memo.length>1200) throw new HttpError(400,'집계 여부와 메모를 확인해 주세요.');
  const mealIds=body.mealIds ?? [];
  if(!Array.isArray(mealIds) || mealIds.length>20 || !mealIds.every(id=>typeof id==='string' && uuid.test(id))) {
    throw new HttpError(400,'관련 식단을 확인해 주세요.');
  }
  return {at,kind:kind as WaterRecord['kind'],accuracy:accuracy as WaterRecord['accuracy'],
    amount:amount===null ? null : Math.round((amount as number)*10)/10,
    include:kind==='주류' || kind==='국물' ? false : include,memo:memo.trim(),mealIds:[...new Set(mealIds)]};
}
export async function validateWaterMeals(input:WaterInput) {
  if(!input.mealIds.length) return;
  const shared=new Set((await mealsFor(waterDay(input.at))).map(row=>row.id));
  if(input.mealIds.some(id=>!shared.has(id))) throw new HttpError(400,'섭취 날짜의 공유된 식단만 연결할 수 있습니다.');
}
const rich = (content:string) => ({rich_text:content ? [{type:'text',text:{content}}] : []});
export function waterProperties(input:WaterInput) {
  return {
    '기록명':{title:[{type:'text',text:{content:waterDay(input.at)+' · '+input.kind}}]},
    '섭취 일시':{date:{start:input.at}},'음료 종류':{select:{name:input.kind}},
    '섭취량(mL)':{number:input.amount},'기록 정확도':{select:{name:input.accuracy}},
    '목표 집계 여부':{checkbox:input.include},'관련 식단':{relation:input.mealIds.map(id=>({id}))},'메모':rich(input.memo),
  };
}
