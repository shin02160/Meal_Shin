import type { WaterDaySummary } from '../../lib/water-summary';

const ml=(value:number|null)=>value===null?'—':value.toLocaleString('ko-KR',{maximumFractionDigits:1})+'mL';
export function HydrationTotal({summary}:{summary:WaterDaySummary}) {
  return <div className="hydration-total">
    <p className="hydration-total-label">목표에 포함되는 섭취량</p>
    <p className="hydration-total-value">{ml(summary.total)}{summary.target!==null&&<span> / {ml(summary.target)}</span>}</p>
    <p>{summary.target===null?'목표 적용 시작 전입니다.':'확인량과 추정량을 함께 표시합니다.'}</p>
    {summary.total!==null&&summary.target!==null&&summary.target>0&&
      <progress value={Math.min(summary.total,summary.target)} max={summary.target}
        aria-label="추정량을 포함한 수분 목표 진행량" aria-valuetext={ml(summary.total)+' / 목표 '+ml(summary.target)}/>}
  </div>;
}
