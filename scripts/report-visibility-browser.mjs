// Offline sample UI evidence. No server, credentials, or network requests.
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
const require=createRequire(import.meta.url);
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core');
const out=process.env.QA_EVIDENCE_DIR||'/workspace/scratch/b09-evidence';await mkdir(out,{recursive:true});
const bundle=await build({stdin:{contents:`import React from 'react';import {createRoot} from 'react-dom/client';import {PeriodScreen} from './app/review/[view]/period-screen';createRoot(document.getElementById('root')).render(<PeriodScreen type={window.periodType} initialKey={window.periodKey}/>);`,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'offline-link',setup(b){b.onResolve({filter:/^next\/link$/},()=>({path:'link',namespace:'offline'}));b.onLoad({filter:/.*/,namespace:'offline'},()=>({contents:`import React from 'react';export default function Link({children,...props}) {return React.createElement('a',props,children)}`,loader:'js',resolveDir:process.cwd()}));}}]});
const stats={mealCount:1,recordedDays:1,reviewCount:0,starts:{},durations:{count:1,min:20,max:20,average:20},weeks:[],limitations:['샘플 데이터입니다.']};
const draft={summary:{text:'샘플 AI 초안',evidence:[]},observations:[],strengths:[],interpretations:[],improvements:[],goalAssessments:[],proposedGoals:[],limitations:[]};
const report={id:'sample-report',version:1,state:'AI 초안',revision:'sample',createdAt:'',feedback:'',draft,stats,sources:[],fingerprint:'',model:'sample',actor:'anonymous',weeklyRefs:[],imported:{evidence:'샘플 공유 근거',body:[{id:'sample-body',type:'paragraph',text:'샘플 페이지 상세 본문',children:[]}]}};
const base={period:{type:'weekly',key:'2026-W48',start:'2026-11-23',end:'2026-11-29',until:'2026-11-30'},stats,current:report,analysis:report,final:null,reportExists:true,savedAnalysis:{version:1,state:'AI 초안',access:'visible',validation:'unverified'},validation:'unverified',needsReview:false,currentStale:false,latestVersion:1,daily:[]};
const cases={
 'legacy-shared':base,
 'published-private':{...base,current:{...report,state:'확정',confirmedAt:'2026-11-30'},analysis:{...report,state:'확정',confirmedAt:'2026-11-30'},final:{...report,state:'확정',confirmedAt:'2026-11-30'},savedAnalysis:{...base.savedAnalysis,state:'확정',publicationApproved:true}},
 'legacy-protected':{...base,current:null,analysis:null,restrictedReport:{version:1,state:'AI 초안'},savedAnalysis:{...base.savedAnalysis,access:'protected'}},
 'changed':{...base,validation:'changed',needsReview:true,currentStale:true,savedAnalysis:{...base.savedAnalysis,validation:'changed'}},
 'missing':{...base,reportExists:false,savedAnalysis:null,validation:null,current:null,analysis:null,latestVersion:0},
 'body-only':{...base,current:{...report,draft:null},analysis:{...report,draft:null}},
 'monthly':{...base,period:{type:'monthly',key:'2026-11',start:'2026-11-01',end:'2026-11-30',until:'2026-12-01'}},
};
const css=(await Promise.all(['app/styles.css','app/review/diary.css','app/review/phase2.css'].map(p=>readFile(p,'utf8')))).join('\n');
const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox']});
const results=[];
try {
for(const width of [390,1440]) for(const [scenario,view] of Object.entries(cases)) {
 const page=await browser.newPage({viewport:{width,height:1000}});const errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',route=>route.abort());
 await page.setContent('<style>'+css+'</style><p>격리 QA 샘플 · 운영 데이터 아님</p><div id="root"></div>');
 await page.evaluate(view=>{window.periodType=view.period.type;window.periodKey=view.period.key;window.fetch=async input=>new Response(JSON.stringify(String(input).includes('water/summary')?{error:'샘플 수분 자료 없음'}:view),{status:String(input).includes('water/summary')?503:200,headers:{'content-type':'application/json'}});},view);
 await page.addScriptTag({content:bundle.outputFiles[0].text});
 await page.locator('#analysis-summary-heading').waitFor();
 await page.getByText('샘플 수분 자료 없음',{exact:true}).waitFor();
 const body=await page.locator('body').innerText();
 const result={scenario,width,errors,overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),hasDraft:body.includes('샘플 AI 초안'),hasBody:body.includes('샘플 페이지 상세 본문'),missing:body.includes('저장된 AI 분석이 없습니다.'),protected:body.includes('본문을 보호'),published:body.includes('확정 승인된 보고서'),unverified:body.includes('데이터 검증 미수행'),changed:body.includes('재검토가 필요'),editors:await page.locator('textarea').count()};
 const expectedMissing=scenario==='missing',expectedProtected=scenario==='legacy-protected';
 if(result.published!==(scenario==='published-private') || result.missing!==expectedMissing || result.protected!==expectedProtected || result.changed!==(scenario==='changed') || result.hasBody===(expectedMissing||expectedProtected) || result.hasDraft!==(!expectedMissing&&!expectedProtected&&scenario!=='body-only') || result.unverified!==(view.validation==='unverified') || expectedProtected&&result.editors!==0 || result.errors.length || result.overflow) throw new Error(JSON.stringify(result));
 await page.screenshot({path:out+'/'+scenario+'-'+width+'.png',fullPage:true});results.push(result);await page.close();
}
} finally {await browser.close();}
await writeFile(out+'/browser.json',JSON.stringify(results,null,2));console.log(JSON.stringify(results,null,2));
