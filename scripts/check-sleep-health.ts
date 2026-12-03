import {wellnessSchema,sleepSource} from '../lib/wellness-store';
import {allSleepFields,measuredFromPage} from '../lib/sleep-health-properties';
import {querySleepPages} from '../lib/sleep-health-notion';
async function main(){
 await wellnessSchema(sleepSource(),allSleepFields);
 const rows=await querySleepPages(sleepSource(),allSleepFields);
 console.log(JSON.stringify({schemaFields:Object.keys(allSleepFields).length,activeRecords:rows.length,validMeasured:rows.filter(r=>measuredFromPage(r)!==null).length,readOnly:true}));
}
main().catch(()=>{console.error('Sleep Log 읽기 전용 점검 실패. 서버 환경변수와 연결 권한을 확인해 주세요.');process.exitCode=1;});
