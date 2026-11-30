import type { ReportValidation,ReportView } from '../../../lib/report-contracts';

export function ReportAvailability({view}:{view:ReportView}) {
  if (!view.reportExists) return <p className="diary-muted">저장된 AI 분석이 없습니다.</p>;
  if (view.savedAnalysis?.access==='protected') return <p role="status">저장된 보고서 v{view.savedAnalysis.version} · {view.savedAnalysis.state}. 근거의 공유 범위를 확인할 수 없어 본문을 보호했습니다. 원본 관리자에게 확인해 주세요.</p>;
  if (!view.analysis) return <p className="diary-muted">저장된 보고서에 AI 초안이 등록되지 않았습니다.</p>;
  if (!view.analysis.draft && !view.analysis.imported?.body?.length) return <p className="diary-muted">저장된 보고서의 AI 초안과 본문이 비어 있습니다.</p>;
  if (view.savedAnalysis?.publicationApproved) return <p role="status">확정 승인된 보고서입니다. 비공개 원본의 열람 권한은 변경되지 않습니다.</p>;
  return null;
}
export function ReportValidationNotice({validation,needsReview}:{validation:ReportValidation|null;needsReview:boolean}) {
  return <>
    {validation==='unverified'&&<p role="status">데이터 검증 미수행 · 저장된 데이터 지문이 없는 레거시 분석입니다. 원본 변경 여부를 판단하지 않았습니다.</p>}
    {validation==='unavailable'&&<p role="status">데이터 검증 보류 · 근거의 공유 범위를 확인한 뒤 비교할 수 있습니다.</p>}
    {needsReview&&<p role="status" className="error">저장된 데이터 지문과 현재 원본이 달라 재검토가 필요합니다.</p>}
  </>;
}
