import {nutritionJobStates} from './nutrition-job-state';
import {todayKst} from './date';
import {nutritionMeal} from './nutrition-automation';
import {mealNutrition} from './nutrition';
import {intakesFor,withFoodReferences} from './food-store';
import { isDate } from './date';
import { HttpError,json } from './errors';
import { foodLibrary,nutritionRange } from './food-store';
import { periodFor } from './period';
export async function nutritionApi(request:Request,path:string[]) {
  if(request.method!=='GET') return json({error:'영양 기록과 식품 라이브러리는 조회만 가능합니다.'},405,{Allow:'GET'});
  if(path.length===3&&path[1]==='meals'){const meal=await nutritionMeal(path[2]);const items=await withFoodReferences(await intakesFor([meal.id]));const states=await nutritionJobStates([meal],items);return json({...mealNutrition(meal,items),job:states.get(meal.id)??null});}
  if(path.length!==2) throw new HttpError(404,'요청한 페이지를 찾을 수 없습니다.');
  if(path[1]==='library') return json(await foodLibrary());
  if(path[1]==='summary') {
    const query=new URL(request.url).searchParams;
    const date=query.get('date'),from=query.get('from'),to=query.get('to');
    if(from!==null||to!==null){if(date!==null||!from||!to||!isDate(from)||!isDate(to)||from>to||to>todayKst()||Date.parse(to)-Date.parse(from)>366*86400000)throw new HttpError(400,'영양 조회 범위를 확인해 주세요.');return json(await nutritionRange(from,to));}
    if(date!==null) {
      if(!isDate(date)||date<'1901-01-01'||date>'9998-12-30') throw new HttpError(400,'조회 날짜를 확인해 주세요.');
      return json(await nutritionRange(date,date));
    }
    const period=periodFor(query.get('type'),query.get('key'));
    return json(await nutritionRange(period.start,period.end>todayKst()?todayKst():period.end));
  }
  throw new HttpError(404,'요청한 페이지를 찾을 수 없습니다.');
}

