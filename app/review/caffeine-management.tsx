import type {caffeineSummary} from '../../lib/wellness-phase2';
import {formatCaffeine} from '../../lib/wellness-phase2';
import {caffeineManagement,caffeineReference,sleepGuidanceUrl} from '../../lib/wellness-management';
import {diaryClock} from '../../lib/diary-display';
import {WellnessMetric} from './wellness-ui';
export function CaffeineManagement({data}:{data:ReturnType<typeof caffeineSummary>}){
 const m=caffeineManagement(data),daily=data.days.length===1;
 return <section className="wellness-management" aria-label="카페인 관리 요약"><div className="wellness-metrics">
 <WellnessMetric tone="caffeine" label={daily?'기록된 카페인':'기록일 하루 평균'} value={m.average===null?'미확인':formatCaffeine(m.average)+'mg'} note={'추정 포함 · 함량 확인 '+data.knownDays+'일 · 미확인 '+data.unknown+'음료'}/>
 <WellnessMetric tone="caffeine" label="일반 성인 기준 대비" value={m.percent===null?'비교 대기':m.percent.toFixed(1)+'%'} note="400mg/일과 비교 · 권장 섭취 목표 아님">{m.percent!==null&&<progress max={400} value={Math.min(m.average!,400)} aria-label={'일반 성인 비교 기준 대비 '+m.percent.toFixed(1)+'퍼센트'}/>}</WellnessMetric>
 <WellnessMetric tone="caffeine" label="마지막 카페인 기록" value={m.lastAt?diaryClock.format(new Date(m.lastAt)):m.spread?'종료 시각 미확인':'기록 없음'} note={m.spread?'나눠 마신 음료는 마지막 한 모금 시각을 알 수 없어요.':'양이 확인된 카페인 음료의 기록 시각'}/>
 <WellnessMetric tone="caffeine" label="기록 완전성" value={!data.count?'음료 기록 없음':data.unknown?'함량 확인 필요':'기록분 집계됨'} note={!data.count?'미기록을 0mg으로 계산하지 않아요.':'확인 '+(data.count-data.estimated-data.unknown)+' · 추정 '+data.estimated+' · 미확인 '+data.unknown+'음료'}/>
 </div><div className="wellness-management-copy"><h3>카페인과 수면 관리</h3><p>{m.guidance}</p>
 <p className="diary-small">FDA가 안내하는 대부분 성인의 일반 비교량입니다. 개인 민감도와 복용 약에 따라 다르며 임신·수유 중에는 별도 확인이 필요해요. 이 수치는 기록된 음료 소계로, 모든 식품·약의 카페인을 포함하지 않아요.</p>
 <p className="diary-small"><a href={caffeineReference.url} target="_blank" rel="noreferrer">카페인 기준 · FDA</a> · <a href={sleepGuidanceUrl} target="_blank" rel="noreferrer">오후·저녁 카페인과 수면 · CDC</a></p></div></section>;
}
