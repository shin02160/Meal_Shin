'use client';
import Link from 'next/link';
import {DailyAIReview} from './daily-ai-review';
import { NutritionPanel } from './nutrition-panel';
import {SleepPanel} from './sleep-panel';
import {Phase2Panel,DayPhase2Provider} from './phase2-health';
import { DiaryShell } from './diary-shell';
import { useRouter } from 'next/navigation';

import { DiaryDateNavigator,DiaryNav } from './diary-ui';
import { DiaryGreeting,DiaryHome } from './diary-home';
import { MealDetail,MealTimeline } from './meal-diary';
import { WaterCard } from './water-card';
import { ReviewHeader } from './review-header';

import { useEffect, useRef, useState } from 'react';
import { feedbackLimit, type Meal, type Review } from '../../lib/contracts';
import { isDate,notionDay } from '../../lib/date';

class RequestError extends Error {
  constructor(public status: number, message: string) { super(message); }
}
async function request<T>(path: string, options?: RequestInit): Promise<T> {
  const response = await fetch('/api' + path, {cache:'no-store', ...options});
  const body = await response.json();
  if (!response.ok) throw new RequestError(response.status, body.error);
  return body;
}
function send(method: string, data?: unknown): RequestInit {
  return {method, headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)};
}
function message(error: unknown) {
  return error instanceof RequestError ? error.message : '연결 상태를 확인한 후 다시 시도해 주세요.';
}
const unauthorized = (error: unknown) => error instanceof RequestError && [401, 403].includes(error.status);
type Day = {date: string; meals: Meal[]; review: Review};

export function ReviewScreen({initialDate,publicAccess,nextView,initialScreen='records',initialMealId='',fromHome=false}: {initialDate:string;publicAccess:boolean;nextView?:'weekly'|'monthly'|'goals'|'home'|'foods'|'wellness';initialScreen?:'home'|'records';initialMealId?:string;fromHome?:boolean}) {
  const router = useRouter();
  const [date, setDate] = useState(initialDate);
  const [revision, setRevision] = useState(0);
  const [day, setDay] = useState<Day | null>(null);
  const [drafts, setDrafts] = useState<Record<string,string>>({});
  const [password,setPassword] = useState('');
  const [showPassword,setShowPassword] = useState(false);
  const [loggingIn,setLoggingIn] = useState(false);
  const [loginError,setLoginError] = useState('');
  const [phase, setPhase] = useState<'loading'|'ready'|'denied'|'error'>('loading');
  const [loadError, setLoadError] = useState('');
  const [saveError, setSaveError] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [feedbackOpen,setFeedbackOpen]=useState(false);
  const [loggingOut, setLoggingOut] = useState(false);
  const auth = useRef<Promise<unknown> | null>(null);
  const linkToken = useRef<string | null>(null);

  function connect() {
    if (!linkToken.current) return;
    auth.current = request('/auth/link', send('POST', {token:linkToken.current})).then(() => {
      linkToken.current = null;
    });
    void auth.current.catch(error => {
      if (unauthorized(error)) linkToken.current = null;
    });
  }

  useEffect(() => {
    const fragment = new URLSearchParams(location.hash.slice(1));
    if(fragment.has('token'))history.replaceState(history.state, '', location.pathname + location.search);
    if (!publicAccess && fragment.has('token') && !auth.current) {
      linkToken.current = fragment.get('token') || 'invalid';
      connect();
    }
  }, [publicAccess]);

  useEffect(() => {
    if (!date) return;
    const controller = new AbortController();
    const options = {signal:controller.signal};
    async function load() {
      try {
        if (auth.current) await auth.current;
        const [result, review] = await Promise.all([
          request<{meals:Meal[]}>('/meals?date=' + date, options),
          request<Review>('/reviews/' + date, options),
        ]);
        if (controller.signal.aborted) return;
        setDay({date, meals:result.meals, review});
        setPhase('ready');
      } catch (error) {
        if (controller.signal.aborted) return;
        setLoadError(message(error));
        setPhase(unauthorized(error) ? 'denied' : 'error');
      }
    }
    void load();
    return () => controller.abort();
  }, [date, revision]);

  function navigate(next: string) {
    if (saving || next === date || !isDate(next) || next === '9999-12-31') return;
    setFeedbackOpen(false);
    setPhase('loading');
    setDay(null);
    setSaveError('');
    setSaved(false);
    const params=new URLSearchParams(location.search);params.set('date',next);params.delete('meal');params.delete('from');
    history.replaceState(history.state,'',location.pathname+'?'+params);
    setDate(next);
  }
  function reload() {
    connect();
    setFeedbackOpen(false);
    setPhase('loading');
    setDay(null);
    setRevision(previous => previous + 1);
  }

  useEffect(()=>{
    if(phase==='ready' && ['#daily-feedback','#water-records','#caffeine-records','#sleep-records','#meal-summary','#daily-ai-review'].includes(location.hash))
      requestAnimationFrame(()=>document.getElementById(location.hash.slice(1))?.scrollIntoView({block:'start'}));
  },[phase,date]);

  const current = day?.date === date ? day : null;
  const feedback = drafts[date] ?? current?.review.feedback ?? '';
  const editable = !!current && (current.meals.length > 0 || current.review.status === 'saved');

  async function save(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!editable || !feedback.trim() || saving) return;
    setSaving(true);
    setSaved(false);
    setSaveError('');
    try {
      const review = await request<Review>('/reviews/' + date, send('PUT', {feedback}));
      setDay(previous => previous?.date === date ? {...previous, review} : previous);
      setDrafts(previous => {
        const next = {...previous};
        delete next[date];
        return next;
      });
      setSaved(true);
    } catch (error) {
      if (unauthorized(error)) {
        setDay(null);
        setLoadError(message(error));
        setPhase('denied');
      } else {
        setSaveError(message(error));
      }
    } finally {
      setSaving(false);
    }
  }

  async function login(event:React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!password || loggingIn) return;
    setLoggingIn(true);
    setLoginError('');
    try {
      await request('/auth/password',send('POST',{password}));
      setPassword('');
      if (nextView) router.replace('/review/' + nextView);
      else reload();
    } catch (error) {
      setLoginError(message(error));
    } finally {
      setLoggingIn(false);
    }
  }

  async function logout() {
    setLoggingOut(true);
    setSaveError('');
    try {
      await request('/auth/logout', send('POST'));
      setDay(null);
      setDrafts({});
      setLoadError(publicAccess ? '다시 접속하려면 비밀번호를 입력해 주세요.' : '다시 접속하려면 강사 전용 링크를 열어 주세요.');
      setPhase('denied');
    } catch (error) {
      setSaveError(message(error));
    } finally {
      setLoggingOut(false);
    }
  }

  return <DiaryShell className={phase === 'denied' ? 'login-page' : 'diary-app '+(initialMealId?'diary-detail-page':initialScreen==='home'?'diary-home-page':'diary-records-page')}
    header={<ReviewHeader brandHref="/review/home">{phase === 'ready' && <button className="quiet" disabled={saving || loggingOut} onClick={logout}>{loggingOut ? '종료 중…' : '접속 종료'}</button>}</ReviewHeader>}
    navigation={publicAccess && phase !== 'denied' && <DiaryNav active={initialScreen} date={date}/>}>
    {phase === 'denied' && publicAccess ? <div className="login-layout">
      <section className="login-intro"><h1>오늘의 기록을<br/>함께 돌아보세요.</h1><p>식단과 수분 기록, 하루 총평을 한곳에서 확인합니다.</p><div className="login-topics"><span>식단</span><span>수분</span><span>개선 목표</span></div></section>
      <form className="panel site-login" onSubmit={login}>
      <h2>Meal Note 접속</h2>
      <label htmlFor="site-password">접속 비밀번호</label>
      <div className="password-field"><input id="site-password" type={showPassword ? 'text' : 'password'} autoComplete="current-password" maxLength={256}
        value={password} onChange={event=>setPassword(event.target.value)} disabled={loggingIn} required/>
        <button type="button" className="password-toggle" aria-label={showPassword ? '비밀번호 숨기기' : '비밀번호 표시'} aria-pressed={showPassword} disabled={loggingIn} onClick={()=>setShowPassword(value=>!value)}>{showPassword ? '숨기기' : '표시'}</button></div>
      <button className="save" disabled={loggingIn || !password}>{loggingIn ? '확인 중…' : '접속'}</button>
      {loginError && <p role="alert" className="error">{loginError}</p>}
    </form></div> : phase === 'denied' ? <section className="panel"><h2>접근할 수 없습니다</h2><p role="alert">{loadError}</p></section> :
      <>
        {!initialMealId && <div className="diary-page-heading">
          {initialScreen==='home'?<DiaryGreeting/>:<div><p className="diary-eyebrow">My little food diary</p><h1>나의 식사 일기</h1><p className="diary-muted">한 끼씩, 오늘의 식탁을 돌아보세요.</p></div>}
          <DiaryDateNavigator date={date} disabled={saving||loggingOut} onChange={navigate}/>
        </div>}
        {phase === 'loading' && <p className="panel" role="status">식단과 총평을 불러오는 중입니다.</p>}
        {phase === 'error' && <section className="panel"><h2>기록을 불러올 수 없습니다</h2><p role="alert">{loadError}</p><button onClick={reload}>다시 불러오기</button></section>}
        {phase==='ready'&&current&&initialMealId&&(current.meals.find(meal=>meal.id===initialMealId)
          ? <MealDetail meal={current.meals.find(meal=>meal.id===initialMealId)!} date={date} fromHome={fromHome}/>
          : <section className="diary-not-found"><h1>공유된 식사를 찾을 수 없어요.</h1><p>선택한 날짜의 공유 여부와 기록을 확인해 주세요.</p><Link href={'/review?date='+date}>일별 기록으로 돌아가기</Link></section>)}
        {phase==='ready'&&current&&!initialMealId&&initialScreen==='home'&&<DiaryHome date={date} meals={current.meals} review={current.review}/>}
        {phase === 'ready' && current && !initialMealId && initialScreen==='records' && <div className="diary-record-layout">
          <section aria-labelledby="meals-heading"><DayPhase2Provider key={date} date={date}>
            <div className="section-heading"><h2 id="meals-heading">01. 식사</h2><Link href="/review/foods">식품 라이브러리</Link><Link href={"/review/wellness?date="+date}>웰니스 상세</Link><span className="pill">{current.meals.length}건</span></div>
            {current.meals.length ? <MealTimeline meals={current.meals} date={date}/> :
              <div className="panel empty"><strong>공유된 식단이 없습니다</strong><p>해당 날짜에 공유된 식단 기록이 없습니다.</p></div>}
            <section id="meal-summary" className="meal-summary"><h3>하루 식사 요약</h3><NutritionPanel query={"date="+date}/><Phase2Panel query={"date="+date} summaryOnly/></section>
            <section id="daily-feedback" className="trainer-review"><h3>총평 · 강사 의견</h3>{current.review.feedback?<p className="health-original">{current.review.feedback}</p>:<p>아직 작성된 강사 의견이 없어요.</p>}
              <button type="button" aria-expanded={feedbackOpen} aria-controls="trainer-editor" onClick={()=>setFeedbackOpen(value=>!value)}>{feedbackOpen?'작성 닫기':current.review.status==='saved'?'총평 수정하기':'총평 작성하기'}</button>
              <div id="trainer-editor" hidden={!feedbackOpen}>
          <form className="diary-feedback-form review" onSubmit={save}>
            <h3><label htmlFor="feedback">총평 작성·수정</label></h3>
            <p className="feedback-source">강사 의견{current.review.updatedAt&&notionDay(current.review.updatedAt)&&<> · 최종 저장일 <time dateTime={current.review.updatedAt}>{notionDay(current.review.updatedAt)}</time></>}</p>
            <textarea id="feedback" rows={5} maxLength={feedbackLimit} value={feedback} disabled={!editable || saving || loggingOut}
              placeholder="식사 구성, 개선할 점, 다음 식사에 대한 제안을 작성해 주세요."
              onChange={event => {
                const value = event.target.value;
                setDrafts(previous => ({...previous, [date]:value}));
                setSaved(false);
                setSaveError('');
              }}/>
            {!editable && <p>공유된 식단이 있는 날에 새 총평을 작성할 수 있습니다.</p>}
            <div className="review-footer">
              <span role="status" className={saved ? 'success' : ''}>
                {saving ? '저장 중…' : saved ? '저장 완료' : current.review.status === 'saved' ? '작성 완료' : '미작성'}
              </span>
              <button className="save" disabled={!editable || !feedback.trim() || saving || loggingOut || feedback.trim() === current.review.feedback}>
                {saveError ? '다시 저장' : current.review.status === 'saved' ? '수정 저장' : '총평 저장'}
              </button>
            </div>
            {saveError && <p role="alert" className="error">{saveError}</p>}
          </form>
              </div>
            </section>
          </DayPhase2Provider></section>
          <aside className="diary-record-aside">

          <div id="water-records" className="diary-water-section"><WaterCard key={date} date={date}/></div><Phase2Panel query={"date="+date} caffeineOnly/><SleepPanel date={date}/><DailyAIReview date={date}/>
          </aside>
        </div>}
      </>}
  </DiaryShell>;
}
