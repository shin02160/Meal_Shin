import {sleepDayLinks} from './sleep-health-links';
import {sharedMealsRange} from './food-store';
import {readFeelings} from './wellness-store';
import {sleepAutomaticFields,sleepManualFields} from './sleep-health-contracts';
import {notion,queryNotion,type Page} from './notion';
import {HttpError} from './errors';
import {shiftDate,timestamp,notionDay} from './date';
import {section,wellnessSchema,sleepSource,calendarSource,readPhase2,readCaffeine} from './wellness-store';
import {projectSleep,sleepSummary,projectExercise,caffeineBeforeSleep,activityPatterns,compareGroups} from './wellness-phase3';
import {nutritionRange} from './food-store';
import {readWaterRange} from './water-store';
import {waterPeriodSummary} from './water-summary';
import {readReportBody} from './report-body';
import {publicGoals} from './period-reviews';
import type {ReportBodyBlock} from './report-body-contracts';
export const sleepFields=sleepManualFields;
export const exerciseFields={Name:'title',Status:'select',Start:'date',End:'date','All Day':'checkbox','Source Calendar Name':'rich_text',Description:'rich_text'};
export async function readSleep(start:string,end:string) {
 await wellnessSchema(sleepSource(),sleepFields);
 const pages=await queryNotion(sleepSource(),{...sleepFields,...sleepAutomaticFields},undefined);
 return sleepSummary(projectSleep(pages),start,end);
}
export async function readExercise(start:string,end:string) {
 await wellnessSchema(calendarSource(),exerciseFields);
 const pages=await queryNotion(calendarSource(),exerciseFields,{and:[{property:'Start',date:{on_or_after:start}},{property:'Start',date:{before:shiftDate(end,1)}},{or:[{property:'Source Calendar Name',rich_text:{equals:'운동'}},{property:'Name',title:{contains:'필라테스'}},{property:'Name',title:{equals:'운동'}}]}]});
 return {rows:projectExercise(pages,start,end),confirmedCount:null,confirmedMinutes:null,linked:false,notice:'캘린더 일정 기반입니다. 완료 상태도 실제 수행을 독립적으로 증명하지 않습니다. 수행 확인 상세 DB는 미연결이며 주 2회 목표 달성을 판정하지 않습니다.'};
}
export function bodyFeedback(blocks:ReportBodyBlock[]) {
 const sessions=new Map<string,{section:string;text:string}[]>();
 const directions:string[]=[];let heading='';
 const visit=(list:ReportBodyBlock[])=>{for(const block of list){
  if(block.type.startsWith('heading_'))heading=block.text;
  if(block.type==='table_row'&&block.cells?.length){const session=block.cells[0].match(/(\d+)\s*회차/)?.[1];if(session){if(!sessions.has(session))sessions.set(session,[]);sessions.get(session)!.push({section:heading,text:block.cells.slice(1).join(' · ')});}}
  if(/앞으로의 운동 방향/.test(heading)&&['numbered_list_item','bulleted_list_item'].includes(block.type))directions.push(block.text);
  visit(block.children);
 }};
 visit(blocks);
 return {sessions:[...sessions].map(([session,feedback])=>({session:Number(session),feedback})),directions};
}
export async function readBodyFeedback() {
 const id=process.env.NOTION_BODY_FEEDBACK_PAGE_ID||'41a6d8c5-8de1-8178-9759-ef97f8ba9b26';
 const page=await notion<Page&{archived?:boolean;in_trash?:boolean}>('/pages/'+encodeURIComponent(id));
 if(page.archived||page.in_trash)throw new HttpError(409,'체형 피드백 원본의 보관 상태를 확인해 주세요.');
 const body=await readReportBody(id);
 return {id,...bodyFeedback(body),shootingDate:null,notice:'실제 촬영일과 원본 사진 첨부는 별도 확인이 필요합니다. 정리일을 촬영일로 대체하지 않습니다. 강사 의견이며 자동 자세 진단이나 측정 수치가 아닙니다.'};
}
export async function readWellness(start:string,end:string) {
 const [phase2,sleep,exercise,body,nutrition,water,goalEvidence]=await Promise.all([
  readPhase2(start,end),section(()=>readSleep(start,end)),section(()=>readExercise(start,end)),section(readBodyFeedback),
  section(()=>nutritionRange(start,end)),section(async()=>waterPeriodSummary(await readWaterRange(start,shiftDate(end,1)),start,shiftDate(end,1))),section(publicGoals)
 ]);
 const sleepCaffeine=await section(async()=>{
  if(!sleep.data)throw new HttpError(502,'수면 기록을 조회한 뒤 취침 전 카페인을 비교할 수 있습니다.');
  const valid=sleep.data.rows.map(row=>({...row,bed:row.measured?.syncState==='complete'?row.measured.measuredStart:row.bed})).filter(row=>!row.nap&&!row.issues.length&&Number.isFinite(timestamp(row.bed)));
  if(!valid.length)return [];
  const earliest=Math.min(...valid.map(row=>timestamp(row.bed)))-86400000;
  const from=new Date(earliest+32400000).toISOString().slice(0,10);
  const drinks=await readCaffeine(from,end);
  return caffeineBeforeSleep(drinks.rows,valid);
 });
 const sleepRelations=await section(async()=>{
  if(!sleep.data)throw new HttpError(502,'수면을 조회한 뒤 관련 날짜를 연결할 수 있습니다.');
  if(!sleep.data.rows.length)return [];
  const from=shiftDate(start,-2),to=shiftDate(end,1);
  const [drinks,waters,events,feelings,meals]=await Promise.all([readCaffeine(from,to),readWaterRange(from,shiftDate(to,1)),readExercise(from,to),readFeelings(from,to),sharedMealsRange(from,to)]);
  return sleepDayLinks(sleep.data.rows,drinks.rows,waters,events.rows,feelings.rows,meals);
 });
 const patterns=phase2.feelings.data?activityPatterns(phase2.feelings.data.rows,phase2.feelings.data.summary.totalMeals):[];
 const pairs=sleepCaffeine.data??[];
 const observations=(late:boolean)=>pairs.filter(row=>row.satisfaction!==null&&row.unknown===0&&row.lastAt&&((timestamp(row.bed)-timestamp(row.lastAt)<21600000)===late)).map(row=>({value:row.satisfaction!,day:row.day,sourceIds:[row.sleepId,...row.matchedIds],estimated:row.estimated>0}));
 const caffeinePattern=compareGroups('취침 전 카페인 기록 시각과 수면 만족도',observations(true),observations(false),pairs.filter(row=>row.satisfaction===null||row.unknown>0||!row.lastAt).length+(sleep.data?.missingDays??0),'마지막 기록이 취침 전 6시간 이내','마지막 기록이 취침 전 6~24시간');
 const activeGoal=goalEvidence.data?.find(goal=>['진행중','유지'].includes(goal.status)&&goal.criteria.trim());
 const suggestions=[...(activeGoal?[{text:activeGoal.title+' · '+activeGoal.criteria,sourceId:activeGoal.id,date:notionDay(activeGoal.proposedAt)||null}]:[]),...(body.data?.directions.map(text=>({text,sourceId:body.data!.id,date:null as string|null}))??[])].slice(0,3);
 return {start,end,phase2,sleep,exercise,body,nutrition,water,goalEvidence,sleepCaffeine,sleepRelations,patterns:[...patterns,{...caffeinePattern,orderNotice:'6시간은 화면의 비교 그룹 정의이며 건강 기준이 아닙니다. 취침 전 24시간의 시간 확인 음료만 연결하고 미기록을 무섭취로 보지 않습니다.'}],
 suggestions,
 fetchedAt:new Date().toISOString()};
}
export type WellnessView=Awaited<ReturnType<typeof readWellness>>;
