import { shiftDate, timestamp } from './date';
import { HttpError } from './errors';

type IndicatorMeal = {id:string;date:string;category:string;start:string;end:string|null;title:string;foods:string};
export const indicatorVersion = 'meal-indicators-1';
export const sugarCriterionVersion = 'sugar-keywords-1.1';
const mainCategories = ['아침','점심','저녁'];
const percentage = (count:number,total:number) => total ? Math.round(count/total*1000)/10 : null;

export function sugarEvidence(foods:string) {
  const parts = foods.split(/[\n,·+;]/).map(part=>part.trim()).filter(Boolean);
  let confirmed = 0;
  let uncertain = 0;
  for (const part of parts) {
    const remaining = part
      // Honor an explicit negative before the positive "시럽 추가" keyword test.
      .replace(/시럽\s*(?:추가\s*)?(?:없음|없는|미첨가)/g,'')
      .replace(/(?:일반\s*)?(?:사과|귤|바나나|딸기|포도|과일)/g,'')
      .replace(/(?:기본\s*)?(?:아이스\s*)?아메리카노/g,'')
      .replace(/(?:시럽\s*(?:없음|없는|미첨가)|무시럽)\s*(?:카페\s*)?라떼/g,'')
      .replace(/(?:카페\s*)?라떼\s*\(?(?:시럽\s*(?:없음|미첨가)|무시럽)\)?/g,'')
      .replace(/(?:무가당|제로)\s*(?:두유|음료|콜라|탄산수)/g,'');
    if (/저당|당류\s*(?:미확인|확인\s*필요)/.test(remaining)) uncertain++;
    if (/에그\s*타르트|롤\s*케이크|케이크|도넛|쿠키|초콜릿|단팥|소보루|러스크|빼빼로|마카롱|아이스크림|밀크티|바닐라\s*라떼|카라멜\s*라떼|가당\s*(?:음료|두유)|시럽\s*추가/.test(remaining)) confirmed++;
  }
  return {confirmed,uncertain};
}

export function mealIndicators(meals:readonly IndicatorMeal[],range:{start:string;until:string}) {
  // A page repeated across pagination is one record, never a second meal/dessert.
  const pages=new Map<string,IndicatorMeal>();
  const signature=(meal:IndicatorMeal)=>JSON.stringify([meal.date,meal.category,meal.title,meal.foods,meal.start,meal.end]);
  for(const meal of meals.filter(meal=>meal.date>=range.start && meal.date<range.until)){
    const previous=pages.get(meal.id);
    if(previous && signature(previous)!==signature(meal))throw new HttpError(409,'같은 원본의 집계 내용이 다릅니다. 다시 조회해 주세요.');
    pages.set(meal.id,meal);
  }
  const selected=[...pages.values()];
  const main = selected.filter(meal=>mainCategories.includes(meal.category) && !/미섭취|결식/.test(meal.category+' '+meal.title));
  const courses = main.filter(meal=>/코스|오마카세/.test(meal.title+' '+meal.foods));
  const valid = main.filter(meal=>!courses.includes(meal) &&Number.isFinite(timestamp(meal.start)) && Number.isFinite(timestamp(meal.end)) &&
    timestamp(meal.end)>=timestamp(meal.start));
  const fast = valid.filter(meal=>timestamp(meal.end)-timestamp(meal.start)<15*60000);
  const days = [];
  for(let day=range.start;day<range.until;day=shiftDate(day,1)) {
    const records=selected.filter(meal=>meal.date===day);
    const trace=records.map(meal=>({id:meal.id,category:meal.category,text:meal.foods || meal.title,...sugarEvidence(meal.foods || meal.title)}));
    const evidence=trace;
    days.push({
      day,records:records.length,
      sugar:evidence.reduce((sum,item)=>sum+item.confirmed,0),
      uncertain:evidence.reduce((sum,item)=>sum+item.uncertain,0),
      trace,
      status:!records.length?'미등록' as const:evidence.some(item=>item.uncertain>0)?'불명확' as const:evidence.reduce((sum,item)=>sum+item.confirmed,0)>1?'기록상 초과' as const:'후보' as const,
      missingMain:mainCategories.filter(category=>!records.some(meal=>meal.category===category)),
    });
  }
  return {
    version:indicatorVersion,
    counts:{main:main.length,other:selected.filter(meal=>!mainCategories.includes(meal.category) && !/미섭취|결식/.test(meal.category+' '+meal.title)).length,skipped:selected.filter(meal=>/미섭취|결식/.test(meal.category+' '+meal.title)).length},
    exclusions:main.filter(meal=>!valid.includes(meal)).map(meal=>({id:meal.id,reason:courses.includes(meal)?'코스 식사':!Number.isFinite(timestamp(meal.end))?'종료 시각 누락':'시각 오류'})),
    speed:{fast:fast.length,valid:valid.length,main:main.length,rate:percentage(fast.length,valid.length),
      recordingRate:percentage(valid.length,main.length),invalid:main.length-valid.length,target:25},
    sugar:{candidateDays:days.filter(day=>day.records>0 && day.sugar<=1 && day.uncertain===0).length,
      overDays:days.filter(day=>day.sugar>1).length,uncertainDays:days.filter(day=>day.uncertain>0).length,
      unrecordedDays:days.filter(day=>!day.records).length,unverifiedDays:days.length,targetDays:5,provisional:true},
    speedByCategory:mainCategories.map(category=>{const rows=valid.filter(meal=>meal.category===category);return {category,valid:rows.length,fast:rows.filter(meal=>timestamp(meal.end)-timestamp(meal.start)<15*60000).length};}),
    fastMeals:fast.map(meal=>({id:meal.id,date:meal.date,category:meal.category,minutes:(timestamp(meal.end)-timestamp(meal.start))/60000})),
    composition:{
      main:main.length,
      protein:main.filter(meal=>/계란|달걀|두유|두부|닭|소고기|돼지|생선|연어|참치|오리|콩|새우/.test(meal.foods)).length,
      vegetables:main.filter(meal=>/샐러드|채소|야채|상추|양배추|오이|당근|브로콜리|시금치|나물/.test(meal.foods)).length,
    },
    days,
  };
}
export type MealIndicators = ReturnType<typeof mealIndicators>;
