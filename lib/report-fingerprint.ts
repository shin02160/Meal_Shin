// Existing period reports use unprefixed SHA-256. Unknown algorithms are not comparable.
export const comparableReportFingerprint=(value:string)=>/^[a-f0-9]{64}$/i.test(value);
export const reportFingerprintMatches=(stored:string,current:string)=>comparableReportFingerprint(stored)&&stored.toLowerCase()===current;
