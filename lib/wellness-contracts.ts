export type Feeling={id:string;mealId:string;day:string;at:string|null;fullness:string|null;satisfaction:number|null;conditions:string[];memo:string;key:string;activity:string;activityKinds:string[];activityStart:string|null;activityMinutes:number|null;activityMemo:string;activityValid:boolean;issues:string[]};
export type CaffeineRecord={id:string;at:string;day:string;kind:string;amount:number|null;foodId:string|null;caffeine:number|null;accuracy:string;basis:string;issues:string[]};
export type SleepEpisode={id:string;key:string;bed:string|null;wake:string|null;day:string;interval:number|null;actual:number|null;satisfaction:number|null;awakenings:number|null;accuracy:string;memo:string;nap:boolean;issues:string[];overlap:boolean};
export type ExerciseEvent={id:string;name:string;start:string;end:string|null;status:string;calendar:string;allDay:boolean;scheduledMinutes:number|null;performed:false};
export type Section<T>={data:T|null;error:string;fetchedAt:string};
