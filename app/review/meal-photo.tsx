'use client';

import { useRef, useState } from 'react';
import type { Meal } from '../../lib/contracts';
import { DiaryIcon } from './diary-ui';

/** Small JPEG for lists; full size is only loaded for the hero photo and the gallery. */
export const thumbnailSrc = (src: string) => src + (src.includes('?') ? '&' : '?') + 'size=thumb';

export function MealThumbnail({meal}:{meal?:Meal}) {
  const [failed,setFailed]=useState(false);
  const src=meal?.images[0];
  if (!src || failed) return <span className="diary-photo-empty">
    <DiaryIcon name={meal?'image':'leaf'} size={28}/><span>{failed?'사진을 불러올 수 없어요':meal?'사진 없는 기록':'아직 기록이 없어요'}</span>
  </span>;
  // The media URL is already projected by the authenticated server adapter.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={thumbnailSrc(src)} alt={(meal?.title || meal?.category || '식사')+' 사진'} loading="lazy" onError={()=>setFailed(true)}/>;
}

export function PhotoGallery({meal,hero=false}:{meal:Meal;hero?:boolean}) {
  const gallery=useRef<HTMLDialogElement>(null);
  const [index,setIndex]=useState(0);
  const [failed,setFailed]=useState<string[]>([]);
  const title=meal.title || meal.category || '식사';
  function photo(src:string,position:number,full=true) {
    if(failed.includes(src))return <span className="diary-photo-empty"><DiaryIcon name="image"/><span>사진을 불러올 수 없어요</span></span>;
    // eslint-disable-next-line @next/next/no-img-element
    return <img src={full?src:thumbnailSrc(src)} alt={title+' 사진 '+(position+1)} loading={hero&&position===0?'eager':'lazy'}
      onError={()=>setFailed(previous=>[...previous,src])}/>;
  }
  if(!meal.images.length)return <div className={hero?'diary-hero-photo':'diary-no-photo'}><MealThumbnail meal={meal}/></div>;
  function open(position:number) {setIndex(position);gallery.current?.showModal();}
  return <>
    <div className={hero?'diary-detail-photos':'diary-timeline-photos'}>
      {meal.images.map((src,position)=><button type="button" key={src} className={hero&&position===0?'diary-hero-photo':'diary-photo-button'}
        aria-label={title+' 사진 '+(position+1)+' 크게 보기'} onClick={()=>open(position)}>{photo(src,position,hero&&position===0)}</button>)}
    </div>
    <dialog className="diary-gallery" ref={gallery} aria-label={title+' 사진 모아보기'}
      onClick={event=>{if(event.target===event.currentTarget)gallery.current?.close();}}>
      <div className="gallery-controls"><button type="button" onClick={()=>gallery.current?.close()}>닫기</button></div>
      <div className="gallery-image">{photo(meal.images[index],index)}</div>
      {meal.images.length>1&&<div className="gallery-controls">
        <button type="button" disabled={index===0} onClick={()=>setIndex(index-1)}>이전 사진</button>
        <span aria-live="polite">{index+1} / {meal.images.length}</span>
        <button type="button" disabled={index===meal.images.length-1} onClick={()=>setIndex(index+1)}>다음 사진</button>
      </div>}
    </dialog>
  </>;
}
