import type { ReportVersion,ReportView } from './report-contracts';
import type { ReportBodyBlock } from './report-body-contracts';

// Match explicit table labels only. Never infer historical statistics from narrative prose.
export function storedMetric(row:ReportVersion|null|undefined,label:string):string|null {
  const normalize=(s:string)=>s.replace(/\s/g,'');
  function find(blocks:ReportBodyBlock[]):string|null {
    for(const block of blocks){
      if(block.type==='table_row' && block.cells?.length===2 && normalize(block.cells[0])===normalize(label))return block.cells[1];
      const nested=find(block.children);if(nested)return nested;
    }
    return null;
  }
  return find(row?.imported?.body??[]);
}
export function sugarComparison(view:ReportView) {
  const current=view.stats.indicators?.sugar;
  const row=view.analysis;
  const stored=storedMetric(row,'단맛 간식·음료') ?? (!row?.imported && row?.stats.indicators ?
    '후보 '+row.stats.indicators.sugar.candidateDays+'일 / '+row.stats.indicators.days.length+'일 (저장 당시 기준)' : null);
  // Legacy prose has no comparable classification/coverage version. Equality cannot be assumed.
  return {stored,checking:!!row?.imported || !!stored && (!!current?.uncertainDays || !!current?.unverifiedDays),
    current:current ? '후보 '+current.candidateDays+'일 · 불명확 '+current.uncertainDays+'일 / '+view.stats.indicators.days.length+'일' : null};
}
