// Run locally; never commit or share the printed token or a shortcut containing it.
import {randomBytes} from 'node:crypto';
console.log('SLEEP_SYNC_TOKEN='+randomBytes(32).toString('base64url'));
