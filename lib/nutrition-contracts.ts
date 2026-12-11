export const nutrientNames = ['열량(kcal)','탄수화물(g)','단백질(g)','지방(g)','당류(g)','나트륨(mg)','식이섬유(g)','포화지방(g)','트랜스지방(g)','콜레스테롤(mg)'] as const;
export type Nutrient = typeof nutrientNames[number];
export type Nutrients = Record<Nutrient,number|null>;
export type Food = {id:string;name:string;brand:string;aliases:string;basis:number|null;unit:string;description:string;accuracy:string;source:string;checked:string|null;note:string;nutrition:Nutrients;lastUsed?:string;favorite?:boolean;caffeine?:number|null;caffeineSource?:string};
export type Intake = {id:string;mealId:string;foodId:string|null;name:string;amount:number|null;unit:string;accuracy:string;nutritionAccuracy:string;basis:string;key:string;groups:string[];nutrition:Nutrients;consumptionBasis?:'provided'|'consumed'|'unknown';integrity?:import('./nutrition-integrity').Integrity};
export type NutrientSubtotal = {value:number|null;known:number;missing:number;estimated:number};

