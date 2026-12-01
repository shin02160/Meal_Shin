// Never upgrade persisted legacy hashes on read. Unknown algorithms stay unverified.
export const expandedReportFingerprint=(value:string)=>/^period-v2:[a-f0-9]{64}$/i.test(value);
export const comparableReportFingerprint=(value:string)=>/^[a-f0-9]{64}$/i.test(value)||expandedReportFingerprint(value);
export const reportFingerprintMatches=(stored:string,current:string)=>comparableReportFingerprint(stored)&&stored.toLowerCase()===current.toLowerCase();
