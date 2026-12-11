import {SourceReference} from './source-reference';
import type {CompositionItem} from './composition-summary-model';
import type {Intake} from '../../lib/nutrition-contracts';
import {intakeIntegrity} from '../../lib/nutrition-integrity';
export function MealComposition({items,compact=false}:{items:CompositionItem[];compact?:boolean}){
 if(!items.length)return <p className="diary-small">메뉴별 상세 정보가 아직 등록되지 않았어요</p>;
 return <ul className="composition-list">{items.map(item=>{const state=item.integrity??intakeIntegrity({...item,mealId:'',foodId:null,amount:null,unit:'',accuracy:'미확인',nutritionAccuracy:'미확인',basis:'',key:'',nutrition:{} as Intake['nutrition']});
 return <li key={item.id}><div className="composition-heading"><strong>{item.name}</strong><span className="composition-status">{state.compositionStatus==='confirmed'?'구성 확인':state.compositionStatus==='partial'?'구성 일부 확인':'구성 미확인'} · {state.sourceStatus==='verified'?'자료 확인':state.sourceStatus==='reference'?'참고 자료':'자료 미확인'}</span></div>
 <p>{item.groups.length?item.groups.join(' · '):'식품군 미확인'} <span className="diary-small">· {state.consumptionLabel}</span></p>
 {!compact&&<p className="diary-small">{state.foodLinkStatus==='linked'?'식품 연결됨':state.foodLinkStatus==='unlinked'?'식품 미연결':'식품 조회 불가'} · {state.recordStatus==='verified'?'기록 확인':state.recordStatus==='partial'?'일부 저장':'기록 확인 필요'}</p>}{state.foodLinkStatus==='unavailable'?<p role="alert">식품 정보를 불러오지 못했어요</p>:!compact&&<p className="diary-small">{state.food?'연결 식품: '+state.food.name:'식품 미연결'}{state.food?.checked?' · 확인일: '+state.food.checked:''}</p>}
 {!compact&&<><SourceReference source={state.food?.source||''} name={state.food?.name||item.name}/><p className="diary-small">섭취 정확도: {item.accuracy||'미확인'} · 영양 정확도: {item.nutritionAccuracy||'미확인'}</p><p className="composition-basis">{item.basis||'산정 근거 미입력'}</p></>}
 </li>;})}</ul>;
}
