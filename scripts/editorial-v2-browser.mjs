// Offline, sample-only UI regression. Every network route is fulfilled or aborted locally.
import {build} from 'esbuild';
import {createRequire} from 'node:module';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {mealIndicators} from '../lib/meal-indicators.ts';
const require=createRequire(import.meta.url);
const {chromium}=require('/opt/codex/runtimes/codex-primary-runtime/dependencies/node/node_modules/playwright-core');
const root=resolve(process.env.QA_SOURCE_ROOT||process.cwd()),out=process.env.QA_EVIDENCE_DIR||'/workspace/scratch/v2-after-evidence';await mkdir(out,{recursive:true});
const baseline=process.env.QA_BASELINE==='1';
const bundle=await build({stdin:{contents:`import React from 'react';import {createRoot} from 'react-dom/client';import {PeriodScreen} from './app/review/[view]/period-screen';import {DiaryShell} from './app/review/diary-shell';import {DiaryNav} from './app/review/diary-ui';import {ReviewHeader} from './app/review/review-header';import {periodFor} from './lib/period';window.periodFromKey=periodFor;createRoot(document.getElementById('root')).render(<DiaryShell className="diary-app editorial-app" header={<ReviewHeader/>} navigation={<DiaryNav active="analysis" date="2026-11-30"/>}><p className="diary-small">격리 QA 샘플 · 운영 데이터 아님</p><PeriodScreen type={window.sampleView.period.type} initialKey={window.sampleView.period.key}/></DiaryShell>);`,resolveDir:root,loader:'tsx'},bundle:true,write:false,platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'offline-link',setup(b){b.onResolve({filter:/^next\/link$/},()=>({path:'link',namespace:'offline'}));b.onLoad({filter:/.*/,namespace:'offline'},()=>({contents:`import React from 'react';export default function Link({children,...props}) {return React.createElement('a',props,children)}`,loader:'js',resolveDir:root}));}}]});
const meals=Array.from({length:20},(_,i)=>({id:'sample-'+i,date:'2026-11-'+(23+i%7),title:'샘플 식사',category:i%3===0?'저녁':'점심',foods:'두부, 샐러드',start:'2026-11-'+(23+i%7)+'T12:00:00+09:00',end:new Date(Date.parse('2026-11-'+(23+i%7)+'T12:00:00+09:00')+(i<6?14:20)*60000).toISOString()}));
const extra=Array.from({length:6},(_,i)=>({id:'extra-'+i,date:'2026-11-'+(23+i),title:'샘플 음료',category:'간식',foods:'무가당 음료',start:'2026-11-'+(23+i)+'T15:00:00+09:00',end:null}));
const skipped={id:'skipped',date:'2026-11-28',title:'샘플 미섭취',category:'저녁',foods:'',start:'2026-11-28',end:null};
const indicators=mealIndicators([...meals,...extra,skipped],{start:'2026-11-23',until:'2026-11-30'});
const stats={indicators,mealCount:27,recordedDays:7,reviewCount:6,starts:{},quality:{duplicateReviewDays:[],missingReviewDays:['2026-11-29'],photos:{withProperty:16,withValidFile:16},timeConflicts:[]},durations:{count:20,min:14,max:20,average:18},weeks:[{key:'2026-W48',recordedDays:7,mealCount:27}],limitations:['샘플: 실제 섭취량은 확인되지 않았습니다.']};
const claim={text:'식사 시간을 기록하며 속도를 돌아본 샘플 사례입니다.',evidence:[],detail:{title:'기록을 이어간 변화',basis:'샘플 식사 20회의 시작과 종료 기록',pattern:'빠른 식사는 샘플 6회',action:'식사 중 수저를 한 번 내려놓기',check:'다음 식사 시작·종료 시각 비교'}};
const draft={summary:{text:'기록된 변화를 돌아봅니다. 다음 식사에서 실천할 행동을 정리합니다.',evidence:[]},observations:[],strengths:[claim],interpretations:[],improvements:[{...claim,detail:{...claim.detail,title:'다음 식사에서 바꿀 행동'}}],goalAssessments:[],proposedGoals:[{...claim,title:'다음 식사 시간 기록',kind:'식사 시간'}],limitations:[]};
const block=(id,type,text)=>({id,type,text,children:[]});
const body=[block('head','heading_2','주간 결론'),block('intro','paragraph','기록을 꾸준히 이어간 점이 보입니다. 다음 식사에서는 빠르게 먹는 순간을 돌아봅니다.'),block('goals','heading_2','원본 검증 및 목표 평가'),{...block('table','table',''),columnHeader:true,children:[{...block('h','table_row',''),cells:['목표','관찰','근거','패턴','실천','확인','기간','상태']},{...block('r','table_row',''),cells:['속도','샘플 관찰','샘플 원문','미확인','기록','확인','11/23~29','잠정']}]},block('next','heading_2','다음 기간 AI 제안'),block('n1','numbered_list_item','다음 식사 시간을 기록합니다.'),block('n2','numbered_list_item','음료 용량을 확인합니다.'),block('n3','numbered_list_item','실제 섭취 분량을 적습니다.'),block('raw','heading_2','원본 한계'),block('long','paragraph','긴 문장 줄바꿈 검증 '+('샘플내용'.repeat(50)))];
const report={id:'sample-report',version:1,state:'확정',confirmedAt:'2026-11-30',revision:'sample',createdAt:'',feedback:'',draft,stats,sources:[],fingerprint:'',model:'sample',actor:'anonymous',weeklyRefs:[],imported:{evidence:'샘플 공유 근거',body}};
const period={type:'weekly',key:'2026-W48',start:'2026-11-23',end:'2026-11-29',until:'2026-11-30'};
const base={period,stats,current:report,analysis:report,final:report,reportExists:true,savedAnalysis:{version:1,state:'확정',access:'visible',validation:'unverified',publicationApproved:true},validation:'unverified',needsReview:false,currentStale:false,latestVersion:1,daily:[{id:'sample-feedback',date:'2026-11-24',updatedAt:'',feedback:'샘플 강사 피드백 원문'}],context:{comparison:{status:'ready',period:{type:'weekly',key:'2026-W47',start:'2026-11-16',end:'2026-11-22',until:'2026-11-23'},indicators:{...indicators,speed:{...indicators.speed,fast:7,valid:19,rate:36.8}},recordedDays:7},trends:[{key:'2026-W48',start:'2026-11-23',end:'2026-11-29',main:20,fast:6,valid:20,rate:30}]}};
const cases={w48:base,w47:{...base,period:{type:'weekly',key:'2026-W47',start:'2026-11-16',end:'2026-11-22',until:'2026-11-23'},current:{...report,state:'AI 초안',version:3},analysis:{...report,state:'AI 초안',version:3},final:null,savedAnalysis:{...base.savedAnalysis,state:'AI 초안',version:3,publicationApproved:undefined}},monthly:{...base,period:{type:'monthly',key:'2026-11',start:'2026-11-01',end:'2026-11-30',until:'2026-12-01'}},protected:{...base,current:null,final:null,analysis:null,restrictedReport:{version:1,state:'AI 초안'},savedAnalysis:{...base.savedAnalysis,state:'AI 초안',access:'protected',publicationApproved:undefined}},changed:{...base,validation:'changed',needsReview:true,currentStale:true},missing:{...base,reportExists:false,savedAnalysis:null,validation:null,current:null,analysis:null,final:null,latestVersion:0},'body-only':{...base,current:{...report,draft:null},analysis:{...report,draft:null}}};
const water={start:'2026-11-23',end:'2026-11-29',eligibleDays:1,logDays:1,recordedDays:1,coverage:100,average:720,confirmed:350,estimated:370,water:180,unknown:0,achieved:0,evaluable:0,achievementRate:null,waterShare:25,other:540,weekdayAverage:null,weekendAverage:720,comparable:false,buckets:{morning:540,afternoon:180,evening:0},days:[{day:'2026-11-29',confirmed:350,estimated:370,total:720,status:'판단불가'}]};
const css=(await Promise.all(['app/styles.css','app/review/diary.css','app/review/phase2.css'].map(p=>readFile(join(root,p),'utf8')))).join('\n');
const browser=await chromium.launch({headless:true,executablePath:'/usr/bin/chromium',args:['--no-sandbox']});const results=[];
try{
for(const width of [320,390,1440])for(const [name,original] of Object.entries(cases)){
 const page=await browser.newPage({viewport:{width,height:950}}),errors=[];page.on('pageerror',e=>errors.push(e.message));
 await page.route('**/*',async route=>{
  const asset=new URL(route.request().url()).pathname;
  if(route.request().resourceType()==='font'&&/^\/fonts\/[A-Za-z0-9-]+\.(?:ttf|woff2)$/.test(asset))return route.fulfill({contentType:asset.endsWith('.ttf')?'font/ttf':'font/woff2',body:await readFile(join(root,'public',asset))});
  if(route.request().resourceType()!=='document')return route.abort();
  const url=new URL(route.request().url()),monthly=url.pathname.includes('monthly');const view=monthly?cases.monthly:original;
  const data=JSON.stringify({view,water,monthly:cases.monthly}).replace(/</g,'\\u003c');
  const setup=`const sample=${data};window.sampleView=sample.view;window.fetch=async input=>{const u=new URL(String(input),location.href);let data=sample.view;if(u.pathname.includes('water/summary'))data={current:sample.water,previous:{...sample.water,average:null},averageChange:null};else if(u.pathname.includes('reports')&&u.searchParams.get('type')==='monthly')data=sample.monthly;return new Response(JSON.stringify(data),{headers:{'content-type':'application/json'}})};`;
  await route.fulfill({contentType:'text/html',body:'<html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>'+css+'</style></head><body><div id="root"></div><script>'+setup+'</script><script>'+bundle.outputFiles[0].text+'</script></body></html>'});
 });
 await page.goto('https://sample.invalid/review/'+(original.period.type==='monthly'?'monthly':'weekly')+'?key='+original.period.key);
 await page.locator('#analysis-summary-heading').waitFor();await page.evaluate(()=>document.fonts.ready);await page.getByText('720mL',{exact:false}).first().waitFor();
 const text=await page.locator('body').innerText();
 if(!['protected','missing',...(baseline?['body-only']:[])].includes(name)&&!text.includes(baseline?'기록된 변화를 돌아봅니다.':'기록을 꾸준히 이어간 점이 보입니다.'))throw new Error('Sample Korean text must remain intact: '+name);
 const result={name,width,errors,overflow:await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),metricCards:await page.locator('.review-metric-grid>.review-metric').count(),visibleApproval:text.includes('확정 승인된 보고서입니다.'),visibleLegacy:text.includes('데이터 검증 미수행'),protected:text.includes('본문을 보호'),changed:text.includes('재검토가 필요')};
 if(!baseline){
  if(result.metricCards!==4||result.visibleApproval||result.visibleLegacy||result.protected!==(name==='protected')||result.changed!==(name==='changed'))throw new Error(JSON.stringify(result));
  const details=page.locator('details.review-technical');if(await details.getAttribute('open')!==null)throw new Error('Technical details initially open');
  await details.locator('summary').click();await details.locator('.mn-disclosure-content').waitFor({state:'visible'});if(original.validation==='unverified'&&!(await details.innerText()).includes('데이터 검증 미수행'))throw new Error('Missing validation detail');await details.locator('summary').click();
  if(['w48','w47','monthly','changed','body-only'].includes(name)){
   const stored=page.getByText('저장 보고서의 기간별 목표·평가',{exact:true});await stored.click();
   const table=page.locator('.review-stored .report-table-scroll').first();await table.waitFor({state:'visible'});
   result.tableScrollable=await table.evaluate(el=>el.scrollWidth>=el.clientWidth);if(width<768){result.tableMoved=await table.evaluate(el=>{el.scrollLeft=50;return el.scrollLeft>0;});if(!result.tableMoved)throw new Error('Mobile table must scroll');}await stored.click();
  }
 }
 if(width<768){const shell=await page.locator('.diary-scroll-region').boundingBox(),nav=await page.locator('.diary-nav').boundingBox();result.navOverlap=shell.y+shell.height>nav.y+1;if(result.navOverlap)throw new Error('Bottom nav overlap');}
 if(result.errors.length||result.overflow)throw new Error(JSON.stringify(result));
 await page.locator('.diary-scroll-region').evaluate(el=>el.scrollTop=0);await page.screenshot({path:out+'/'+name+'-'+width+'.png',fullPage:true});
 if(!baseline&&name==='w48'){result.detailLabels=await page.locator('#review-improvements dt').allTextContents();if(result.detailLabels.length!==4)throw new Error('Missing analysis labels');for(const id of ['review-metrics','review-improvements','review-next']){await page.locator('#'+id).scrollIntoViewIfNeeded();await page.screenshot({path:out+'/'+name+'-'+id+'-'+width+'.png'});}}
 if(!baseline&&name==='w48'){await page.getByRole('link',{name:'월간',exact:true}).click();await page.getByRole('heading',{name:'월간 식단 리뷰',exact:true}).waitFor();await page.getByRole('heading',{name:'주차별 흐름과 반복 패턴'}).waitFor();result.monthlyNavigation=true;}
 results.push(result);await page.close();
}
}finally{await browser.close();}
await writeFile(out+'/browser.json',JSON.stringify(results,null,2));console.log(JSON.stringify({screens:results.length,failures:results.filter(r=>r.errors.length||r.overflow),results},null,2));
