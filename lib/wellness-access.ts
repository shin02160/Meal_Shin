import {scryptSync,timingSafeEqual} from 'node:crypto';
import {digest,redis,sessionKey} from './auth';
import {HttpError} from './errors';
import {limitWrites} from './report-storage';
function verifier() {
 const value=process.env.WELLNESS_OWNER_PASSWORD_HASH||process.env.NUTRITION_OWNER_PASSWORD_HASH;
 if(!value||!/^[a-f0-9]{32}:[a-f0-9]{64}$/.test(value))throw new HttpError(503,'Wellness 본인 확인 비밀번호를 서버에 설정해 주세요.');
 if(value===process.env.OWNER_PASSWORD_HASH)throw new HttpError(503,'Wellness 비밀번호는 공용 접속 비밀번호와 달라야 합니다.');
 return value;
}
export async function requireWellnessOwner(request:Request) {
 const key=sessionKey(request);
 const stored=key?await redis<string|null>('GET',key+':wellness-owner'):null;
 if(!stored||stored!==digest(verifier()))throw new HttpError(403,'새 건강 정보는 본인 확인 후에만 조회할 수 있습니다.');
}
export async function unlockWellness(request:Request,password:unknown) {
 await limitWrites('wellness-owner',10,300);
 if(typeof password!=='string'||!password||password.length>256)throw new HttpError(400,'본인 확인 비밀번호를 입력해 주세요.');
 const value=verifier(),[salt,hash]=value.split(':');
 const shared=process.env.OWNER_PASSWORD_HASH;
 if(shared&&/^[a-f0-9]{32}:[a-f0-9]{64}$/.test(shared)){const [s,h]=shared.split(':');if(timingSafeEqual(scryptSync(password,Buffer.from(s,'hex'),32),Buffer.from(h,'hex')))throw new HttpError(503,'Wellness 비밀번호는 공용 접속 비밀번호와 달라야 합니다.');}
 if(!timingSafeEqual(scryptSync(password,Buffer.from(salt,'hex'),32),Buffer.from(hash,'hex')))throw new HttpError(403,'본인 확인 비밀번호를 확인해 주세요.');
 const key=sessionKey(request);if(!key)throw new HttpError(401,'사이트에 다시 접속해 주세요.');
 await redis('SET',key+':wellness-owner',digest(value),'EX',1800);
}
