'use client';
import type {DailyAIView} from '../../lib/daily-ai-store';
import {useHealth,HealthState} from './health-access';
import {WellnessSection} from './wellness-ui';
import {Disclosure} from './disclosure';
export function DailyAIContent({view}:{view:DailyAIView}) {
 const result=view.result;
 if(view.status==='unavailable')return <p>AI 하루 총평 저장소 연결을 준비 중입니다.</p>;
 if(!result)return <p>이 날짜에 저장된 AI 하루 총평이 없습니다.</p>;
 return <><p><span className="pill">{result.state}</span> <span className="diary-small">{new Date(result.analyzedAt).toLocaleString('ko-KR',{timeZone:'Asia/Seoul'})} · 버전 {result.version}</span></p>{view.notice&&<p role="status">{view.notice}</p>}<p className="health-original">{result.summary}</p>
  <Disclosure title="AI 하루 총평 상세">{([['긍정적 변화',result.strengths],['개선 필요사항',result.improvements],['목표 실천 현황',result.goals],['다음 실천 제안',result.suggestions]] as const).map(([title,body])=>body.trim()&&<section key={title}><h4>{title}</h4><p className="health-original">{body}</p></section>)}<p className="diary-small">별도 ChatGPT에서 작성해 Notion에 저장한 분석입니다. 새 기록 반영 여부는 저장본의 기준을 확인해 주세요.</p></Disclosure>
 </>;
}
export function DailyAIReview({date}:{date:string}) {
 const state=useHealth<DailyAIView>('daily-ai-review?date='+date);
 return <WellnessSection id="daily-ai-review" number="05" title="하루 총평" tone="goal"><h3>오늘의 웰니스 리뷰 <span className="pill">AI 분석</span></h3><p className="diary-small">ChatGPT 분석 · Notion 저장본</p><HealthState locked={state.locked} error={state.error} retry={state.retry}>{state.data?<DailyAIContent view={state.data}/>:undefined}</HealthState></WellnessSection>;
}
