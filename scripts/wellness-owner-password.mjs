import {randomBytes,scryptSync} from 'node:crypto';
const password=randomBytes(24).toString('base64url'),salt=randomBytes(16);
console.log('Wellness 본인 확인 비밀번호 = '+password);
console.log('WELLNESS_OWNER_PASSWORD_HASH='+salt.toString('hex')+':'+scryptSync(password,salt,32).toString('hex'));

