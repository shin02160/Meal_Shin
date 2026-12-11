import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reviewEntryScreen,reviewEntryDate} from '../lib/review-entry';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {DiaryNav} from '../app/review/diary-ui';
import manifest from '../app/manifest';
test('web app launch opens home while explicit dated records and meal links stay records',()=>{
 assert.equal(reviewEntryScreen({}),'home');assert.equal(reviewEntryScreen({date:'bad'}),'home');assert.equal(reviewEntryScreen({date:'9999-12-31'}),'home');
 assert.equal(reviewEntryScreen({date:'2026-12-04'}),'records');assert.equal(reviewEntryScreen({meal:'sample-meal'}),'records');
 assert.equal(manifest().start_url,'/review/home');assert.equal(manifest().display,'standalone');
});
test('undated entry uses KST today across midnight, month and year boundaries',t=>{
 for(const [instant,expected] of [
  ['2026-11-22T14:59:59Z','2026-11-22'],['2026-11-22T15:00:00Z','2026-11-23'],
  ['2026-11-30T15:00:00Z','2026-12-01'],['2026-12-31T15:00:00Z','2027-01-01'],
 ]){
  const clock=t.mock.method(Date,'now',()=>Date.parse(instant));
  assert.equal(reviewEntryDate(undefined),expected);clock.mock.restore();
 }
});
test('explicit dates stay intact and invalid dates use the server fallback',()=>{
 for(const date of ['2026-12-01','2024-02-29','2027-01-01'])assert.equal(reviewEntryDate(date,'2026-12-11'),date);
 for(const date of [undefined,null,[],['2026-12-01'],'','bad','2026-02-29','9999-12-31'])assert.equal(reviewEntryDate(date,'2026-12-11'),'2026-12-11');
});
test('Today navigation discards historical date while Records keeps it',()=>{
 const html=renderToStaticMarkup(createElement(DiaryNav,{active:'records',date:'2026-12-01'}));
 assert.match(html,/href="\/review\/home"/);assert.doesNotMatch(html,/\/review\/home\?date=/);
 assert.match(html,/href="\/review\?date=2026-12-01"/);
});
