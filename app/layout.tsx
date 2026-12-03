import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import { SiteAnalytics } from './site-analytics';
import './styles.css';
import './review/diary.css';
import './review/phase2.css';
import './review/[view]/analysis-v3.css';
import './review/records.css';
import './review/sleep-health.css';

export const viewport:Viewport = {width:'device-width',initialScale:1,viewportFit:'cover'};

export const metadata: Metadata = {
  title: '하루 식단 리뷰 | Meal Note',
  description: '공유된 식단을 확인하고 하루 총평을 남겨주세요.',
  robots: {index:false, follow:false},
};
export default function Layout({children}: {children:ReactNode}) {
  return <html lang="ko"><body>{children}<SiteAnalytics/></body></html>;
}
