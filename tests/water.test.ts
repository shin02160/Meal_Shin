import assert from 'node:assert/strict';
import { test } from 'node:test';
import { waterPresets, waterTargetFor } from '../lib/water-config';
import type { WaterRecord } from '../lib/water-contracts';
import { summarizeWater, waterDay, waterPeriodSummary } from '../lib/water-summary';
import { validateWaterInput } from '../lib/water-store';

const row=(id:string,amount:number|null,accuracy:WaterRecord['accuracy']='추정값',kind:WaterRecord['kind']='물',at='2026-11-29T12:00:00+09:00'):WaterRecord =>
  ({id,at,amount,accuracy,kind,revision:'sample',title:'샘플',include:true,mealIds:[],memo:''});

test('hydration presets preserve 180mL cup and fractional tumbler amounts',()=>{
  assert.equal(waterPresets.find(preset=>preset.label==='물 한 컵')?.amount,180);
  assert.equal(waterPresets.find(preset=>preset.label==='텀블러 절반')?.amount,236.5);
  assert.equal(waterTargetFor('2026-11-28'),null);
  assert.equal(waterTargetFor('2026-11-29')?.amount,1000);
});

test('confirmed and estimated volumes stay separate and estimated targets stay unknown',()=>{
  const initial=summarizeWater('2026-11-29',[row('milk',190,'추정값','두유·우유'),row('coffee',651,'추정값','커피')]);
  assert.equal(initial.total,841);
  assert.equal(initial.confirmed,0);
  assert.equal(initial.estimated,841);
  assert.equal(initial.remaining,159);
  assert.equal(initial.status,'판단불가');
  const estimated=summarizeWater('2026-11-29',[row('one',1200)]);
  assert.equal(estimated.status,'판단불가');
  assert.equal(estimated.provisional,true);
  assert.equal(estimated.remaining,0);
  assert.equal(estimated.excess,200);
  assert.equal(summarizeWater('2026-11-29',[row('one',1000,'확인값')]).status,'달성');
  const adjusted=summarizeWater('2026-11-29',[row('one',150,'확인값')]);
  assert.equal(adjusted.total,150);
  assert.equal(adjusted.estimated,0);
  assert.equal(summarizeWater('2026-11-29',[row('half',236.5)]).total,236.5);
});

test('no record, actual zero, unknown volume and excluded alcohol are distinct',()=>{
  assert.equal(summarizeWater('2026-11-29',[]).total,null);
  assert.equal(summarizeWater('2026-11-29',[row('zero',0,'확인값')]).total,0);
  const unknown=summarizeWater('2026-11-29',[row('unknown',null,'미확인')]);
  assert.equal(unknown.unknown,1);
  assert.equal(unknown.total,null);
  const result=summarizeWater('2026-11-29',[row('water',180),row('soda',100,'확인값','탄산수'),row('alcohol',1000,'확인값','주류'),row('soup',900,'확인값','국물')]);
  assert.equal(result.total,280);
  assert.equal(result.water,280);
  assert.equal(result.excluded,2);
});

test('KST midnight and target start limit the period denominator',()=>{
  assert.equal(waterDay('2026-11-28T14:59:59Z'),'2026-11-28');
  assert.equal(waterDay('2026-11-28T15:00:00Z'),'2026-11-29');
  const records=[row('before',1000,'확인값','물','2026-11-28T12:00:00+09:00'),row('start',1000,'확인값'),row('after',100,'추정값','커피','2026-11-30T12:00:00+09:00')];
  const period=waterPeriodSummary(records,'2026-11-01','2026-12-01');
  assert.equal(period.eligibleDays,2);
  assert.equal(period.recordedDays,2);
  assert.equal(period.average,550);
  assert.equal(period.coverage,100);
  assert.equal(period.evaluable,1);
  assert.equal(period.achievementRate,100);
  assert.equal(waterPeriodSummary([],'2026-11-01','2026-12-01').achievementRate,null);
});

test('water input rejects invalid values and preserves unknown null amounts',()=>{
  const valid={at:'2026-11-29T12:00:00+09:00',kind:'물',amount:180,accuracy:'추정값',include:true,memo:'',mealIds:[]};
  for(const amount of [-1,NaN,Infinity,'180',undefined]) assert.throws(()=>validateWaterInput({...valid,amount}));
  assert.throws(()=>validateWaterInput({...valid,at:'wrong'}));
  assert.throws(()=>validateWaterInput({...valid,at:'2026-02-30T12:00:00+09:00'}));
  assert.throws(()=>validateWaterInput({...valid,accuracy:'미확인'}));
  assert.throws(()=>validateWaterInput({...valid,amount:null}));
  assert.equal(validateWaterInput({...valid,amount:null,accuracy:'미확인'}).amount,null);
  assert.equal(validateWaterInput({...valid,kind:'주류'}).include,false);
});
