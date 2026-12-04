import type {SleepEpisode} from '../../lib/wellness-contracts';
import {sleepManagement,sleepGuidanceUrl} from '../../lib/wellness-management';
import {WellnessMetric} from './wellness-ui';
import {sleepDuration} from './sleep-health';
export function SleepManagement({row,rows}:{row:SleepEpisode;rows:SleepEpisode[]}){
 const m=row.measured;if(!m)return null;
 const analysis=sleepManagement(row,rows);
 return <section className="wellness-management" aria-label="수면 관리 요약">
 <div className="wellness-metrics"><WellnessMetric tone="sleep" label="관측 각성" value={sleepDuration(m.metrics.awakeMinutes)} note={m.metrics.awakeningCount===null?'각성 횟수 미측정':m.metrics.awakeningCount+'회 감지'}/>
 <WellnessMetric tone="sleep" label="가장 긴 연속 수면" value={sleepDuration(analysis.longest)} note="각성·미측정 공백 전까지의 관측 구간"/>
 <WellnessMetric tone="sleep" label="수면 만족도" value={row.satisfaction===null?'응답 없음':row.satisfaction+' / 5'} note={row.satisfaction===null?'깬 뒤 개운함과 낮 졸림도 함께 기록해 보세요.':'직접 입력한 느낌'}/>
 <WellnessMetric tone="sleep" label="최근 수면 패턴" value={analysis.startSpread===null?'기록 축적 중':'시작 시각 폭 '+Math.round(analysis.startSpread)+'분'} note={'최근 7일 내 건강 기록 '+analysis.recordedDays+'일 · 3일 이상부터 시각 변동 비교'}/></div>
 <div className="wellness-management-copy"><h3>오늘 수면 살펴보기</h3><p>{analysis.delta===null?'비교할 이전 건강 기록이 아직 없어요. 같은 방식으로 기록을 모으면 수면 시간의 변화를 볼 수 있어요.':'이전 건강 기록 '+(analysis.recordedDays-1)+'일의 관측 평균보다 '+sleepDuration(Math.abs(analysis.delta))+(analysis.delta<0?' 짧게':' 길게')+' 기록됐어요.'}{analysis.partial?' 부분 측정이 포함되어 실제 밤 전체의 증감과 다를 수 있어요.':''}</p>
 <p>각성 횟수나 깊은 수면 비율만으로 수면질을 판정하지 않아요. 깬 뒤 피로·낮 졸림을 함께 살피고, 일정한 취침·기상 시각을 이어가 보세요.</p><a className="diary-small" href={sleepGuidanceUrl} target="_blank" rel="noreferrer">수면 관리 참고 · CDC</a></div>
 </section>;
}
