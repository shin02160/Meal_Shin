import { scryptSync, timingSafeEqual } from 'node:crypto';
import { digest, redis, sessionKey } from './auth';
import { HttpError } from './errors';
import { limitWrites } from './report-storage';

function verifier() {
  const value=process.env.NUTRITION_OWNER_PASSWORD_HASH;
  if (!value||!/^[a-f0-9]{32}:[a-f0-9]{64}$/.test(value)) throw new HttpError(503,'개인용 식품·영양 화면은 본인 확인 설정 후 사용할 수 있습니다.');
  if(value===process.env.OWNER_PASSWORD_HASH) throw new HttpError(503,'개인용 비밀번호는 공용 접속 비밀번호와 다르게 설정해 주세요.');
  return value;
}
export async function requireNutritionOwner(request:Request) {
  const key=sessionKey(request);
  if (!key||await redis('GET',key+':nutrition-owner')!==digest(verifier())) throw new HttpError(403,'개인용 정보입니다. 본인 확인 후 조회해 주세요.');
}
export async function unlockNutrition(request:Request,password:unknown) {
  await limitWrites('nutrition-owner',10,300);
  const value=verifier();
  if(typeof password!=='string'||password.length<1||password.length>256) throw new HttpError(400,'본인 확인 비밀번호를 입력해 주세요.');
  const shared=process.env.OWNER_PASSWORD_HASH;
  if(shared&&/^[a-f0-9]{32}:[a-f0-9]{64}$/.test(shared)) {
    const [sharedSalt,sharedHash]=shared.split(':');
    if(timingSafeEqual(scryptSync(password,Buffer.from(sharedSalt,'hex'),32),Buffer.from(sharedHash,'hex'))) throw new HttpError(503,'개인용 비밀번호는 공용 접속 비밀번호와 다르게 설정해 주세요.');
  }
  const [salt,hash]=value.split(':');
  if(!timingSafeEqual(scryptSync(password,Buffer.from(salt,'hex'),32),Buffer.from(hash,'hex'))) throw new HttpError(403,'본인 확인 비밀번호를 확인해 주세요.');
  const key=sessionKey(request);
  if(!key) throw new HttpError(401,'다시 접속해 주세요.');
  await redis('SET',key+':nutrition-owner',digest(value),'EX',1800);
}

