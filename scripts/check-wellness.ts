import {readWellness} from '../lib/wellness-overview';
import {isDate,todayKst} from '../lib/date';
async function main(){
 const date=process.argv[2]??todayKst();
 if(!isDate(date)||date<'1901-01-02'||date>todayKst())throw new Error('유효한 과거 또는 오늘 날짜를 입력해 주세요.');
 const result=await readWellness(date,date);
 const statuses=Object.fromEntries(Object.entries({...result.phase2,sleep:result.sleep,exercise:result.exercise,body:result.body,nutrition:result.nutrition,water:result.water}).filter(([,value])=>value&&typeof value==='object'&&'error' in value).map(([name,value])=>[name,(value as {error:string}).error||'조회 성공']));
 console.log(JSON.stringify({date,statuses,feelingCount:result.phase2.feelings.data?.rows.length??null,sleepCount:result.sleep.data?.rows.length??null,exerciseSourceLinked:result.exercise.data?.linked??false,bodySessions:result.body.data?.sessions.length??null},null,2));
 if(Object.values(statuses).some(value=>value!=='조회 성공'))process.exitCode=1;
}
main().catch(error=>{console.error(error instanceof Error?error.message:'조회 실패');process.exitCode=1;});

