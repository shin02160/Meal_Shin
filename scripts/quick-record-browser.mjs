// Exercise the actual production component against isolated fictional HTTP responses.
// Every request is intercepted; neither credentials nor live services are used.
import {createRequire} from 'node:module';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {join,resolve,dirname} from 'node:path';
import {fileURLToPath} from 'node:url';
import {randomUUID} from 'node:crypto';
import assert from 'node:assert/strict';
import {newQuickRecord,validateQuickPatch} from '../lib/quick-record-contracts.ts';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'..'),require=createRequire(join(root,'package.json'));
const {build}=require('esbuild'),{chromium}=require(process.env.QUICK_RECORD_PLAYWRIGHT_PACKAGE||'playwright');
const out=resolve(root,process.env.QUICK_RECORD_EVIDENCE_DIR||'qa/quick-record-evidence');await mkdir(out,{recursive:true});
const bundle=await build({stdin:{contents:`import React from 'react';import {createRoot} from 'react-dom/client';import {QuickRecordScreen} from './app/review/quick-record/quick-record-screen';createRoot(document.getElementById('root')).render(<QuickRecordScreen/>);`,resolveDir:root,loader:'tsx'},bundle:true,write:false,outdir:'qa-ui',platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'fixture-link',setup(b){b.onResolve({filter:/^next\/link$/},()=>({path:'link',namespace:'fixture'}));b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:"import React from 'react';export default function Link({children,...props}){return React.createElement('a',props,children)}",loader:'js',resolveDir:root}));}}]});
const js=bundle.outputFiles.find(f=>f.path.endsWith('.js')).text,css=(await Promise.all(['app/styles.css','app/review/diary.css','app/review/phase2.css'].map(p=>readFile(join(root,p),'utf8')))).join('\n')+'\n'+bundle.outputFiles.find(f=>f.path.endsWith('.css')).text;
const pixel=Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=','base64');
const browser=await chromium.launch({headless:true,...(process.env.QUICK_RECORD_BROWSER_EXECUTABLE?{executablePath:process.env.QUICK_RECORD_BROWSER_EXECUTABLE}:{})});
const layouts=[],checks=[],runtimeErrors=[];
function fixture(){const record={...newQuickRecord(randomUUID()),mealId:randomUUID(),revision:'fixture-v1',memo:'가상 예시 · 두부와 채소',mealType:'저녁',mode:'in_progress',start:{value:new Date(Date.now()-10*60000).toISOString(),source:'record_time'},items:[{id:randomUUID(),name:'가상 두부',portion:'all',basis:'personal_serving',fraction:null,amount:100,unit:'g',accuracy:'확인값',foodId:null,note:''}],feeling:{fullness:'배부름',satisfaction:4,conditions:['편안함'],memo:'',activity:'미기록',activityKinds:[],activityMinutes:null}};return record;}
async function setup(width,{authenticated=true,enabled=true,waterFailure=false}={}){
 const page=await browser.newPage({viewport:{width,height:1000}});page.setDefaultTimeout(8000);const r=fixture(),records=new Map([[r.id,r]]),requests=[],receipts=new Map(),waterBodies=[];let loggedIn=authenticated,waterAttempts=0;
 page.on('pageerror',e=>runtimeErrors.push(e.message));
 await page.route('**/*',async route=>{const request=route.request(),u=new URL(request.url()),path=u.pathname;
  if(path.startsWith('/fonts/'))return route.fulfill({contentType:path.endsWith('.ttf')?'font/ttf':'font/woff2',body:await readFile(join(root,'public',path))});
  if(path.startsWith('/api/owner/')){
   const p=path.slice('/api/owner/'.length),segments=p.split('/');requests.push({path:p,method:request.method()});let value={},status=200;
   if(segments[2]==='media')return route.fulfill({contentType:'image/png',body:pixel});
   const form=request.headers()['content-type']?.startsWith('multipart/form-data');const body=request.method()==='GET'||form?{}:request.postDataJSON()||{};
   if(p==='session'){if(request.method()==='POST')loggedIn=true;if(request.method()==='DELETE')loggedIn=false;value={enabled,authenticated:loggedIn,csrf:'synthetic-fixture-csrf',writeReady:true,waterWriteReady:true};}
   else if(!loggedIn){status=401;value={error:'소유자 본인 확인 후 이용해 주세요.'};}
   else if(p==='library')value={foods:[{id:randomUUID(),name:'가상 두유',brand:'가상 예시'}]};
   else if(p==='meals')value={records:[...records.values()]};
   else if(p==='water'&&request.method()==='GET')value={records:[]};
   else if(p==='water'){waterBodies.push(body);if(waterFailure&&waterAttempts++===0){status=503;value={error:'가상 저장 결과 확인 중 · 같은 요청으로 재시도'};}else value={saved:true,record:{id:randomUUID()}};}
   else if(p==='photos'){
    const id=u.searchParams.get('draftId'),photoId=u.searchParams.get('photoId'),current=records.get(id)||newQuickRecord(id);const photo={id:photoId,name:'fixture.png',type:'image/png',hash:'fixture',size:pixel.length,state:'pending',uploadId:randomUUID()};current.photos=[photo];current.revision='photo-fixture';records.set(id,current);value={photo};
   }else if(segments[2]==='nutrition')value={count:1,totals:{'열량(kcal)':{value:150,known:1,missing:0,estimated:0},'단백질(g)':{value:null,known:0,missing:1,estimated:0}}};
   else if(segments[0]==='meals'&&request.method()==='GET')value={record:records.get(segments[1])};
   else if(segments[0]==='meals'){
    const id=segments[1]==='drafts'?body.draftId:segments[1],previous=records.get(id)||newQuickRecord(id),input={...body};delete input.draftId;
    if(receipts.has(body.requestId))value=receipts.get(body.requestId);else{try{const next=validateQuickPatch(input,previous);next.mealId=body.intent==='draft'?previous.mealId:previous.mealId||randomUUID();next.mode=body.intent==='finish'?'finished':next.mode;next.revision='fixture-'+randomUUID();if(body.intent!=='draft')next.photos=next.photos.map(p=>({...p,state:'attached'}));records.set(id,next);value={record:next,requestId:body.requestId,saveState:'saved',storage:body.intent==='draft'||!next.start.value?'server_draft':'notion',parts:{meal:'verified'},warnings:[]};receipts.set(body.requestId,value);}catch(e){status=422;value={error:e.message};}}
   }else{status=404;value={error:'가상 경로 없음'};}
   return route.fulfill({status,contentType:'application/json',body:JSON.stringify(value)});
  }
  if(request.resourceType()==='document')return route.fulfill({contentType:'text/html',body:'<!doctype html><html lang="ko"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+' .qa-banner{position:fixed;z-index:999;inset:0 0 auto;background:#fff1bf;color:#342d27;text-align:center;font:12px/24px sans-serif;height:24px}body{padding-top:24px}.qr-app.diary-viewport{top:24px!important;height:calc(100dvh - 24px)!important}</style><body><div class="qa-banner">가상 데이터 · 모의 API 화면 증적 · 운영 저장 없음</div><div id="root"></div><script>'+js+'</script></body></html>'});
  return route.abort();
 });
 await page.goto('https://quick.preview.invalid/review/quick-record');await page.getByRole('heading',{name:authenticated?'나의 식사 기록':'나의 기록 열기',exact:true}).waitFor();await page.evaluate(()=>document.fonts.ready);return {page,records,requests,waterBodies,record:r};
}
async function shot(page,screen,width){assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false,screen+' overflow '+width);assert.equal(await page.locator('.diary-nav a').count(),4);if(width<768){const rect=await page.evaluate(()=>{const content=document.querySelector('.diary-scroll-region').getBoundingClientRect(),nav=document.querySelector('.diary-nav').getBoundingClientRect();return {bottom:content.bottom,nav:nav.top};});assert.ok(rect.bottom<=rect.nav+1,'content/nav overlap');}await page.locator('h1').evaluate(el=>el.blur());await page.locator('.diary-scroll-region').evaluate(el=>el.scrollTop=0);if(width===390||width===1440)await page.screenshot({path:join(out,screen+'-'+width+'.png'),fullPage:true});if(width===390&&['S02','S03'].includes(screen)){await page.locator('.diary-scroll-region').evaluate(el=>el.scrollTop=el.scrollHeight);await page.screenshot({path:join(out,screen+'-bottom-390.png'),fullPage:true});await page.locator('.diary-scroll-region').evaluate(el=>el.scrollTop=0);}layouts.push({screen,width,noOverflow:true,fourTabs:true,noNavOverlap:true});}
try{
 for(const width of [320,375,390,430,768,1024,1280,1440]){
  const {page}=await setup(width);await page.getByRole('button',{name:'기록 보기',exact:true}).first().waitFor();await shot(page,'S01',width);
  await page.getByRole('button',{name:'사진으로 시작',exact:true}).click();await page.getByRole('textbox',{name:'식사 메모',exact:true}).fill('가상 예시 · 메모만 남긴 식사');await shot(page,'S02',width);
  await page.getByRole('button',{name:'기록 저장',exact:true}).click();await page.getByRole('heading',{name:'초안을 보관했어요',exact:true}).waitFor();assert.ok((await page.locator('.qr-result').innerText()).includes('Notion 첨부 완료가 아닙니다.'));
  await page.getByRole('button',{name:'목록으로',exact:true}).click();await page.getByRole('button',{name:'식사 종료',exact:true}).first().click();await page.getByRole('heading',{name:'식사 마무리',exact:true}).waitFor();await shot(page,'S03',width);
  await page.getByRole('button',{name:'기록 저장',exact:true}).click();await page.getByRole('heading',{name:'Notion 저장을 확인했어요',exact:true}).waitFor();await shot(page,'S04',width);
  await page.getByRole('button',{name:'목록으로',exact:true}).click();await page.getByRole('button',{name:'보완할 기록',exact:true}).click();await shot(page,'S05',width);
  await page.getByRole('button',{name:'목록으로',exact:true}).click();await page.getByRole('button',{name:'기록 보기',exact:true}).first().click();await page.getByRole('heading',{name:'기록 상세',exact:true}).waitFor();await shot(page,'S06',width);
  await page.getByRole('button',{name:'목록으로',exact:true}).click();await page.getByRole('button',{name:'수분 추가',exact:true}).click();await page.getByRole('dialog').waitFor();await shot(page,'S07',width);await page.keyboard.press('Escape');assert.equal(await page.getByRole('dialog').count(),0);
  await page.getByRole('button',{name:'지난 식사 모아 기록',exact:true}).click();await page.locator('input[type=file]').setInputFiles([{name:'fixture-a.png',mimeType:'image/png',buffer:pixel},{name:'fixture-b.png',mimeType:'image/png',buffer:pixel}]);await page.getByRole('checkbox').last().check();await page.getByRole('button',{name:'선택한 사진을 한 식사로 묶기',exact:true}).click();await shot(page,'S08',width);if(width===390){await page.getByRole('button',{name:'선택한 식사 저장',exact:true}).click();await page.getByText('서버 초안 보관 완료',{exact:true}).waitFor();}
  await page.getByRole('button',{name:'목록으로',exact:true}).click();await page.getByRole('button',{name:'반복 식단',exact:true}).click();await page.getByRole('button',{name:'구성 가져오기',exact:true}).first().waitFor();await shot(page,'S09',width);
  await page.getByRole('button',{name:'메뉴만 복사',exact:true}).first().click();assert.equal(await page.getByRole('radio',{name:'미입력',exact:true}).count(),0);assert.equal(await page.getByLabel('시작 시각',{exact:true}).inputValue(),'');
  if(width===390){await page.getByRole('button',{name:'기록 저장',exact:true}).click();await page.getByRole('heading',{name:'초안을 보관했어요',exact:true}).waitFor();await page.reload();await page.getByText(/이 기기에 보관한 초안/).waitFor();checks.push('indexedDbSurvivesReload');}
  await page.close();
 }
 const auth=await setup(390,{authenticated:false});await auth.page.getByLabel('소유자 비밀번호',{exact:true}).fill('synthetic-fixture-only');await auth.page.screenshot({path:join(out,'owner-login-390.png'),fullPage:true});await auth.page.getByRole('button',{name:'나의 기록 열기',exact:true}).click();await auth.page.getByRole('heading',{name:'나의 식사 기록',exact:true}).waitFor();checks.push('ownerLoginFlow');await auth.page.close();
 const disabled=await setup(390,{enabled:false,authenticated:false});assert.equal(await disabled.page.getByRole('button',{name:'사진으로 시작',exact:true}).count(),0);await disabled.page.screenshot({path:join(out,'flag-off-390.png'),fullPage:true});checks.push('flagOffNoWriteEntry');await disabled.page.close();
 const water=await setup(390,{waterFailure:true});await water.page.getByRole('button',{name:'수분 추가',exact:true}).click();await water.page.getByRole('button',{name:'음료 추가',exact:true}).click();await water.page.getByRole('button',{name:'같은 수분 요청으로 확인',exact:true}).waitFor();await water.page.reload();await water.page.getByText('확인 중인 수분 기록이 있어요.',{exact:false}).waitFor();await water.page.getByRole('button',{name:'수분 추가',exact:true}).click();await water.page.getByRole('button',{name:'같은 수분 요청으로 확인',exact:true}).click();await water.page.getByText('개인 수분 기록의 저장을 확인했어요.',{exact:false}).waitFor();assert.equal(water.waterBodies.length,2);assert.deepEqual(water.waterBodies[1],water.waterBodies[0]);checks.push('waterUnknownReloadRetriesSamePayload');await water.page.close();
 const zoom=await setup(780);await zoom.page.getByRole('button',{name:'직접 기록',exact:true}).click();await zoom.page.evaluate(()=>{document.documentElement.style.zoom='2';});await zoom.page.getByLabel('식사 메모',{exact:true}).fill('가상 매우 긴 현지어 菜單 테스트 '.repeat(20));await zoom.page.keyboard.press('Tab');assert.equal(await zoom.page.evaluate(()=>document.activeElement===document.body),false);await zoom.page.screenshot({path:join(out,'keyboard-zoom-200.png'),fullPage:true});checks.push('keyboardAnd200PercentZoom');await zoom.page.close();
 assert.deepEqual(runtimeErrors,[]);checks.push('noRuntimeErrors');await writeFile(join(out,'browser.json'),JSON.stringify({scope:'actual production component; isolated mock API only',layouts,checks,runtimeErrors,liveWrites:0,deviceTests:'not run'},null,2));console.log(JSON.stringify({layouts:layouts.length,checks,liveWrites:0,runtimeErrors}));
}finally{await browser.close();}
