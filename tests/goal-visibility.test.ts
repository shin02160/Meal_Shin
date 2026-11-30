import assert from 'node:assert/strict';
import { test } from 'node:test';
import { notionDay } from '../lib/date';
import { publicGoals } from '../lib/period-reviews';
import { readGoalDashboard, readProgress, summarizeGoals } from '../lib/goal-progress';
import { periodFor } from '../lib/period';
import { hydrationGoalId } from '../lib/water-config';
import type { Page } from '../lib/notion';

test('Notion timestamps map to KST days while date-only values stay unchanged',()=>{
  assert.equal(notionDay('2026-11-29T15:00:00Z'),'2026-11-30');
  assert.equal(notionDay('2026-11-29T14:59:59Z'),'2026-11-29');
  assert.equal(notionDay('2026-11-30T00:00:00+09:00'),'2026-11-30');
  assert.equal(notionDay('2026-11-28'),'2026-11-28');
  assert.equal(notionDay('2026-02-30'),'');
  assert.equal(notionDay('invalid'),'');
});

test('tracker goals remain independent of linked draft reports, meals and water',async t=>{
  const previousEnv={...process.env};
  Object.assign(process.env,{NOTION_TOKEN:'test',NOTION_MEAL_LOG_DATA_SOURCE_ID:'meals',
    NOTION_DAILY_REVIEW_DATA_SOURCE_ID:'daily',NOTION_IMPROVEMENT_TRACKER_DATA_SOURCE_ID:'goals',
    NOTION_PERIOD_REVIEW_DATA_SOURCE_ID:'reports',NOTION_GOAL_PROGRESS_DATA_SOURCE_ID:'progress',
    NOTION_WATER_LOG_DATA_SOURCE_ID:'water'});
  const originalFetch=global.fetch;
  t.after(()=>{global.fetch=originalFetch;process.env=previousEnv;});
  const rich=(value:string)=>({rich_text:[{plain_text:value}]});
  const id=(n:number)=>'11111111-1111-1111-1111-'+String(n).padStart(12,'0');
  const report=id(100), food=Array.from({length:5},(_,i)=>id(i+1));
  const goals:Page[]=[...food,hydrationGoalId].map((goalId,i)=>({
    id:goalId,last_edited_time:'2026-11-30T00:00:00Z',properties:{
      '개선 목표':{title:[{plain_text:'목표 '+i}]},'목표 ID':rich(''),
      '목표 상태':{select:{name:'진행중'}},'실천 기준':rich('기준 '+i),
      '관련 리포트':{relation:i<5?[{id:report}]:[]},'최초 근거':rich('비공개 리포트 근거'),
    }}));
  const progress:Page[]=[];
  for(const day of ['2026-11-28','2026-11-29','2026-11-30']){
    for(const [i,goalId] of [...food,...(day<'2026-11-29'?[]:[hydrationGoalId])].entries()){
      progress.push({id:id(200+progress.length),last_edited_time:day+'T08:00:00Z',properties:{
        '평가 날짜':{date:{start:day}},'개선 목표':{relation:[{id:goalId}]},
        '달성 상태':{select:{name:i%2?'부분달성':'달성'}},'AI 평가 근거':rich(day+':'+goalId),
        '평가 기준 버전':rich('v1'),'관련 식단':{relation:[]},'관련 수분 기록':{relation:[]},
      }});
    }
  }
  const sources:Record<string,Page[]>={goals,progress,meals:[],daily:[],water:[]};
  type Filter={and?:Filter[];or?:Filter[];property?:string;relation?:{contains:string};checkbox?:{equals:boolean};select?:{equals:string};date?:Record<string,string>};
  const match=(row:Page,f:Filter|undefined):boolean=>{
    if(!f)return true;
    if(f.and)return f.and.every((x)=>match(row,x));
    if(f.or)return f.or.some((x)=>match(row,x));
    const p=f.property ? row.properties[f.property] : undefined;
    if(f.relation)return !!p?.relation?.some(x=>x.id===f.relation?.contains);
    if(f.checkbox)return p?.checkbox===f.checkbox.equals;
    if(f.select)return p?.select?.name===f.select.equals;
    if(f.date){const day=p?.date?.start??'';return !!day && Object.entries(f.date).every(([op,value])=>
      op==='on_or_after'?Date.parse(day)>=Date.parse(value as string):
      op==='before'?Date.parse(day)<Date.parse(value as string):notionDay(day)===value);}
    return true;
  };
  global.fetch=(async (input,init)=>{
    const url=new URL(String(input)),body=JSON.parse(String(init?.body??'{}'));
    if(url.pathname.includes('/query')){
      const source=url.pathname.split('/')[3];
      return Response.json({results:(sources[source]??[]).filter(row=>match(row,body.filter)),next_cursor:null});
    }
    if(url.pathname==='/v1/pages/'+report)return Response.json({
      id:report,parent:{data_source_id:'reports'},properties:{
        '분석 단위':{select:{name:'주간'}},'기간 키':rich('2026-W48'),
        '분석 버전':{number:1},'분석 상태':{select:{name:'AI 초안'}},
        'AI 분석 초안':rich('null'),'분석 근거':rich(JSON.stringify({sources:[],stats:{},weeklyRefs:[]})),
      }});
    throw Error('Unexpected request '+url.pathname);
  }) as typeof fetch;
  await t.test('AC01/02/06: 5,6,6 records map by day and goal relation, never blank goal keys',async()=>{
    assert.equal((await publicGoals()).length,6);
    const data=await readGoalDashboard('month','2026-11-30');
    for(const [day,count] of [['2026-11-28',5],['2026-11-29',6],['2026-11-30',6]] as const){
      assert.equal(data.entries.filter(e=>e.assessments.some(a=>a.day===day)).length,count);
      for(const goalId of food){
        const record=(await readProgress(goalId,day)).record;
        assert.equal(record?.goalId,goalId);assert.equal(record?.evidence,day+':'+goalId);
      }
    }
  });
  await t.test('AC03/10: an added tracker goal appears without any assessment or key',async()=>{
    goals.push({id:id(7),properties:{'개선 목표':{title:[{plain_text:'신규 목표'}]},'목표 상태':{select:{name:'진행중'}}}});
    assert.equal((await publicGoals()).length,7);
    const entry=(await readGoalDashboard('month','2026-11-30')).entries.find(e=>e.goalId===id(7))!;
    assert.equal(entry.latest,null);assert.equal(entry.assessments.length,0);
    goals.pop();
  });
  await t.test('AC04/05: absent water and absent meal records never remove tracker goals',async()=>{
    assert.equal(sources.water.length,0);assert.equal(sources.meals.length,0);
    assert.equal((await publicGoals()).length,6);
    assert.equal((await readGoalDashboard('week','2026-11-30')).entries.length,6);
  });
  await t.test('AC07: duplicate tracker rows never duplicate goals',async()=>{
    goals.push(goals[0]);assert.equal((await publicGoals()).length,6);goals.pop();
  });
  await t.test('AC08/09: weekly/monthly totals stay intact and pre-start water is excluded',async()=>{
    progress.push({id:id(999),properties:{'평가 날짜':{date:{start:'2026-11-28'}},
      '개선 목표':{relation:[{id:hydrationGoalId}]},'달성 상태':{select:{name:'달성'}}}});
    const monthly=await summarizeGoals(periodFor('monthly','2026-11'),'2026-11-30');
    const water=monthly.find(e=>e.goalId===hydrationGoalId)!;
    assert.deepEqual(water.summary.days.map(d=>d.day),['2026-11-29','2026-11-30']);
    assert.equal(water.summary.achieved,0);assert.equal(water.summary.partial,2);
    const weekly=await summarizeGoals(periodFor('weekly','2026-W49'),'2026-11-30');
    assert.equal(weekly.find(e=>e.goalId===food[0])?.summary.achieved,1);
    progress.pop();
  });
  await t.test('private source assessments remain hidden without removing their goal',async()=>{
    const row=progress[0];row.properties['관련 식단']={relation:[{id:id(888)}]};
    const data=await readGoalDashboard('month','2026-11-30');
    assert.equal(data.entries.length,6);
    assert(data.entries.find(e=>e.goalId===food[0])?.hiddenDays?.includes('2026-11-28'));
    const detail=await readProgress(food[0],'2026-11-28');
    assert.equal(detail.hidden,true);assert.equal(detail.record,null);
    row.properties['관련 식단']={relation:[]};
  });
  await t.test('KST timestamp assessment reads and summaries use the same relation/day mapping',async()=>{
    const row=progress.find(p=>p.properties['개선 목표'].relation?.[0].id===food[0] &&
      p.properties['평가 날짜'].date?.start==='2026-11-30')!;
    row.properties['평가 날짜']={date:{start:'2026-11-29T15:00:00Z'}};
    assert.equal((await readProgress(food[0],'2026-11-30')).record?.day,'2026-11-30');
    assert.equal((await readProgress(food[0],'2026-11-29')).record?.day,'2026-11-29');
    const entry=(await readGoalDashboard('week','2026-11-30')).entries.find(e=>e.goalId===food[0])!;
    assert.equal(entry.assessments.length,1);assert.equal(entry.assessments[0].day,'2026-11-30');
  });
});
