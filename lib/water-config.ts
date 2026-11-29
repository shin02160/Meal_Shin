export const hydrationGoalId = '4276d8c5-8de1-8163-b38a-f36908788bf6';
export const waterTargets = [
  {from:'2026-11-29',amount:1000,version:'hydration-v1-2026-11-29'},
] as const;
export const waterPresets = [
  {label:'물 한 컵',amount:180,kind:'물'},
  {label:'텀블러',amount:473,kind:'물'},
  {label:'텀블러 절반',amount:236.5,kind:'물'},
  {label:'아메리카노',amount:651,kind:'커피'},
  {label:'두유 한 팩',amount:190,kind:'두유·우유'},
] as const;
export const waterTargetFor = (day:string) => waterTargets.findLast(target=>target.from<=day) ?? null;
