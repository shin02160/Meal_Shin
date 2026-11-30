import { isDate } from '../../../lib/date';
import { periodKey,type Period } from '../../../lib/period';
import { DiaryIcon } from '../diary-ui';
import { Disclosure } from '../disclosure';
export function periodLabel(period:Period) {
 const [year,month,day]=period.start.split('-').map(Number),[endYear,endMonth,endDay]=period.end.split('-').map(Number);
 if(period.type==='monthly')return {main:year+'년 '+month+'월',detail:'월간 분석'};
 return {main:month+'월 '+day+'일–'+(year!==endYear?endYear+'년 ':'')+(month!==endMonth?endMonth+'월 ':'')+endDay+'일',detail:period.key.slice(0,4)+'년 · '+Number(period.key.slice(-2))+'주차'};
}
export function AnalysisNavigator({period,disabled,change,previous,next}:{period:Period;disabled:boolean;change:(value:string)=>void;previous:()=>void;next:()=>void}) {
 const label=periodLabel(period);
 return <div className="analysis-period-wrap"><nav className="diary-date editorial-period" aria-label="분석 기간 선택">
  <button aria-label="이전 기간" disabled={disabled} onClick={previous}><DiaryIcon name="back" size={18}/></button>
  <div className="analysis-period-label" aria-live="polite"><strong>{label.main}</strong><span>{label.detail}</span></div>
  <button aria-label="다음 기간" disabled={disabled} onClick={next}><DiaryIcon name="arrow" size={18}/></button>
 </nav><Disclosure title="날짜로 기간 선택" className="analysis-period-picker"><label htmlFor="period-selector">조회 날짜</label>
  <input id="period-selector" type="date" value={period.start} disabled={disabled} onChange={event=>{if(isDate(event.target.value))change(periodKey(period.type,event.target.value));}}/>
 </Disclosure></div>;
}
