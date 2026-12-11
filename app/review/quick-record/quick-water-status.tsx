'use client';

import {useEffect, useState} from 'react';
import type {WaterRecord} from '../../../lib/water-contracts';
import {summarizeWater} from '../../../lib/water-summary';

const ml = (amount: number) => amount.toLocaleString('ko-KR', {maximumFractionDigits: 1}) + 'mL';

export function QuickWaterStatus({date}: {date: string}) {
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{attempt: number; records: WaterRecord[] | null}>();
  const current = result?.attempt === attempt ? result : undefined;

  useEffect(() => {
    const controller = new AbortController();
    fetch('/api/owner/water?date=' + encodeURIComponent(date), {
      cache: 'no-store',
      signal: controller.signal,
    }).then(async response => {
      if (!response.ok) throw new Error();
      const {records}: {records: WaterRecord[]} = await response.json();
      if (!controller.signal.aborted) setResult({attempt, records});
    }).catch(() => {
      if (!controller.signal.aborted) setResult({attempt, records: null});
    });
    return () => controller.abort();
  }, [date, attempt]);

  const records = current?.records;
  const summary = records && summarizeWater(date, records);
  return <section className="qr-panel qr-water" aria-labelledby="quick-water-title">
    <h2 id="quick-water-title">수분 현황</h2>
    {!current && <p role="status">수분 기록을 불러오는 중입니다.</p>}
    {records === null && <>
      <p role="alert">수분 기록을 불러오지 못했습니다.</p>
      <button type="button" onClick={() => setAttempt(value => value + 1)}>수분 기록 다시 불러오기</button>
    </>}
    {records?.length === 0 && <p>선택한 날짜에 수분 기록이 없습니다.</p>}
    {records && records.length > 0 && summary && <>
      <p>집계 용량 {summary.total === null ? '미확인' : ml(summary.total)}</p>
      {summary.total !== null && <p>확인 {ml(summary.confirmed)} · 추정 {ml(summary.estimated)}</p>}
      <ul className="qr-plain-list">
        {records.map(record => <li key={record.id}>
          <span>{record.kind}</span>
          <span>{record.amount === null ? '용량 미확인' : ml(record.amount) + ' · ' + record.accuracy}</span>
        </li>)}
      </ul>
    </>}
  </section>;
}
