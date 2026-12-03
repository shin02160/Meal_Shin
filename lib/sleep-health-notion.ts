import {required} from './errors';
import {NotionError,type Page} from './notion';
export class SleepNotionWait extends NotionError{constructor(status:number,public retryAfter:number){super(status);this.status=503;}}
const pause=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));
export async function sleepNotion<T>(path:string,method='GET',body?:unknown,ensure:()=>Promise<void>=async()=>{}) :Promise<T>{
 const safe=method==='GET'||path.includes('/query');
 for(let attempt=0;;attempt++){
  await ensure();let response:Response;
  try{response=await fetch('https://api.notion.com/v1'+path,{method,headers:{Authorization:'Bearer '+required('NOTION_TOKEN'),'Notion-Version':'2026-03-11','Content-Type':'application/json'},body:body===undefined?undefined:JSON.stringify(body),signal:AbortSignal.timeout(7000),redirect:'error',cache:'no-store'});}catch{if(!safe||attempt>=2)throw new NotionError();await pause(200*2**attempt+Math.floor(Math.random()*100));continue;}
  if(response.ok){try{return await response.json();}catch{throw new NotionError();}}
  const retryAfter=response.headers.get('retry-after');const delay=retryAfter===null?200*2**attempt+Math.floor(Math.random()*100):/^\d+(?:\.\d+)?$/.test(retryAfter)?Number(retryAfter)*1000:Math.max(0,Date.parse(retryAfter)-Date.now());
  const retry=attempt<2&&(response.status===429||safe&&response.status>=500);const status=response.status;await response.body?.cancel();
  if(!retry)throw new NotionError(status);if(!Number.isFinite(delay)||delay>10000)throw new SleepNotionWait(status,Number.isFinite(delay)?Math.ceil(delay/1000):60);await pause(delay);
 }
}
export async function querySleepPages(source:string,fields:Record<string,string>,ensure?:()=>Promise<void>){
 const query=new URLSearchParams();for(const name of Object.keys(fields))query.append('filter_properties',name);
 const pages:Page[]=[],seen=new Set<string>();let cursor:string|null=null;
 do{const result: {results:Page[];next_cursor:string|null;has_more?:boolean}=await sleepNotion('/data_sources/'+encodeURIComponent(source)+'/query?'+query,'POST',{page_size:100,start_cursor:cursor??undefined},ensure);
 if(!Array.isArray(result.results)||result.has_more&&!result.next_cursor||result.next_cursor&&seen.has(result.next_cursor))throw new NotionError();pages.push(...result.results);cursor=result.next_cursor;if(cursor)seen.add(cursor);
 }while(cursor);return pages;
}
