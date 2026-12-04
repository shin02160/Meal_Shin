export const sleepStages=['inBed','awake','core','deep','rem','asleepUnspecified'] as const;
export type SleepStage=typeof sleepStages[number];
export type TimelineStage=Exclude<SleepStage,'inBed'>|'gap';
export type SleepSample={start:string;end:string;stage:SleepStage;sourceKind:'appleWatch'|'appleHealth'|'unknown';sourceId?:string;sampleId?:string};
export type SleepSyncInput={schemaVersion:1;requestId:string;collectionPath?:'appleHealth';confirmReduction?:boolean;targetSleepDate:string;timeZone?:string;windowStart:string;windowEnd:string;collectedAt:string;samples:SleepSample[]};
export type SleepSegment={start:string;end:string;stage:TimelineStage};
export type SleepMetrics={asleepMinutes:number;coreMinutes:number|null;deepMinutes:number|null;remMinutes:number|null;unspecifiedMinutes:number;awakeMinutes:number|null;awakeningCount:number|null;efficiencyPercent:number|null};
export type MeasuredSleep={sleepDate:string;measuredStart:string;measuredEnd:string;timeZone:string;source:'Apple Watch'|'Apple 건강';collectionPath?:'appleHealth';deviceVerification?:'identified'|'unverified';syncState:'complete'|'partial';metrics:SleepMetrics;timeline:{v:1;segments:SleepSegment[]};warnings:string[]};
export type SleepSyncResult={status:'created'|'updated'|'unchanged'|'no_data'|'kept_existing';sleepDate:string;syncState:'complete'|'partial'|null;metrics:SleepMetrics|null;warnings:string[];syncedAt:string|null;persisted?:boolean;validationState?:'pending'|'validated'};
export const sleepAutomaticFields={'수면 날짜':'date','측정 수면 시작':'date','측정 수면 종료':'date','측정 실제 수면(분)':'number','측정 중간 각성 횟수':'number','코어 수면(분)':'number','깊은 수면(분)':'number','REM 수면(분)':'number','단계 미분류 수면(분)':'number','각성 시간(분)':'number','수면 효율(%)':'number','수면 구간 JSON':'rich_text','측정 시간대':'rich_text','수집 출처':'select','동기화 키':'rich_text','동기화 상태':'select','최종 동기화 일시':'date'};
export const sleepManualFields={'기록명':'title','취침':'date','기상':'date','실제 수면(분)':'number','중간 각성 횟수':'number','수면 만족도':'number','기록 정확도':'select','메모':'rich_text','원본 키':'rich_text'};
export const SLEEP_SESSION_GAP_MINUTES=90;
export const SLEEP_MANUAL_WAKE_TOLERANCE_MINUTES=90;

// Operational coverage gate when no inBed bounds exist; not a health target.
export const SLEEP_MIN_UNBOUNDED_COMPLETE_MINUTES=180;

// validationState describes provenance; validated syntax never implies a verified device.
export type SleepValidationResult={status:'validated'|'no_data'|'validation_pending';dryRun:boolean;persisted:false;validationState:'pending'|'validated'|'no_data';measurement:MeasuredSleep|null;warnings:string[];syncedAt?:null};
