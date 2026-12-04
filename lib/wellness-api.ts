import {readDailyAI} from './daily-ai-store';
import {readWellnessSummary} from './wellness-summary';
import {isDate,todayKst,shiftDate} from './date';
import {HttpError,json} from './errors';
import {periodFor} from './period';
import {readPhase2,readCaffeine,section} from './wellness-store';
import {readWellness,readSleep} from './wellness-overview';
export function wellnessRange(request:Request) {
 const query=new URL(request.url).searchParams,date=query.get('date');
 if(date!==null){if(!isDate(date)||date<'1901-01-02'||date>todayKst())throw new HttpError(400,'조회 날짜를 확인해 주세요.');return {start:date,end:date};}
 const p=periodFor(query.get('type'),query.get('key'));if(p.start>todayKst())throw new HttpError(400,'아직 기록할 수 없는 미래 기간입니다.');return {start:p.start,end:p.end>todayKst()?todayKst():p.end};
}
export async function wellnessApi(request:Request,path:string[]) {
 if(path.length===2&&path[1]==='unlock')return json({error:'본인 확인 없이 조회할 수 있습니다.'},405,{Allow:'GET'});
 if(path.length===2&&path[1]==='caffeine'){
  if(request.method!=='GET')return json({error:'카페인 기록은 조회만 가능합니다.'},405,{Allow:'GET'});
  const {start,end}=wellnessRange(request);
  return json({start,end,feelings:{data:null,error:'',fetchedAt:new Date().toISOString()},caffeine:await section(()=>readCaffeine(start,end))});
 }
 if(path.length===2&&['phase2','sleep','summary'].includes(path[1])){
  if(request.method!=='GET')return json({error:'건강 기록은 조회만 가능합니다.'},405,{Allow:'GET'});
  const {start,end}=wellnessRange(request);
  if(path[1]==='summary')return json(await readWellnessSummary(start,end));
  const lookback=new URL(request.url).searchParams.get('lookback');
  if(path[1]==='sleep'&&lookback!==null&&lookback!=='7')throw new HttpError(400,'수면 비교 기간을 확인해 주세요.');
  return json(path[1]==='sleep'?await section(()=>readSleep(lookback==='7'?shiftDate(end,-6):start,end)):await readPhase2(start,end));
 }
 if(path.length===2&&path[1]==='daily-ai-review'&&request.method!=='GET')return json({error:'AI 하루 총평은 Notion 저장본 조회만 가능합니다.'},405,{Allow:'GET'});
 if(path.length===2&&path[1]==='daily-ai-review'){
  const {start,end}=wellnessRange(request);
  if(start!==end)throw new HttpError(400,'하루를 선택해 주세요.');
  return json(await readDailyAI(start));
 }
 if(request.method!=='GET')return json({error:'Wellness 기록은 조회만 가능합니다.'},405,{Allow:'GET'});
 if(path.length===2&&path[1]==='overview'){const {start,end}=wellnessRange(request);return json(await readWellness(start,end));}
 throw new HttpError(404,'요청한 페이지를 찾을 수 없습니다.');
}
