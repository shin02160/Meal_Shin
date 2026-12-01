'use client';
import Link from 'next/link';
import {orderFoods} from '../../lib/food-display';
import { useEffect,useState } from 'react';
import type { LibraryView } from '../../lib/food-store';
import { nutrientNames } from '../../lib/nutrition-contracts';
import { displayNumber,nutritionRequest } from './nutrition-panel';
export function FoodLibrary({foodId}:{foodId?:string}) {
  const [data,setData]=useState<LibraryView|null>(null);
  const [error,setError]=useState('');
  const [version,setVersion]=useState(0);
  const [search,setSearch]=useState('');
  const [accuracy,setAccuracy]=useState('');
  const [sort,setSort]=useState('favorite');
  const [favoriteOnly,setFavoriteOnly]=useState(false);
  useEffect(()=>{const controller=new AbortController();nutritionRequest<LibraryView>('library',controller.signal).then(value=>{if(!controller.signal.aborted){setData(value);setError('');}}).catch(reason=>{if(!controller.signal.aborted){setError(reason.message);}});return()=>controller.abort();},[version]);
  const foods=data?orderFoods(data.foods.filter(food=>(!favoriteOnly||food.favorite===true)&&(!foodId||food.id===foodId)&&(!accuracy||food.accuracy===accuracy)&&[food.name,food.brand,food.aliases].some(text=>text.toLocaleLowerCase().includes(search.trim().toLocaleLowerCase()))),sort):undefined;
  return <section className="food-library"><div className="diary-page-heading"><div><p className="diary-eyebrow">My food library</p><h1>식품 라이브러리</h1><p className="diary-muted">Notion에 등록한 식품의 기준량과 영양 정보를 확인하세요. 이름이 같아도 용량·배합이 다르면 별도 식품입니다.</p></div></div>
    {error?<div><p role="alert" className="error">{error}</p><button onClick={()=>{setError('');setVersion(version+1);}}>다시 불러오기</button></div>:!data?<p role="status">식품 목록을 불러오는 중입니다.</p>:<>
    {foodId&&<Link href="/review/foods">← 식품 목록으로</Link>}{!foodId&&<div className="food-filters"><label className="health-filter"><input type="checkbox" checked={favoriteOnly} onChange={event=>setFavoriteOnly(event.target.checked)}/>자주 먹는 메뉴만</label><label>이름·브랜드·별칭 검색<input type="search" value={search} onChange={event=>setSearch(event.target.value)}/></label>
      <label>정보 정확도<select aria-label="정보 정확도" value={accuracy} onChange={event=>setAccuracy(event.target.value)}><option value="">전체</option>{['제품 표시','공식 자료','추정','미확인'].map(value=><option key={value}>{value}</option>)}</select></label>
      <label>정렬<select aria-label="정렬" value={sort} onChange={event=>setSort(event.target.value)}><option value="favorite">자주 먹는 메뉴 우선</option><option value="recent">최근 사용 순</option><option value="name">이름 순</option></select></label></div>}
    {data.usageError&&<p role="alert" className="error">식품 목록은 조회했지만 최근 사용 이력 조회에 실패했습니다: {data.usageError}</p>}
    <p aria-live="polite">{foods?.length}개 식품 · 동일 별칭의 후보를 자동으로 확정하지 않습니다.</p>
    {!foods?.length&&<p>{foodId?'해당 식품을 찾을 수 없습니다. 목록으로 돌아가 주세요.':data.foods.length?'검색 결과가 없습니다. 검색어나 필터를 변경해 주세요.':'등록된 식품이 없습니다. Notion에서 식품을 등록해 주세요.'}</p>}
    <div className="food-list">{foods?.map(food=><article key={food.id}>
      <h2>{food.favorite&&<span aria-label="자주 먹는 메뉴">★ </span>}{food.name||'이름 없는 식품'}</h2><p>{food.brand||'브랜드 미입력'} · {displayNumber(food.basis)} {food.unit||'단위 미확인'} {food.description}</p>
      <p className="diary-small">{food.accuracy==='추정'?'△':'ⓘ'} {food.accuracy} · 최근 사용 {food.lastUsed??'기록 없음'}</p>
      <dl className="nutrition-values">{['열량(kcal)','단백질(g)','나트륨(mg)'].map(name=><div key={name}><dt>{name}</dt><dd>{displayNumber(food.nutrition[name as typeof nutrientNames[number]])}</dd></div>)}</dl>
      {!foodId?<Link href={"/review/foods?food="+food.id}>{food.name} 상세 보기 →</Link>:<section aria-label={food.name+" 상세 정보"}>
        <p>별칭: {food.aliases||'—'}</p><p>기준 카페인: {displayNumber(food.caffeine)}mg</p><p>카페인 출처: {food.caffeineSource||'미확인'} · 일반 제품 정보 정확도와 별개입니다.</p><dl className="nutrition-values">{nutrientNames.map(name=><div key={name}><dt>{name}</dt><dd>{displayNumber(food.nutrition[name])}</dd></div>)}</dl>
        <p>정보 출처: {food.source||'미확인'}</p><p>확인일: {food.checked??'미확인'}</p><p>{food.note}</p>
        <h3>최근 연결 식단</h3>{data.recent.filter(item=>item.foodId.replaceAll('-','')===food.id.replaceAll('-','')).sort((a,b)=>b.date.localeCompare(a.date)).slice(0,10).map((item,index)=><p key={item.mealId+index}><Link href={'/review?date='+item.date+'&meal='+item.mealId}>{item.date} 공유 식단 보기</Link></p>)}
      </section>}
    </article>)}</div>
    <p className="diary-small">— 미확인 · 실제 0은 0으로 표시합니다. 기준량의 영양 정보입니다. 웹에서는 조회만 가능하며 기록을 수정할 수 없습니다.</p>
    </>}
  </section>;
}

