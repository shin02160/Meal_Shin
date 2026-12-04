import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reviewEntryScreen} from '../lib/review-entry';
import manifest from '../app/manifest';
test('web app launch opens home while explicit dated records and meal links stay records',()=>{
 assert.equal(reviewEntryScreen({}),'home');assert.equal(reviewEntryScreen({date:'bad'}),'home');assert.equal(reviewEntryScreen({date:'9999-12-31'}),'home');
 assert.equal(reviewEntryScreen({date:'2026-12-04'}),'records');assert.equal(reviewEntryScreen({meal:'sample-meal'}),'records');
 assert.equal(manifest().start_url,'/review/home');assert.equal(manifest().display,'standalone');
});
