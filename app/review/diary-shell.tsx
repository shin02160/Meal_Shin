'use client';

import {useEffect,useRef,type ReactNode} from 'react';

/** One mobile scroller and a separate navigation row; desktop stays document-scrolled. */
export function DiaryShell({className,header,navigation,children}:{className:string;header:ReactNode;navigation?:ReactNode;children?:ReactNode}) {
  const shell=useRef<HTMLElement>(null);
  useEffect(()=>{
    const node=shell.current,viewport=window.visualViewport;
    if(!node||!viewport)return;
    let frame=0;
    const update=()=>{
      cancelAnimationFrame(frame);
      frame=requestAnimationFrame(()=>{
        // Do not resize the app to the magnified viewport during pinch zoom.
        if(Math.abs(viewport.scale-1)>.01){
          node.style.removeProperty('--diary-viewport-height');
          node.style.removeProperty('--diary-viewport-top');
          return;
        }
        node.style.setProperty('--diary-viewport-height',viewport.height+'px');
        node.style.setProperty('--diary-viewport-top',viewport.offsetTop+'px');
      });
    };
    update();
    viewport.addEventListener('resize',update);
    viewport.addEventListener('scroll',update);
    return ()=>{
      cancelAnimationFrame(frame);
      viewport.removeEventListener('resize',update);
      viewport.removeEventListener('scroll',update);
    };
  },[]);
  return <main ref={shell} className={className+(className.includes('diary-app')?' diary-viewport':'')}>
    <div className="diary-shell-header">{header}</div>
    <div className="diary-scroll-region">{children}</div>
    {navigation}
  </main>;
}
