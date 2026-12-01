// Offline sample UI evidence. No server, credentials, or network requests.
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
const require=createRequire(import.meta.url);
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core');
const out='/workspace/scratch/phase-b-evidence';await mkdir(out,{recursive:true});
const bundle=await build({stdin:{contents:`import React from 'react';import {createRoot} from 'react-dom/client';import {GoalsScreen} from './app/review/[view]/goals-screen';import {PeriodScreen} from './app/review/[view]/period-screen';createRoot(document.getElementById('root')).render(window.screenType==='goals'?<GoalsScreen today="2026-11-30"/>:<PeriodScreen type="weekly" initialKey="2026-W48"/>);`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'offline-link',setup(b){b.onResolve({filter:/^next\/link$/},()=>({path:'link',namespace:'offline'}));b.onLoad({filter:/.*/,namespace:'offline'},()=>({contents:`import React from 'react';export default function Link({children,...props}) {return React.createElement('a',props,children)}`,loader:'js',resolveDir:process.cwd()}));}}]});
const goals=Array.from({length:6},(_,i)=>({id:'sample-'+i,key:'SAMPLE-'+i,title:'샘플 개선 목표 '+(i+1),kind:'식사 시간',criteria:'샘플 실천 기준',source:'',status:'진행중',approved:false,reportId:'',proposedAt:'2026-11-17',revision:'sample',evaluation:'',evaluatedAt:'',history:[]}));
const stats={mealCount:27,recordedDays:7,reviewCount:6,starts:{},durations:{count:20,min:14,max:30,average:20},weeks:[],limitations:['샘플 데이터입니다.']};
const draft={summary:{text:'샘플 주간 분석 본문',evidence:[]},observations:[],strengths:[],interpretations:[],improvements:[],goalAssessments:[],proposedGoals:[],limitations:[]};
const report={id:'sample-report',version:1,state:'AI 초안',revision:'sample',createdAt:'',feedback:'',draft,stats,sources:[],fingerprint:'',model:'sample',actor:'anonymous',weeklyRefs:[]};
const view={period:{type:'weekly',key:'2026-W48',start:'2026-11-23',end:'2026-11-29',until:'2026-11-30'},stats,current:report,analysis:report,final:null,reportExists:true,savedAnalysis:{version:1,state:'AI 초안',access:'visible',validation:'unverified'},validation:'unverified',needsReview:false,currentStale:false,latestVersion:1,daily:[]};
const css=(await Promise.all(['app/styles.css','app/review/diary.css','app/review/phase2.css'].map(p=>readFile(p,'utf8')))).join('\n');
const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
const results=[];
for(const width of [390,1440]) for(const screen of ['goals','weekly']) {
 const page=await browser.newPage({viewport:{width,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>route.abort());
 await page.setContent('<style>'+css+'</style><p>격리 QA 샘플 · 운영 데이터 아님</p><div id="root"></div>');
 await page.evaluate(({screen,goals,view})=>{window.screenType=screen;window.fetch=async input=>{const s=String(input);let data=s.includes('goals/dashboard')?null:s.includes('progress-summary')?[]:s.includes('water/summary')?{error:'샘플 수분 데이터 없음'}:s.includes('reports?')?view:goals;return new Response(JSON.stringify(data),{status:s.includes('dashboard')||s.includes('water/summary')?503:200,headers:{'content-type':'application/json'}})}},{screen,goals,view});
 await page.addScriptTag({content:bundle.outputFiles[0].text});
 if(screen==='goals') await page.getByText('샘플 개선 목표 6',{exact:true}).waitFor();
 else await page.getByText('샘플 주간 분석 본문',{exact:true}).first().waitFor();
 const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
 await page.screenshot({path:out+'/'+screen+'-'+width+'.png',fullPage:true});
 results.push({screen,width,errors,overflow,goalCards:await page.locator('.goal-list-card').count(),errorState:await page.locator('[role="alert"]').count()});
 await page.close();
}
await browser.close();await writeFile(out+'/browser.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results));
if(results.some(r=>r.errors.length||r.overflow||(r.screen==='goals'&&r.goalCards!==6))) process.exitCode=1;
