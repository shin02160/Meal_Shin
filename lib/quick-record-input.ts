import {type QuickRecord,type QuickDrink,type QuickFeeling,TimeFact} from './quick-record-contracts';
export function parseQuickText(text:string,record:QuickRecord,now=new Date().toISOString()){
 const warnings:string[]=[],feeling:Partial<QuickFeeling>={},drinks:QuickDrink[]=[],items=record.items.map(item=>({...item}));
 const fullness=['부족','적당','배부름','과식 느낌'].filter(x=>text.includes(x));if(fullness.length===1)feeling.fullness=fullness[0];else if(fullness.length>1)warnings.push('포만감 표현이 여러 개여서 직접 선택이 필요해요.');
 const conditions=['편안함','졸림','더부룩함','속쓰림','기타'].filter(x=>text.includes(x));if(conditions.length)feeling.conditions=conditions;
 const rating=text.match(/(?:만족도\s*([1-5])(?:점)?|(?:^|,)\s*([1-5])\s*(?=,|$))/);if(rating&&(text.includes('만족도')||fullness.length||conditions.length))feeling.satisfaction=Number(rating[1]||rating[2]);
 if(/걷기|산책/.test(text)){feeling.activity='활동함';feeling.activityKinds=['산책'];const minutes=text.match(/(?:걷기|산책)\s*(\d+)분/);if(minutes)feeling.activityMinutes=Number(minutes[1]);}
 if(/계단/.test(text)){feeling.activity='활동함';feeling.activityKinds=[...(feeling.activityKinds||[]),'계단 오르기'];}
 if(/활동\s*없음/.test(text)){feeling.activity='활동 안 함';feeling.activityKinds=[];feeling.activityMinutes=null;}
 if(/이동/.test(text)&&!/걷기|산책|계단/.test(text))warnings.push('이동 수단이 확인되지 않아 걷기로 처리하지 않았어요.');
 if(/다먹음|다 먹음|모두 섭취/.test(text))for(const item of items)if(item.basis==='personal_serving')item.portion='all';
 for(const item of items){const escaped=item.name.replace(/[.*+?^${}()|[\]\\]/g,'\\$&');const value=text.match(new RegExp(escaped+'\\s*(안\\s*먹음|조금|절반|반|(?:\\d+\\/\\d+)|전량|다먹음)'));if(value){const v=value[1];if(/안/.test(v))item.portion='none';else if(v==='조금')item.portion='little';else if(v==='전량'||v==='다먹음')item.portion='all';else{item.portion='fraction';if(v.includes('/')){const [a,b]=v.split('/').map(Number);if(b>0&&a>=0&&a<=b)item.fraction=a/b;else warnings.push('비율을 확인해 주세요.');}else item.fraction=.5;if(item.basis!=='personal_serving')warnings.push(item.name+'의 개인 몫/주문량 기준을 확인해 주세요.');}}}
 const timing:{mode?:QuickRecord['mode'];start?:TimeFact;end?:TimeFact}={};if(/(?:^|[,\s])종료(?:$|[,\s])/.test(text)){if(record.mode==='in_progress'&&record.start.value&&!record.end.value){timing.mode='finished';timing.end={value:now,source:'record_time'};}else warnings.push('현재 진행 중인 식사가 아니어서 종료 시각을 바꾸지 않았어요. 시각 입력에서 확인해 주세요.');}if(/^\s*시작\s*$/.test(text)){if(!record.start.value){timing.mode='in_progress';timing.start={value:now,source:'record_time'};}else warnings.push('기존 시작 시각을 보존했어요. 변경이 필요하면 시각 입력을 확인해 주세요.');}
 const broth=/국물\s*(?:X|x|안|미섭취)/.test(text)?'none' as const:undefined;
 for(const m of text.matchAll(/(물|커피|콜라|차)\s*(\d+(?:\.\d+)?)\s*(?:mL|ml)?/g))drinks.push({id:crypto.randomUUID(),kind:m[1]==='콜라'?'주스·기타':m[1],amount:Number(m[2]),accuracy:'확인값',at:{value:null,source:'unknown'},note:m[1]});
 if(/물\s*한\s*컵/.test(text))drinks.push({id:crypto.randomUUID(),kind:'물',amount:180,accuracy:'추정값',at:{value:null,source:'unknown'},note:'개인 컵 preset 180mL 추정; 실제 컵 용량 확인 필요'});
 if(/(?:한\s*잔|한\s*병)/.test(text))warnings.push('잔·병 용량은 직접 확인해 주세요.');
 if(/\d{1,2}\/\d{1,2}|\d{1,2}:\d{2}/.test(text))warnings.push('날짜·연도·시간대는 시각 입력에서 확인해 주세요.');
 if(/^\s*\d+\s*$/.test(text))warnings.push('숫자만으로 만족도나 용량을 확정하지 않아요.');
 return {patch:{...timing,...(Object.keys(feeling).length?{feeling}:{}),...(items.length?{items}:{}),...(drinks.length?{drinks}:{}),...(broth?{broth}:{})},warnings,raw:text};
}
