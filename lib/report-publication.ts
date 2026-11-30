import { isDate,timestamp } from './date';
import type { ReportVersion } from './report-contracts';

// Confirming a report approves its content for authenticated app readers.
// It never changes access to the original meals, media, notes or assessments.
export function isReportPublished(row:Pick<ReportVersion,'state'|'confirmedAt'>) {
  const at=row.confirmedAt ?? '';
  return row.state==='확정' && (isDate(at) || isDate(at.slice(0,10)) && Number.isFinite(timestamp(at)));
}

export function publishedReportView(row:ReportVersion,available:ReadonlySet<string>):ReportVersion {
  const sources=row.sources.filter(ref=>available.has(ref.kind+':'+ref.id+':'+ref.date));
  const ids=new Set(sources.map(ref=>ref.id));
  const claim=<T extends {evidence:string[]}>(item:T):T => ({...item,evidence:item.evidence.filter(id=>ids.has(id))});
  return {...row,sources,fingerprintScope:undefined,weeklyRefs:[],draft:row.draft ? {
    ...row.draft,summary:claim(row.draft.summary),observations:row.draft.observations.map(claim),
    strengths:row.draft.strengths.map(claim),interpretations:row.draft.interpretations.map(claim),
    improvements:row.draft.improvements.map(claim),goalAssessments:row.draft.goalAssessments.map(claim),
    proposedGoals:row.draft.proposedGoals.map(claim),
  } : null};
}
