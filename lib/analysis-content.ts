import type { ReportBodyBlock } from './report-body-contracts';

export type AnalysisItem={id:string;title:string;blocks:ReportBodyBlock[]};
const titleOf=(block:ReportBodyBlock)=>{
 if(/^heading_[1-6]$/.test(block.type))return block.text;
 // Standalone emphasis is an explicit structural title, never a semantic sentence guess.
 const bold=block.type==='paragraph' && /^(?:\*\*([^\n]+)\*\*|<b>([^\n]+)<\/b>)$/.exec(block.text.trim());
 return bold ? bold[1]??bold[2] : null;
};
export function analysisItems(blocks:ReportBodyBlock[],fallback:string,actions=false):AnalysisItem[] {
 const items:AnalysisItem[]=[];let current:AnalysisItem|undefined;
 for(const block of blocks){
  const title=titleOf(block);
  if(title || actions && block.type==='numbered_list_item'){
   current={id:block.id,title:title??fallback+' '+(items.length+1),blocks:title?[]:[{...block,type:'paragraph'}]};items.push(current);
  }else{
   if(!current){current={id:block.id,title:fallback,blocks:[]};items.push(current);}
   current.blocks.push(block);
  }
 }
 return items;
}
const fields=[['근거','basis'],['핵심 근거','basis'],['해석','interpretation'],['발생 패턴','interpretation'],['유지 행동','action'],['실천','action'],['방법','action'],['실천 방법','action'],['측정 기준','check'],['확인 기준','check'],['다음 확인 기준','check']] as const;
export function explicitAnalysisFields(blocks:ReportBodyBlock[]) {
 const result:{kind:'basis'|'interpretation'|'action'|'check'|'original';blocks:ReportBodyBlock[]}[]=[];
 for(const block of blocks){
  const field=block.type==='paragraph' ? fields.find(([label])=>block.text.startsWith(label+':') || block.text.startsWith(label+'：')) : undefined;
  if(field)result.push({kind:field[1],blocks:[{...block,text:block.text.slice(field[0].length+1).trim()}]});
  else {const last=result.at(-1);if(last?.kind==='original')last.blocks.push(block);else result.push({kind:'original',blocks:[block]});}
 }
 return result;
}
export function feedbackSource(block:ReportBodyBlock) {
 if(block.type==='paragraph' && block.text.startsWith('AI 해석:'))return 'ai';
 if(block.type==='paragraph' && block.text.startsWith('강사 직접 의견 요약:'))return 'coach-summary';
 return 'original';
}
