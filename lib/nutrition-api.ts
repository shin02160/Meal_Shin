import { isDate } from './date';
import { HttpError,json } from './errors';
import { foodLibrary,nutritionRange } from './food-store';
import { periodFor } from './period';
export async function nutritionApi(request:Request,path:string[]) {
  if(request.method!=='GET') return json({error:'영양 기록과 식품 라이브러리는 조회만 가능합니다.'},405,{Allow:'GET'});
  if(path.length!==2) throw new HttpError(404,'요청한 페이지를 찾을 수 없습니다.');
  if(path[1]==='library') return json(await foodLibrary());
  if(path[1]==='summary') {
    const query=new URL(request.url).searchParams;
    const date=query.get('date');
    if(date!==null) {
      if(!isDate(date)||date<'1901-01-01'||date>'9998-12-30') throw new HttpError(400,'조회 날짜를 확인해 주세요.');
      return json(await nutritionRange(date,date));
    }
    const period=periodFor(query.get('type'),query.get('key'));
    return json(await nutritionRange(period.start,period.end));
  }
  throw new HttpError(404,'요청한 페이지를 찾을 수 없습니다.');
}

