export const waterKinds = ['물','탄산수','차','커피','두유·우유','주스·기타','주류','국물'] as const;
export const waterAccuracies = ['확인값','추정값','미확인'] as const;
export type WaterRecord = {
  id:string; revision:string; title:string; at:string;
  kind:typeof waterKinds[number]; amount:number|null; accuracy:typeof waterAccuracies[number];
  include:boolean; mealIds:string[]; memo:string;
};
export type WaterInput = Pick<WaterRecord,'at'|'kind'|'amount'|'accuracy'|'include'|'mealIds'|'memo'>;
export type WaterWriteResult = {
  saved:true; recordId:string; syncPending:boolean; warnings:string[];
};
