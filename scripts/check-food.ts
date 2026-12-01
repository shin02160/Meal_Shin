import { foodFields,foodSource,intakeFields,intakeSource,foodLibrary,nutritionRange,validateFoodSchema } from '../lib/food-store';
import { isDate,todayKst } from '../lib/date';
async function main() {
  const day=process.argv[2]??todayKst();
  if(!isDate(day)||day<'1901-01-01'||day>'9998-12-30') throw new Error('날짜를 YYYY-MM-DD로 입력해 주세요.');
  await validateFoodSchema(foodSource(),foodFields);
  await validateFoodSchema(intakeSource(),intakeFields);
  const library=await foodLibrary();
  const result=await nutritionRange(day,day);
  console.log(JSON.stringify({date:day,foodCount:library.foods.length,usageError:library.usageError,nutritionError:result.nutritionError,linkedMeals:result.meals.length,rhythm:{valid:result.rhythm.valid,average:result.rhythm.average,fast:result.rhythm.fast,missing:result.rhythm.missing,invalid:result.rhythm.invalid},subtotal:result.subtotal},null,2));
  if(library.usageError||result.nutritionError) process.exitCode=1;
}
main().catch(error=>{console.error(error instanceof Error?error.message:'조회 실패');process.exitCode=1;});

