import type {Feeling} from '../../lib/wellness-contracts';
import {compositionCopy,experienceCopy,scopedExperiences,type CompositionMeal} from './composition-summary-model';
export function CompositionSummary({meals,mode='daily',experiences=[],experienceError='',showExperience=false}:{meals:CompositionMeal[];mode?:'daily'|'meal'|'period';experiences?:Feeling[];experienceError?:string;showExperience?:boolean}){
 if(meals.length&&meals.every(meal=>meal.notApplicable))return <p className="diary-small">명시적 미섭취 기록이에요. 식사 구성 요약에서 제외하며 실제 섭취로 해석하지 않아요.</p>;
 const model=compositionCopy(meals,mode==='period');
 return <div className={'meal-composition-summary mode-'+mode}>
 {!meals.length?<p>식사 기록 없음</p>:<>
 {model.groups.length>0&&(mode==='meal'?<ul className="composition-chips" aria-label="이 식사의 식품군">{model.groups.map(group=><li key={group.key}>{group.label}</li>)}</ul>:<div className="composition-group-grid">{model.groups.map(group=><article className={'composition-group group-'+group.key} key={group.key}><h4>{group.label}</h4><p className="composition-representatives">{mode==='period'?'구성 확인 '+group.meals+'식사':group.names.slice(0,2).join(' · ')+(group.names.length>2?' 외 '+(group.names.length-2)+'종':'')}</p></article>)}</div>)}
 {mode!=='meal'&&<h4 className="composition-reflection-title">{mode==='period'?'기간 돌아보기':'식사 돌아보기'}</h4>}
 <p className="composition-reflection">{model.sentence}</p>
 {model.missing&&model.groups.length>0&&<p className="diary-small">일부 메뉴의 구성 정보 미확인 · 확인된 식품군만 표시했어요.</p>}
 <p className="diary-small composition-consumption">{model.consumption}</p>
 {showExperience&&<section className="composition-experience" aria-label="직접 남긴 식후 경험"><h4>식후 경험</h4><p {...(experienceError?{role:'alert'}:{})}>{experienceError?'식후 경험을 불러오지 못했어요.':experienceCopy(scopedExperiences(experiences,meals))}</p></section>}
 </>}
 </div>;
}
