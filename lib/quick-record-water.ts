import {digest,redis} from './auth';
import {HttpError} from './errors';
import {notion,queryNotion,text,type Page} from './notion';
import {waterFields,waterSource,decodeWater,validateWaterInput,waterProperties} from './water-store';
import {dateBounds} from './date';
import {quickPrivateMarker,stripQuickMetadata} from './quick-record-privacy';
import {quickId} from './quick-record-contracts';
import {withReportLock} from './report-storage';
import {quickPage,quickSchema,quickCompare} from './quick-record-store';
export async function readQuickWater(day:string){const [start,end]=dateBounds(day);const pages=await queryNotion(waterSource(),waterFields,{and:[{property:'섭취 일시',date:{on_or_after:start}},{property:'섭취 일시',date:{before:end}}]});return pages.map(decodeWater).map(record=>({...record,memo:stripQuickMetadata(record.memo).replace(/\[meal-note:quick-private:v1\][^\n]*\n?/g,'')}));}
export async function saveQuickWater(raw:Record<string,unknown>){if(typeof raw.requestId!=='string'||!quickId.test(raw.requestId))throw new HttpError(422,'수분 요청 ID를 확인해 주세요.');const requestId=raw.requestId,marker=quickPrivateMarker+' request:'+requestId;const input=validateWaterInput({...raw,mealIds:[],memo:marker+'\n'+(typeof raw.memo==='string'?raw.memo:'')},true);const properties=waterProperties(input),hash=digest(JSON.stringify(input)),key='meal:quick:v1:water:'+requestId;
 return withReportLock('quick-water:'+requestId,async guard=>{const stored=await redis<string|null>('GET',key);const job:{hash:string;state:string;pageId?:string}=stored?JSON.parse(stored):{hash,state:'new'};if(job.hash!==hash)throw new HttpError(409,'같은 요청 ID에 다른 음료를 저장할 수 없습니다.');if(job.state==='verified'){const page=await quickPage(job.pageId!,waterSource());if(!Object.entries(properties).every(([name,value])=>quickCompare(page.properties[name],value)))throw new HttpError(409,'저장 후 원본이 변경되었습니다. 같은 수분을 다시 생성하지 않습니다.');const record=decodeWater(page);return {record:{...record,memo:record.memo.replace(marker+'\n','')},saved:true};}
  await quickSchema(waterSource(),properties);
  if(job.state!=='new'&&!job.pageId){const matches=await queryNotion(waterSource(),waterFields,{property:'메모',rich_text:{contains:marker}},2);if(matches.length!==1)throw new HttpError(409,'수분 생성 결과 확인이 필요합니다. 같은 요청을 새 ID로 보내지 마세요.');job.pageId=matches[0].id;}
  if(!job.pageId){job.state='writing';await redis('SET',key,JSON.stringify(job));await guard.ensure();try{const page=await guard.create('quick-water:'+requestId,()=>notion<Page>('/pages','POST',{parent:{type:'data_source_id',data_source_id:waterSource()},properties}));if(!page.id)throw new Error();job.pageId=page.id;await redis('SET',key,JSON.stringify(job));}catch{job.state='unknown_outcome';await redis('SET',key,JSON.stringify(job));throw new HttpError(503,'수분 저장 결과를 확인 중입니다. 같은 요청으로 다시 확인해 주세요.');}}
  const page=await quickPage(job.pageId,waterSource());if(!Object.entries(properties).every(([name,value])=>quickCompare(page.properties[name],value)))throw new HttpError(409,'실제 수분 저장 값이 다릅니다. 원본을 확인해 주세요.');job.state='verified';await redis('SET',key,JSON.stringify(job));const record=decodeWater(page);return {saved:true,record:{...record,memo:text(page.properties['메모']?.rich_text).replace(marker+'\n','')}};
 });
}
