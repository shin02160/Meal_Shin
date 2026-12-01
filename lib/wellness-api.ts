import {isDate,todayKst} from './date';
import {HttpError,json} from './errors';
import {periodFor} from './period';
import {requireWellnessOwner,unlockWellness} from './wellness-access';
import {readPhase2,readCaffeine,section} from './wellness-store';
import {readWellness,readSleep} from './wellness-overview';
export function wellnessRange(request:Request) {
 const query=new URL(request.url).searchParams,date=query.get('date');
 if(date!==null){if(!isDate(date)||date<'1901-01-02'||date>todayKst())throw new HttpError(400,'조회 날짜를 확인해 주세요.');return {start:date,end:date};}
 const p=periodFor(query.get('type'),query.get('key'));if(p.start>todayKst())throw new HttpError(400,'아직 기록할 수 없는 미래 기간입니다.');return {start:p.start,end:p.end>todayKst()?todayKst():p.end};
}
export async function wellnessApi(request:Request,path:string[],body:()=>Promise<Record<string,unknown>>) {
 if(path.length===2&&path[1]==='unlock'&&request.method==='POST'){await unlockWellness(request,(await body()).password);return json({ok:true});}
 if(path.length===2&&path[1]==='caffeine'){
  if(request.method!=='GET')return json({error:'카페인 기록은 조회만 가능합니다.'},405,{Allow:'GET'});
  const {start,end}=wellnessRange(request);
  return json({start,end,feelings:{data:null,error:'',fetchedAt:new Date().toISOString()},caffeine:await section(()=>readCaffeine(start,end))});
 }
 if(path.length===2&&['phase2','sleep'].includes(path[1])){
  if(request.method!=='GET')return json({error:'건강 기록은 조회만 가능합니다.'},405,{Allow:'GET'});
  const {start,end}=wellnessRange(request);
  return json(path[1]==='sleep'?await section(()=>readSleep(start,end)):await readPhase2(start,end));
 }
 await requireWellnessOwner(request);
 if(request.method!=='GET')return json({error:'Wellness 기록은 조회만 가능합니다.'},405,{Allow:'GET'});
 if(path.length===2&&path[1]==='overview'){const {start,end}=wellnessRange(request);return json(await readWellness(start,end));}
 throw new HttpError(404,'요청한 페이지를 찾을 수 없습니다.');
}
