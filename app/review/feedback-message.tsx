import { notionDay } from '../../lib/date';
import type { ReactNode } from 'react';
import { DiaryIcon } from './diary-ui';

export function FeedbackMessage({text,date,period,writtenAt,writtenAtLabel='작성일',label='강사 의견 · 저장된 원문',children}:{
  text:string;date?:string;period?:string;writtenAt?:string;writtenAtLabel?:string;label?:string;children?:ReactNode;
}) {
  return <section className="feedback-message">
    <div className="feedback-message-source"><DiaryIcon name="heart" size={18}/><span>{label}</span></div>
    {(date||period)&&<p className="feedback-message-date">{date&&<>대상일 <time dateTime={date}>{date}</time></>}{date&&period?' · ':''}{period&&'대상 기간 '+period}</p>}
    {writtenAt&&notionDay(writtenAt)&&<p className="feedback-message-date">{writtenAtLabel} <time dateTime={writtenAt}>{notionDay(writtenAt)}</time></p>}
    <p className="report-copy feedback-message-text">{text}</p>{children}
  </section>;
}
