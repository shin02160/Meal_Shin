import type {QuickRecord} from '../../../lib/quick-record-contracts';
export type LocalPhoto={id:string;file:File};
export type LocalDraft={id:string;record:QuickRecord;files:LocalPhoto[];pending?:{url:string;body:Record<string,unknown>};savedAt:string};
function database(){return new Promise<IDBDatabase>((resolve,reject)=>{const r=indexedDB.open('meal-note-quick-private-v1',2);r.onupgradeneeded=()=>{if(!r.result.objectStoreNames.contains('drafts'))r.result.createObjectStore('drafts',{keyPath:'id'});if(!r.result.objectStoreNames.contains('water'))r.result.createObjectStore('water');};r.onsuccess=()=>resolve(r.result);r.onerror=()=>reject(new Error('이 기기에서 초안을 보관할 수 없습니다. 화면을 닫기 전에 원본을 보관해 주세요.'));});}
async function transaction<T>(mode:IDBTransactionMode,run:(store:IDBObjectStore)=>IDBRequest<T>,name='drafts'){const db=await database();try{return await new Promise<T>((resolve,reject)=>{const tx=db.transaction(name,mode),r=run(tx.objectStore(name));let result:T;r.onsuccess=()=>{result=r.result;};tx.oncomplete=()=>resolve(result);tx.onerror=()=>reject(new Error('초안을 보관할 수 없습니다.'));tx.onabort=()=>reject(new Error('초안 보관이 중단됐습니다.'));});}finally{db.close();}}
export const saveLocalDraft=(value:LocalDraft)=>transaction('readwrite',s=>s.put(value));
export const readLocalDraft=(id:string)=>transaction<LocalDraft|undefined>('readonly',s=>s.get(id));
export const allLocalDrafts=()=>transaction<LocalDraft[]>('readonly',s=>s.getAll());
export const clearLocalDrafts=()=>Promise.all([transaction('readwrite',s=>s.clear()),transaction('readwrite',s=>s.clear(),'water')]);
export const removeLocalDraft=(id:string)=>transaction('readwrite',s=>s.delete(id));

export type LocalWaterRequest={requestId:string;at:string;kind:string;amount:number|null;accuracy:string;include:boolean;memo:string};
export const readLocalWater=()=>transaction<LocalWaterRequest|undefined>('readonly',s=>s.get('pending'),'water');
export const saveLocalWater=(v:LocalWaterRequest)=>transaction('readwrite',s=>s.put(v,'pending'),'water');
export const clearLocalWater=()=>transaction('readwrite',s=>s.delete('pending'),'water');
