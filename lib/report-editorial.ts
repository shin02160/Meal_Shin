import type { ReportBodyBlock } from './report-body-contracts';
import type { ReportVersion } from './report-contracts';

export type ReviewSection='summary'|'goals'|'strengths'|'improvements'|'feedback'|'suggestions'|'other';
export function sectionFor(title:string):ReviewSection {
  const value=title.replace(/\\/g,'').replace(/^\d+[.)]\s*/, '').replace(/\s/g,'');
  if(/주간결론|이번주결론|종합총평|종합결론|월간결론/.test(value))return 'summary';
  if(/긍정적변화|잘하고있는|유지할습관/.test(value))return 'strengths';
  if(/개선필요|개선우선|바꿀행동/.test(value))return 'improvements';
  if(/강사의견|강사피드백/.test(value))return 'feedback';
  if(/다음.*제안|추가목표제안/.test(value))return 'suggestions';
  if(/목표.*평가|목표달성|목표별|원본검증.*평가|다음.*확정목표/.test(value))return 'goals';
  return 'other';
}
export function editorialSections(row:ReportVersion|null) {
  const sections:Record<ReviewSection,ReportBodyBlock[]>={summary:[],goals:[],strengths:[],improvements:[],feedback:[],suggestions:[],other:[]};
  let section:ReviewSection='other';
  for(const block of row?.imported?.body??[]){
    if(['heading_1','heading_2','heading_3'].includes(block.type)){
      const next=sectionFor(block.text);
      if(next!=='other'){section=next;continue;}
      // Unnumbered h3 headings may be subtopics of an existing section.
      if(block.type!=='heading_3'||/^\d+[.)]\s*/.test(block.text))section='other';
      sections[section].push(block);
    }else sections[section].push(block);
  }
  const summary=sections.summary.filter(block=>['paragraph','quote','callout'].includes(block.type)).map(block=>block.text).filter(Boolean).join('\n\n')||row?.draft?.summary.text||'';
  return {sections,summary,organized:Object.entries(sections).some(([key,blocks])=>key!=='other'&&blocks.length>0)};
}
