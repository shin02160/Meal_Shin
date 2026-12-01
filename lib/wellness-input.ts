// Pure integration plans for the separately managed Notion/ChatGPT workflow.
// These functions never write to Notion and are not exposed as web mutation APIs.
import {HttpError} from './errors';
import {text,type Page} from './notion';
import type {Meal} from './contracts';
import {projectFeelings,caffeineSnapshot} from './wellness-phase2';
import {projectFood} from './food-store';
const activityNames=['식후 활동 여부','식후 활동 종류','식후 활동 시작','식후 활동 시간(분)','식후 활동 메모'];
export function mergeFeelingActivity(existing:Page,meal:Meal,patch:Page['properties']) {
 if(Object.keys(patch).some(name=>!activityNames.includes(name)))throw new HttpError(422,'식후 활동 속성만 병합할 수 있습니다.');
 const key=text(existing.properties['원본 키']?.rich_text);
 if(key!==meal.id+':feeling:1')throw new HttpError(409,'기존 원본 키가 같은 식사인지 확인해 주세요. 자동 병합하지 않습니다.');
 const merged={...existing,properties:{...existing.properties,...patch}};
 const row=projectFeelings([merged],[meal])[0];
 if(!row||!row.activityValid)throw new HttpError(422,row?.issues.join(' ')||'식단 관계를 확인해 주세요.');
 return merged;
}
export function planCaffeineConnection(water:Page,food:Page,confirmedAmount:boolean,recalculate=false) {
 if((water.properties['관련 식품']?.relation?.length??0)>1||water.properties['관련 식품']?.has_more)throw new HttpError(409,'음료 식품 관계는 최대 1개여야 합니다.');
 // Preserve a historical caffeine snapshot unless an explicit amount correction is requested.
 if(water.properties['카페인(mg)']?.number!==null&&water.properties['카페인(mg)']?.number!==undefined&&!recalculate)return {id:water.id,changed:false,properties:water.properties};
 const amount=water.properties['섭취량(mL)']?.number;
 if(typeof amount!=='number')throw new HttpError(422,'기존 음료량이 미확인입니다.');
 const item=projectFood(food);
 const snapshot=caffeineSnapshot({basis:item.basis,unit:item.unit,brand:item.brand,caffeine:item.caffeine??null,caffeineSource:item.caffeineSource??''},amount,'mL',!confirmedAmount);
 const basis='제품 기준 '+item.basis+item.unit+' × 기존 음료량 '+amount+'mL. '+(confirmedAmount?'실제 섭취량 확인. ':'기본 용량/부분 섭취·균일 농도 가정 추정. ')+(item.caffeineSource??'출처 미확인');
 return {id:water.id,changed:true,properties:{...water.properties,'관련 식품':{relation:[{id:food.id}]},'카페인(mg)':{number:snapshot.value},'카페인 정확도':{select:{name:snapshot.accuracy}},'카페인 산정 근거':{rich_text:[{plain_text:basis}]}},notice:'기존 Water Log ID에만 적용하는 병합 계획입니다. 자동화는 ID·버전을 재검증하고 직렬화한 뒤 저장·재조회해야 합니다.'};
}

