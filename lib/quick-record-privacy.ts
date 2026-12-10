// Pure shared-reader boundary. Must remain active when Quick Record is OFF.
export const quickPrivateMarker='[meal-note:quick-private:v1]';
export const quickMetaStart='\n[meal-note:quick:v1]\n';
export const quickMetaEnd='\n[/meal-note:quick:v1]';
export const isQuickPrivate=(memo:string)=>memo.includes(quickPrivateMarker);
export function stripQuickMetadata(memo:string){const index=memo.indexOf(quickMetaStart);return (index<0?memo:memo.slice(0,index)).replaceAll(quickPrivateMarker,'').trimEnd();}
export function quickMetadata<T>(memo:string):T|null{const i=memo.indexOf(quickMetaStart);if(i<0)return null;const end=memo.indexOf(quickMetaEnd,i);if(end<0||memo.indexOf(quickMetaStart,i+1)>=0)throw new Error('INVALID_QUICK_METADATA');return JSON.parse(memo.slice(i+quickMetaStart.length,end)) as T;}
export function withQuickMetadata(memo:string,value:unknown){if(memo.includes(quickMetaStart))quickMetadata(memo);return stripQuickMetadata(memo)+quickMetaStart+JSON.stringify(value)+quickMetaEnd;}
