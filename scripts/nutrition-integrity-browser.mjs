// Render actual React components; every HTTP response is synthetic. No live records.
import {createRequire} from 'node:module';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import assert from 'node:assert/strict';
import {nutritionPeriod} from '../lib/nutrition-analysis.ts';
import {nutritionSubtotal,eatingRhythm,mealNutrition} from '../lib/nutrition.ts';
import {intakeIntegrity} from '../lib/nutrition-integrity.ts';
import {nutrientNames} from '../lib/nutrition-contracts.ts';
const require=createRequire(import.meta.url),{build}=require('esbuild'),{chromium}=require(process.env.PLAYWRIGHT_PACKAGE||'playwright');
const out='qa/nutrition-integrity-evidence';await mkdir(out,{recursive:true});
const date='2026-12-01',meals=['아침','점심','저녁'].map((category,i)=>({id:'sample-meal-'+i,title:'가상 식사',category,foods:'가상 두부와 채소',startAt:date+'T0'+(i+6)+':00:00+09:00',endAt:null,durationMinutes:null,displayDuration:'',sharedNote:'',images:[]}));
const items=meals.map((meal,i)=>{const item={id:'sample-item-'+i,mealId:meal.id,foodId:i===1?null:'sample-food',name:'가상 두부와 채소',amount:null,unit:'',accuracy:'미확인',nutritionAccuracy:'미확인',basis:'제공 메뉴 기준',key:'sample:'+i,groups:['단백질','채소'],nutrition:Object.fromEntries(nutrientNames.map(n=>[n,null]))};return {...item,integrity:intakeIntegrity(item,i===0?{id:'sample-food',name:item.name,brand:'',source:'미확인',accuracy:'미확인',checked:null,description:'가상 메뉴'}:null,i===2)};});
const view={start:date,end:date,analysis:nutritionPeriod(meals,items,date,date),rhythm:eatingRhythm(meals,date,date),meals:meals.map(meal=>({...mealNutrition(meal,items),date,title:meal.category,job:null})),subtotal:nutritionSubtotal(items),nutritionError:''};
const css=(await Promise.all(['app/styles.css','app/review/diary.css','app/review/phase2.css','app/review/sleep-health.css'].map(f=>readFile(f,'utf8')))).join('\n');
async function bundle(before){
 const entry=`import React from 'react';import {createRoot} from 'react-dom/client';import {NutritionOverview} from './app/review/nutrition-overview';import {NutritionPanel} from './app/review/nutrition-panel';import {DiaryShell} from './app/review/diary-shell';import {ReviewHeader} from './app/review/review-header';import {DiaryNav} from './app/review/diary-ui';const view=${JSON.stringify(view)};const mode=new URLSearchParams(location.search).get('mode')||'daily';createRoot(document.getElementById('root')).render(<DiaryShell className="diary-app" header={<ReviewHeader/>} navigation={<DiaryNav date="${date}" active={mode==='detail'?'records':mode==='daily'?'home':'analysis'}/>}><p className="diary-eyebrow">SAMPLE · 가상 예시 · 운영 데이터 아님</p><h1>{mode==='detail'?'식사 기록':mode==='daily'?'오늘의 식사':mode==='weekly'?'주간 식단 리뷰':'월간 식단 리뷰'}</h1>{mode==='detail'?<NutritionPanel mealId="sample-meal-0" query="date=${date}"/>:<NutritionOverview view={view} period={mode!=='daily'} onRetry={()=>{window.__nutritionRetries=(window.__nutritionRetries||0)+1;}}/>}</DiaryShell>);`;
 const result=await build({stdin:{contents:entry,resolveDir:process.cwd(),loader:'tsx'},bundle:true,write:false,platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'fixture',setup(b){b.onResolve({filter:/^next\/link$/},()=>({path:'link',namespace:'fixture'}));b.onLoad({filter:/.*/,namespace:'fixture'},()=>({contents:"import React from 'react';export default function Link({children,...p}){return React.createElement('a',p,children)}",loader:'js',resolveDir:process.cwd()}));if(before)b.onLoad({filter:/app\/review\/nutrition-(overview|panel)\.tsx$/},args=>({contents:execFileSync('git',['show','e3b1567:'+args.path.slice(process.cwd().length+1)],{encoding:'utf8'}),loader:'tsx'}));}}]});return result.outputFiles[0].text;
}
const browser=await chromium.launch({headless:true,executablePath:process.env.BROWSER_EXECUTABLE||'/usr/bin/chromium',args:['--no-sandbox']});
const results=[],errors=[];
try{
 for(const before of [true,false]){const js=await bundle(before);
 for(const width of [320,375,430,768,1024,1440])for(const mode of ['daily','weekly','monthly','detail']){
  const page=await browser.newPage({viewport:{width,height:920}});page.on('pageerror',error=>errors.push(error.message));
  await page.route('**/*',route=>{if(route.request().url().includes('/api/nutrition/summary'))return route.fulfill({json:view});if(route.request().url().startsWith('https://nutrition.fixture.invalid'))return route.fulfill({contentType:'text/html',body:`<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><style>${css}</style><div id="root"></div><script>${js}</script>`});return route.abort();});
  await page.goto('https://nutrition.fixture.invalid/?mode='+mode);await page.getByRole('heading',{name:mode==='detail'?'식사 기록':mode==='daily'?'오늘의 식사':mode==='weekly'?'주간 식단 리뷰':'월간 식단 리뷰',exact:true}).waitFor();
  if(mode==='detail')await page.locator(before?'.meal-nutrition-quick .wellness-metrics':'.meal-nutrition-quick .composition-list').waitFor();
  if(!before&&mode!=='detail'){await page.getByRole('button',{name:'식품 정보 다시 불러오기',exact:true}).click();assert.equal(await page.evaluate(()=>window.__nutritionRetries),1);}
  if(!before){assert.equal(await page.locator('.composition-list:visible').count(),mode==='detail'?1:3);if(mode!=='detail'){assert.equal(await page.locator('details[open]').count(),0);assert.ok(await page.getByText('식품 정보를 불러오지 못했어요',{exact:true}).count());}}
  const layout=await page.evaluate(()=>{const main=document.querySelector('main'),region=document.querySelector('.diary-scroll-region'),nav=document.querySelector('nav');return {overflow:Math.max(document.documentElement.scrollWidth-innerWidth,main.scrollWidth-main.clientWidth,region.scrollWidth-region.clientWidth),navItems:nav.querySelectorAll('a').length};});assert.ok(layout.overflow<=1,JSON.stringify({width,mode,before,...layout}));assert.equal(layout.navItems,4);
  const file=(before?'before':'after')+'-'+mode+'-'+width+'.png';await page.screenshot({path:out+'/'+file,fullPage:true});results.push({before,mode,width,...layout,screenshot:file});
  if(!before&&width===375&&mode==='detail'){await page.getByRole('button',{name:'식품 정보 다시 불러오기'}).count();await page.setViewportSize({width:375,height:420});const box=page.locator('.diary-scroll-region');await box.evaluate(el=>el.scrollTop=el.scrollHeight);await page.screenshot({path:out+'/after-short-viewport.png'});}
  if(!before&&width===1440&&mode==='daily'){await page.evaluate(()=>document.documentElement.style.fontSize='200%');assert.ok(await page.locator('h1').isVisible());await page.screenshot({path:out+'/after-text-200.png',fullPage:true});}
  await page.close();
 }
 }
 assert.deepEqual(errors,[]);await writeFile(out+'/browser.json',JSON.stringify({synthetic:true,liveServices:false,results,runtimeErrors:errors},null,2));console.log('Nutrition browser QA: '+results.length+' component/viewports passed; zero runtime errors.');
}finally{await browser.close();}
