/* eslint-disable react/no-children-prop -- React createElement overload requires the mandatory children prop. */
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {createElement} from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {DiaryShell} from '../app/review/diary-shell';
import {DiaryNav} from '../app/review/diary-ui';
test('mobile shell keeps one navigation outside the single content scroller',()=>{
 const html=renderToStaticMarkup(createElement(DiaryShell,{className:'diary-app editorial-app',header:'브랜드',navigation:createElement(DiaryNav,{active:'analysis',date:'2026-11-30'}),children:createElement('section',null,'분석 원문')}));
 assert.match(html,/diary-app editorial-app diary-viewport/);
 assert.match(html,/<div class="diary-scroll-region"><section>분석 원문<\/section><\/div><nav class="diary-nav"/);
 assert.equal((html.match(/class="diary-nav"/g)||[]).length,1);
});
test('password login stays outside the fixed mobile application shell',()=>{
 const html=renderToStaticMarkup(createElement(DiaryShell,{className:'login-page',header:'브랜드',children:'로그인'}));
 assert.doesNotMatch(html,/diary-viewport|class="diary-nav"/);assert.match(html,/로그인/);
});
