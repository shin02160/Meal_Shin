import type {SleepSyncInput} from '../lib/sleep-health-contracts';
export const healthNow=Date.parse('2026-12-03T07:00:00+09:00');
export function sleepInput():SleepSyncInput {
 const samples=[['00:00','05:15','inBed'],['00:05','02:05','core'],['02:05','03:05','deep'],['03:05','03:15','awake'],['03:15','04:15','rem'],['04:15','05:05','core']].map(([start,end,stage])=>({start:'2026-12-03T'+start+':00+09:00',end:'2026-12-03T'+end+':00+09:00',stage,sourceKind:'appleWatch',sourceId:'sample-watch'}));
 return {schemaVersion:1,requestId:'sample-request-001',targetSleepDate:'2026-12-03',timeZone:'Asia/Seoul',windowStart:'2026-12-01T07:00:00+09:00',windowEnd:'2026-12-03T06:50:00+09:00',collectedAt:'2026-12-03T07:00:00+09:00',samples} as SleepSyncInput;
}
