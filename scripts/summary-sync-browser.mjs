// Offline sample-only UI checks: no production requests or Notion writes.
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {mkdir,readFile,writeFile} from 'node:fs/promises';
import {join} from 'node:path';
const require=createRequire(import.meta.url);
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core');
const root=process.cwd(),out=process.env.QA_EVIDENCE_DIR||'/workspace/scratch/summary-sync-evidence';await mkdir(out,{recursive:true});
const bundle=await build({stdin:{contents:`import React,{useState} from 'react';import {createRoot} from 'react-dom/client';import {GoalProgressCard} from './app/review/[view]/progress-screen';import {DiaryShell} from './app/review/diary-shell';import {DiaryNav} from './app/review/diary-ui';import {ReviewHeader} from './app/review/review-header';function Sample(){const [refresh,setRefresh]=useState(0);return <DiaryShell className="diary-app editorial-app" header={<ReviewHeader/>} navigation={<DiaryNav active="goals" date="2026-11-29"/>}><p>격리 QA 샘플 · 운영 데이터 아님</p><h1>샘플 개선 목표</h1><GoalProgressCard goal={{...window.sampleGoal,evaluatedAt:window.summarySynced?'2026-11-29':''}} today="2026-11-30" initialDay="2026-11-29" onSaved={()=>setRefresh(refresh+1)}/></DiaryShell>}createRoot(document.getElementById('root')).render(<Sample/>);`,loader:'tsx',resolveDir:root},bundle:true,write:false,platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'local-link',setup(b){b.onResolve({filter:/^next\/link$/},()=>({path:'link',namespace:'offline'}));b.onLoad({filter:/.*/,namespace:'offline'},()=>({contents:`import React from 'react';export default function Link({children,...props}){return React.createElement('a',props,children)}`,loader:'js',resolveDir:root}));}}]});
const css=(await Promise.all(['app/styles.css','app/review/diary.css','app/review/phase2.css'].map(p=>readFile(join(root,p),'utf8')))).join('\n');
const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox']}),results=[];
try{
for(const width of [320,390,1440])for(const scenario of ['pending','protected','instructor']){
 const page=await browser.newPage({viewport:{width,height:950}}),errors=[];page.on('pageerror',e=>errors.push(e.message));page.on('dialog',dialog=>dialog.accept());
 await page.route('**/*',async route=>{
  const path=new URL(route.request().url()).pathname;
  if(route.request().resourceType()==='font'&&/^\/fonts\/[A-Za-z0-9-]+\.(ttf|woff2)$/.test(path))return route.fulfill({body:await readFile(join(root,'public',path)),contentType:path.endsWith('.ttf')?'font/ttf':'font/woff2'});
  if(route.request().resourceType()!=='document')return route.abort();
  const setup=`window.summarySynced=false;window.actions=[];window.sampleGoal={id:'sample-goal',key:'SAMPLE',title:'샘플 목표',kind:'기타',criteria:'시작·종료 시각 기록',status:'진행중',approved:false,reportId:'',source:'',proposedAt:'',revision:'g1',evaluation:'',evaluatedAt:'',history:[]};const scenario=${JSON.stringify(scenario)};let record={id:'sample-progress',goalId:'sample-goal',day:'2026-11-29',revision:'p1',status:'달성',mealIds:['sample-meal'],waterIds:[],memo:'샘플 사용자 메모',opinion:'샘플 강사 의견',evidence:'샘플 기록 근거',confirmed:scenario!=='pending',instructorConfirmed:scenario==='instructor',source:scenario==='instructor'?'강사 평가':'사용자 입력',historyCount:0};window.fetch=async(input,init)=>{let result;if(init?.method==='POST'){const body=JSON.parse(init.body);window.actions.push(body.action);if(body.action==='confirm'){record={...record,confirmed:true,revision:'p2'};result={record,summarySync:{state:'pending',message:'평가는 저장했습니다. 목표 요약 동기화를 다시 시도해 주세요.'}};}else if(body.action==='sync'){window.summarySynced=scenario!=='protected';result={summarySync:scenario==='protected'?{state:'protected',message:'기존 수동 평가와 최종 평가일을 보존했습니다.'}:{state:'synced'}};}else throw Error('Unexpected mutation');}else result={record,hidden:false,history:[],meals:[{id:'sample-meal',title:'샘플 식단',category:'점심',startAt:'2026-11-29T12:00:00+09:00'}]};return new Response(JSON.stringify(result),{headers:{'content-type':'application/json'}});};`;
  return route.fulfill({contentType:'text/html',body:'<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+css+'</style></head><body><div id="root"></div><script>'+setup+'</script><script>'+bundle.outputFiles[0].text+'</script></body></html>'});
 });
 await page.goto('https://sample.invalid/review/goals');await page.getByRole('heading',{name:'일별 기록',exact:true}).waitFor();await page.evaluate(()=>document.fonts.ready);
 const button=page.getByRole('button',{name:'목표 요약 동기화',exact:true});
 if(scenario==='pending'){
  await page.getByRole('button',{name:'사용자 확인',exact:true}).waitFor();if(await button.count())throw Error('Unconfirmed record must not expose sync');
  await page.screenshot({path:out+'/before-'+width+'.png'});await page.getByRole('button',{name:'사용자 확인',exact:true}).click();
  await page.getByText('평가는 저장했습니다. 목표 요약 동기화를 다시 시도해 주세요.',{exact:true}).waitFor();
  await button.waitFor();await button.scrollIntoViewIfNeeded();await page.screenshot({path:out+'/pending-'+width+'.png'});
 }
 if(scenario==='instructor' && !await page.getByRole('button',{name:'재평가 시작',exact:true}).isDisabled())throw Error('Instructor confirmation cannot be restarted');
 await button.click();await page.getByText(scenario==='protected'?'기존 수동 평가와 최종 평가일을 보존했습니다.':'목표 요약을 동기화했습니다.',{exact:true}).waitFor();
 const actions=await page.evaluate(()=>window.actions);if(JSON.stringify(actions)!==JSON.stringify(scenario==='pending'?['confirm','sync']:['sync']))throw Error('Retry must not reconfirm');
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
 if(overflow||errors.length)throw Error(JSON.stringify({width,scenario,overflow,errors}));
 await page.locator('.success').scrollIntoViewIfNeeded();await page.screenshot({path:out+'/'+scenario+'-after-'+width+'.png'});results.push({width,scenario,overflow,errors,actions});await page.close();
}
}finally{await browser.close();}
await writeFile(out+'/browser.json',JSON.stringify(results,null,2));console.log(JSON.stringify({screens:results.length,results},null,2));
