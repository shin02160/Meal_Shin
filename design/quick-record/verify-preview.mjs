// R0 prototype checks only. These do not prove production authorization or storage.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdir,writeFile} from 'node:fs/promises';
import {dirname,join,resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
const require=createRequire(import.meta.url);
const {chromium}=require(process.env.QUICK_RECORD_PLAYWRIGHT_PACKAGE||'playwright');
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const out=join(root,'qa/quick-record-r0-evidence');await mkdir(out,{recursive:true});
const origin='http://127.0.0.1:'+Number(process.env.QUICK_RECORD_PREVIEW_PORT||8788);
const browser=await chromium.launch({headless:true,...(process.env.QUICK_RECORD_BROWSER_EXECUTABLE?{executablePath:process.env.QUICK_RECORD_BROWSER_EXECUTABLE}:{})});
const layouts=[],checks=[],requests=[],errors=[];
function track(page){page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(origin)&&!r.url().startsWith('blob:'))requests.push(r.url());if(r.method()!=='GET')requests.push(r.method()+' '+r.url());});}
async function screen(page,value){await page.getByLabel('화면 선택',{exact:true}).selectOption(String(value));}
try{
 for(const width of [320,375,390,430,768,1024,1280,1440]){
  const page=await browser.newPage({viewport:{width,height:1000}});track(page);page.setDefaultTimeout(7000);await page.goto(origin);await page.evaluate(()=>document.fonts.ready);
  for(let i=0;i<9;i++){
   await screen(page,i);if(i===6)await page.getByRole('dialog').waitFor({state:'visible'});
   const overflow=await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth);
   assert.equal(overflow,false,`overflow S${i+1} ${width}`);
   const nav=page.locator('.diary-nav');assert.equal(await nav.getByRole('link').count(),4);
   const controls=await page.locator('.qr-app button:visible,.qr-app select:visible,.qr-dialog[open] button:visible').evaluateAll(els=>els.filter(el=>el.getBoundingClientRect().height<43).map(el=>el.textContent));
   assert.deepEqual(controls,[],`short touch controls S${i+1} ${width}`);
   if(width<768&&[0,1,2,4,5,7,8].includes(i)){
    await page.evaluate(()=>window.scrollTo(0,document.body.scrollHeight));
    const boxes=await page.evaluate(()=>{const region=document.querySelector('.diary-scroll-region'),nav=document.querySelector('.diary-nav');const buttons=[...region.querySelectorAll('button')].filter(el=>el.getBoundingClientRect().height);return {nav:nav.getBoundingClientRect().top,last:buttons.at(-1)?.getBoundingClientRect().bottom??0};});
    assert.ok(boxes.last<=boxes.nav,`last CTA overlaps nav S${i+1} ${width}`);
    await page.evaluate(()=>window.scrollTo(0,0));
   }
   await page.locator('h1').evaluate(el=>el.blur());
   if(width===390||width===1440)await page.screenshot({path:join(out,`S${String(i+1).padStart(2,'0')}-${width}.png`),fullPage:true});
   layouts.push({screen:'MN-S'+String(i+1).padStart(2,'0'),width,noHorizontalOverflow:true,fourTabs:true,touchControlsAtLeast44:true,bottomCtaOverlap:'none where applicable'});
   if(i===6)await page.keyboard.press('Escape');
  }
  await page.close();
 }
 const page=await browser.newPage({viewport:{width:390,height:900}});track(page);page.setDefaultTimeout(7000);await page.goto(origin);
 await screen(page,8);await page.getByLabel('차돌박이 야채찜',{exact:true}).check();await page.getByRole('button',{name:'선택한 메뉴로 새 초안',exact:true}).click();
 assert.equal(await page.getByRole('textbox',{name:'음식 또는 메모',exact:true}).inputValue(),'차돌박이 야채찜');assert.equal(await page.getByRole('combobox',{name:'식사 구분',exact:true}).inputValue(),'');
 await screen(page,2);assert.equal(await page.getByLabel('미입력',{exact:true}).isChecked(),true);assert.equal(await page.getByLabel('편안함',{exact:true}).isChecked(),false);assert.equal(await page.getByLabel('시작 시각',{exact:true}).inputValue(),'');assert.equal(await page.locator('.qr-plain-list li').count(),0);checks.push('repeatCopiesMenuOnly');
 await page.getByLabel('시작 시각',{exact:true}).fill('2026-12-09T20:19');await page.getByLabel('종료 시각',{exact:true}).fill('2026-12-09T19:19');await page.getByRole('button',{name:'기록 저장',exact:true}).click();assert.match(await page.getByRole('status').innerText(),/종료 시각이 시작보다/);checks.push('endBeforeStartKeepsInput');
 await page.getByRole('button',{name:'홈으로',exact:true}).click();await page.getByRole('button',{name:'사진으로 시작',exact:true}).click();await page.getByRole('button',{name:'먼저 저장',exact:true}).click();assert.match(await page.getByRole('status').innerText(),/사진을 선택하거나 메모/);checks.push('emptyRecordBlocked');
 const injected='<script>window.__previewInjected=true</script> 가상 메뉴';await page.getByRole('textbox',{name:'음식 또는 메모',exact:true}).fill(injected);await page.getByRole('button',{name:'먼저 저장',exact:true}).click();await page.getByRole('heading',{name:'입력 내용을 정리했어요',exact:true}).waitFor();assert.equal(await page.evaluate(()=>window.__previewInjected),undefined);assert.match(await page.locator('.qr-result').innerText(),/Notion 저장은 실행하지 않았습니다/);checks.push('textOnlyLocalPreviewAndEscapedText');
 await page.getByText('저장 상태별 화면 검토',{exact:true}).click();await page.getByRole('button',{name:'부분 저장',exact:true}).click();await page.getByRole('button',{name:'실패 항목만 다시 시도',exact:true}).click();assert.match(await page.getByRole('status').innerText(),/식사 ID는 유지/);await page.screenshot({path:join(out,'partial-390.png'),fullPage:true});checks.push('partialRetryExplanation');
 await screen(page,6);await page.getByRole('dialog').waitFor({state:'visible'});await page.keyboard.press('Escape');assert.equal(await page.getByRole('dialog').count(),0);checks.push('dialogEscape');
 await page.getByRole('button',{name:'수분 입력 열기',exact:true}).click();await page.getByLabel('용량을 모름',{exact:true}).check();await page.getByRole('button',{name:'현재 탭에 추가',exact:true}).click();assert.match(await page.locator('.qr-plain-list').innerText(),/용량 미확인/);checks.push('unknownDrinkNotZero');
 await screen(page,1);await page.locator('#qr-album').setInputFiles({name:'fixture-neutral.png',mimeType:'image/png',buffer:Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+j2XkAAAAASUVORK5CYII=','base64')});await page.getByAltText('이 기기에서 선택한 사진 1').waitFor();checks.push('localPhotoSelection');
 for(const role of ['instructor','public']){
  await page.getByLabel('역할 미리보기',{exact:true}).selectOption(role);assert.equal(await page.getByRole('button',{name:'사진으로 시작',exact:true}).count(),0);assert.equal(await page.getByLabel('화면 선택',{exact:true}).count(),0);assert.equal(await page.getByAltText('이 기기에서 선택한 사진 1').count(),0);assert.equal(await page.getByText(injected,{exact:true}).count(),0);assert.equal(await page.getByText('저녁을 기록하고 있어요',{exact:true}).count(),0);await page.screenshot({path:join(out,role+'-390.png'),fullPage:true});
 }checks.push('mockRoleSwitchClearsDraftAndPhoto');
 await page.getByLabel('역할 미리보기',{exact:true}).selectOption('owner');await page.getByLabel('신규 기능 미리보기',{exact:true}).uncheck();assert.equal(await page.getByRole('button',{name:'사진으로 시작',exact:true}).count(),0);checks.push('mockFlagOffHidesEntry');
 await page.getByLabel('신규 기능 미리보기',{exact:true}).check();await screen(page,2);await page.evaluate(()=>document.documentElement.style.zoom='2');assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth>innerWidth),false);checks.push('cssZoom200NoOverflow');await page.screenshot({path:join(out,'zoom200-390.png'),fullPage:true});
 await page.close();assert.deepEqual(errors,[]);assert.deepEqual(requests,[]);checks.push('noRuntimeErrorsOrRemoteOrWriteRequests');
 const report={scope:'Isolated R0 fictional UI prototype only; NOT production QR-QA acceptance',layouts,checks,runtimeErrors:errors,outboundOrWriteRequests:requests,deviceTests:'not run',productionWrites:0};
 await writeFile(join(out,'browser.json'),JSON.stringify(report,null,2));console.log(JSON.stringify({layouts:layouts.length,checks:checks.length,screenshots:22,productionAcceptance:'not run',outboundOrWriteRequests:requests.length,runtimeErrors:errors.length}));
}finally{await browser.close();}
