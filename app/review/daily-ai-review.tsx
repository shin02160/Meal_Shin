import {WellnessSection} from './wellness-ui';
// No simulated analysis, write endpoint or scheduler before storage/owner access approval.
export function DailyAIReview() {
 return <WellnessSection id="daily-ai-review" number="05" title="하루 총평" tone="goal"><h3>오늘의 웰니스 리뷰 <span className="pill">AI 분석</span></h3><p>아직 생성된 AI 하루 총평이 없습니다.</p><p className="diary-small">별도 분석 저장소를 준비 중입니다. 식사 영역의 강사 의견과 구분해 제공할 예정이에요.</p></WellnessSection>;
}
