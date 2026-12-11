'use client';

import Link from 'next/link';
import { isDate, shiftDate } from '../../lib/date';
import { fullDiaryDate } from '../../lib/diary-display';

const paths = {
  home:'M3 10.5 12 3l9 7.5M5 9v12h5v-7h4v7h5V9',
  record:'M8 4H5v17h14V4h-3M9 3h6v4H9zM8 12h8M8 16h5',
  goal:'M21 11a9 9 0 1 1-8-8M21 3l-9 9M16 3h5v5M15 10a4 4 0 1 1-5-2',
  analysis:'M4 3v18h17M8 17v-5M13 17V7M18 17v-8',
  clock:'M12 8v5l3 2M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0',
  water:'M12 3C9 8 5 11 5 15a7 7 0 0 0 14 0c0-4-4-7-7-12ZM9 15a3 3 0 0 0 3 3',
  heart:'M20 5c-2-2-6-1-8 2-2-3-6-4-8-2-4 4 1 9 8 15 7-6 12-11 8-15Z',
  arrow:'m9 5 7 7-7 7',
  back:'m14 5-7 7 7 7',
  image:'M3 3h18v18H3zM3 17l6-6 5 5 3-3 4 4M8 7h.01',
  leaf:'M20 4C7 2 2 7 5 15c8 4 15-1 15-11ZM4 21l11-12',
} as const;
export function DiaryIcon({name,size=22}:{name:keyof typeof paths;size?:number}) {
  return <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor"
    strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[name]}/></svg>;
}

export function DiaryNav({active,date}:{active:'home'|'records'|'goals'|'analysis';date:string}) {
  const links = [
    {key:'home',href:'/review/home',label:'오늘',icon:'home'},
    {key:'records',href:'/review?date='+date,label:'기록',icon:'record'},
    {key:'goals',href:'/review/goals',label:'개선 목표',icon:'goal'},
    {key:'analysis',href:'/review/weekly',label:'분석',icon:'analysis'},
  ] as const;
  return <nav className="diary-nav" aria-label="Meal Note 메뉴">
    {links.map(link=><Link href={link.href} prefetch={link.key==='home'?false:undefined} key={link.key} aria-current={active===link.key?'page':undefined}>
      <DiaryIcon name={link.icon}/><span>{link.label}</span>
    </Link>)}
  </nav>;
}

export function DiaryDateNavigator({date,onChange,disabled=false,minDate='0001-01-01',maxDate='9999-12-30',inputId='review-date'}:{date:string;onChange:(day:string)=>void;disabled?:boolean;minDate?:string;maxDate?:string;inputId?:string}) {
  return <nav className="diary-date" aria-label="리뷰 날짜 선택">
    <button type="button" aria-label="이전 날짜" disabled={disabled||date<=minDate} onClick={()=>onChange(shiftDate(date,-1))}><DiaryIcon name="back" size={18}/></button>
    <div className="diary-date-input">
      <label htmlFor={inputId}>{fullDiaryDate.format(new Date(date+'T00:00:00+09:00'))}</label>
      <input id={inputId} aria-label="리뷰 날짜" type="date" min={minDate} max={maxDate}
        value={date} disabled={disabled} onClick={event=>{try {event.currentTarget.showPicker?.();} catch { /* Native input remains available where showPicker is restricted. */ }}} onChange={event=>{if(isDate(event.target.value)&&event.target.value>=minDate&&event.target.value<=maxDate)onChange(event.target.value);}}/>
    </div>
    <button type="button" aria-label="다음 날짜" disabled={disabled||date>=maxDate} onClick={()=>onChange(shiftDate(date,1))}><DiaryIcon name="arrow" size={18}/></button>
  </nav>;
}

export function DiaryRabbit() {
  return <svg className="diary-rabbit" width="124" height="132" viewBox="0 0 124 132" fill="none" aria-hidden="true">
    <ellipse cx="64" cy="121" rx="43" ry="5" fill="#F6DCC8"/>
    <path d="M43 57C32 39 31 9 42 9c10 0 12 27 12 42M65 50C62 27 68 3 78 7c10 5 2 32-3 48" fill="#FFFEFC" stroke="#B87767" strokeWidth="1.5"/>
    <path d="M43 19c-3 5 0 19 4 26M75 18c2 5-2 18-4 25" stroke="#EAA7B4" strokeWidth="5" strokeLinecap="round"/>
    <path d="M34 60c-13 14-14 40 2 49 14 10 45 10 59-3 13-12 9-36-5-48-14-13-43-13-56 2Z" fill="#FFFEFC" stroke="#B87767" strokeWidth="1.5"/>
    <circle cx="47" cy="73" r="2" fill="#634449"/><circle cx="76" cy="73" r="2" fill="#634449"/>
    <ellipse cx="38" cy="82" rx="7" ry="4" fill="#F8DDE3"/><ellipse cx="85" cy="82" rx="7" ry="4" fill="#F8DDE3"/>
    <path d="m59 79 3 2 3-2M62 81v4m0 0-4 2m4-2 4 2" stroke="#B87767" strokeWidth="1.5" strokeLinecap="round"/>
    <path d="M39 103c5-12 13-14 23-7 12-7 22-3 24 7l-2 9H42l-3-9Z" fill="#E2EACF" stroke="#83956D" strokeWidth="1.5"/>
    <path d="M53 98c-3-8 2-13 8-12 1 5-1 9-5 13M65 98c1-9 6-12 12-8-1 6-6 8-12 8Z" fill="#A3B58A"/>
    <path d="M34 97c7-4 15 2 13 6-2 5-11 4-15 1M91 97c-7-4-15 2-13 6 2 5 11 4 15 1" fill="#FFFEFC" stroke="#B87767" strokeWidth="1.5"/>
    <path d="M99 33c-3-5-9-1-5 4l5 5 5-5c4-5-2-9-5-4Z" fill="#F8DDE3" stroke="#C26A7D" strokeWidth="1.3"/>
  </svg>;
}
