'use client';

import { useId,useState,type ReactNode } from 'react';
import { DiaryIcon } from './diary-ui';

export function Disclosure({title,children,defaultOpen=false,className=''}:{
  title:ReactNode;children?:ReactNode;defaultOpen?:boolean;className?:string;
}) {
  const id=useId();
  const [open,setOpen]=useState(defaultOpen);
  return <details className={'period-disclosure mn-disclosure '+className} open={open}
    onToggle={event=>setOpen(event.currentTarget.open)}>
    <summary aria-expanded={open} aria-controls={id}>
      <span>{title}</span><span className="mn-disclosure-state"><span className="sr-only">{open?'펼침':'접힘'}</span><DiaryIcon name="arrow" size={18}/></span>
    </summary>
    <div id={id} className="mn-disclosure-content">{children}</div>
  </details>;
}
