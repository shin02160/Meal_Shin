import { digest } from './auth';
import type { PeriodInput } from './analysis-input';
import { isDate,timestamp } from './date';
import { indicatorVersion,sugarCriterionVersion } from './meal-indicators';
import type { Photo } from './notion';
import type { Period } from './period';
import type { FingerprintScope,Goal,ReportVersion } from './report-contracts';
import { getReport,listGoals } from './report-storage';
import { waterPresets,waterTargets } from './water-config';
import type { WaterRecord } from './water-contracts';
import { readWaterRange } from './water-store';

// Bump the algorithm when this projection or its evaluation rules change.
const rules={version:indicatorVersion,sugarCriterionVersion,timezone:'Asia/Seoul',fastMinutesExclusive:15,waterTargets,waterPresets};
const at=(value:string|null)=>value && !isDate(value) && Number.isFinite(timestamp(value)) ? new Date(timestamp(value)).toISOString() : value;
function canonical(value:unknown):unknown {
  if(typeof value==='string') return value.normalize('NFC').replace(/\r\n?/g,'\n');
  if(Array.isArray(value)) return value.map(canonical);
  if(value && typeof value==='object') return Object.fromEntries(Object.entries(value).filter(([,v])=>v!==undefined).sort(([a],[b])=>a.localeCompare(b)).map(([k,v])=>[k,canonical(v)]));
  return value;
}
const byId=<T extends {id:string}>(rows:readonly T[])=>[...rows].sort((a,b)=>a.id.localeCompare(b.id));
function photoIdentity(photo:Photo) {
  const url=photo.file?.url ?? photo.external?.url ?? '';
  try {
    const parsed=new URL(url);
    // Only Notion-managed uploads use expiring credentials; external URL queries can identify content.
    return {type:photo.type,url:photo.type==='file' ? parsed.origin+parsed.pathname : parsed.href};
  } catch {return {type:photo.type,url,name:photo.name ?? ''};}
}
export function expandedFingerprint(period:Pick<Period,'start'|'until'>,input:PeriodInput,water:WaterRecord[],goals:Goal[],dependencies:ReportVersion[]=[]) {
  const payload={period:{start:period.start,until:period.until},rules,
    meals:byId(input.meals).map(({updatedAt,...meal})=>{void updatedAt;return {...meal,start:at(meal.start),end:at(meal.end)};}),
    daily:byId(input.daily).map(({updatedAt,...review})=>{void updatedAt;return review;}),
    photos:byId(input.photos).map(row=>({id:row.id,files:row.files.map(photoIdentity).sort((a,b)=>JSON.stringify(a).localeCompare(JSON.stringify(b)))})),
    water:byId(water).map(({id,at:time,kind,amount,accuracy,include,mealIds})=>({id,at:at(time),kind,amount,accuracy,include,mealIds:[...mealIds].sort()})),
    goals:byId(goals.filter(goal=>['진행중','유지'].includes(goal.status))).map(({id,key,title,kind,criteria,status,approved,proposedAt,reportId})=>({id,key,title,kind,criteria,status,approved,proposedAt:at(proposedAt),reportId})),
    dependencies:byId(dependencies).map(({id,version,state,confirmedAt,feedback,draft,fingerprint})=>({id,version,state,confirmedAt:at(confirmedAt??''),feedback,draft,fingerprint})),
    quality:{...input.stats.quality,duplicateReviewDays:[...input.stats.quality.duplicateReviewDays].sort(),missingReviewDays:[...input.stats.quality.missingReviewDays].sort(),timeConflicts:[...input.stats.quality.timeConflicts].sort()},
  };
  return 'period-v2:'+digest(JSON.stringify(canonical(payload)));
}
export async function collectExpandedFingerprint(period:Period,input:PeriodInput,dependencyIds:string[]=[]) {
  const [water,goals,dependencies]=await Promise.all([
    readWaterRange(period.start,period.until),listGoals(),Promise.all([...new Set(dependencyIds)].sort().map(async id=>(await getReport(id)).row)),
  ]);
  // Page IDs preserve legacy criteria even when stable keys are missing; never infer links by name.
  const scope:FingerprintScope={version:2,waterIds:water.map(row=>row.id).sort(),dependencyIds:dependencies.map(row=>row.id).sort()};
  return {fingerprint:expandedFingerprint({start:period.start,until:period.until},input,water,goals,dependencies),scope};
}
export function validFingerprintScope(scope:FingerprintScope|undefined):scope is FingerprintScope {
  return !!scope && scope.version===2 && Array.isArray(scope.waterIds) && scope.waterIds.every(id=>typeof id==='string') &&
    Array.isArray(scope.dependencyIds) && scope.dependencyIds.every(id=>typeof id==='string');
}
