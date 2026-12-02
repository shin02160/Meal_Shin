import {shiftDate} from './date';
import {readPhase2,section} from './wellness-store';
import {readSleep} from './wellness-overview';
import {readWaterRange} from './water-store';
import {waterPeriodSummary} from './water-summary';
import {nutritionRange} from './food-store';
// Shared-only read models. Deliberately excludes private exercise/body and AI review data.
export async function readWellnessSummary(start:string,end:string) {
 const [phase2,sleep,water,nutrition]=await Promise.all([
  readPhase2(start,end),section(()=>readSleep(start,end)),
  section(async()=>waterPeriodSummary(await readWaterRange(start,shiftDate(end,1)),start,shiftDate(end,1))),
  section(()=>nutritionRange(start,end)),
 ]);
 return {start,end,phase2,sleep,water,nutrition};
}
export type WellnessSummaryView=Awaited<ReturnType<typeof readWellnessSummary>>;
