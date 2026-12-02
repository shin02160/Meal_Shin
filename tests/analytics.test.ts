import assert from 'node:assert/strict';
import {test} from 'node:test';
import {pageViewOnly} from '../app/site-analytics';

test('analytics keeps page path but removes diary date, IDs and bearer fragments',()=>{
 assert.deepEqual(pageViewOnly({type:'pageview',url:'https://mealshin-nine.vercel.app/review?date=2026-12-02&meal=private-id&token=secret#token=secret'}),{type:'pageview',url:'https://mealshin-nine.vercel.app/review'});
 assert.deepEqual(pageViewOnly({type:'pageview',url:'https://mealshin-nine.vercel.app/review/weekly?key=2026-W49'}),{type:'pageview',url:'https://mealshin-nine.vercel.app/review/weekly'});
});
test('analytics ignores custom events and malformed URLs',()=>{
 assert.equal(pageViewOnly({type:'event',url:'https://mealshin-nine.vercel.app/review'}),null);
 assert.equal(pageViewOnly({type:'pageview',url:'invalid'}),null);
});
