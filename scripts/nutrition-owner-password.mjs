import {randomBytes,scryptSync} from 'node:crypto';
const password=randomBytes(24).toString('base64url');
const salt=randomBytes(16);
console.log('개인용 식품·영양 비밀번호 = '+password);
console.log('NUTRITION_OWNER_PASSWORD_HASH='+salt.toString('hex')+':'+scryptSync(password,salt,32).toString('hex'));

