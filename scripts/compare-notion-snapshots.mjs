// Read-only comparison of connector row snapshots; never contacts Notion.
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const [beforePath,afterPath,outputPath]=process.argv.slice(2);
if(!beforePath||!afterPath) throw new Error('Usage: node scripts/compare-notion-snapshots.mjs BEFORE AFTER [OUTPUT]');
function payload(v){if(v.rows)return payload(v.rows);if(v.data)return v.data;if(v.results)return v;if(v.structuredContent)return payload(v.structuredContent);return payload(JSON.parse(v.content[0].text));}
function canonical(v){if(Array.isArray(v))return v.map(canonical);if(v&&typeof v==='object')return Object.fromEntries(Object.keys(v).sort().map(k=>[k,canonical(v[k])]));return v;}
function rows(v){const p=payload(v);if(p.has_more||!Array.isArray(p.results))throw new Error('Incomplete snapshot');return Object.fromEntries(p.results.map(r=>[r.url,canonical(r)]).sort(([a],[b])=>a.localeCompare(b)));}
const before=rows(JSON.parse(await readFile(beforePath,'utf8'))),after=rows(JSON.parse(await readFile(afterPath,'utf8')));
const hash=v=>createHash('sha256').update(JSON.stringify(v)).digest('hex');
const result={before:Object.keys(before).length,after:Object.keys(after).length,beforeHash:hash(before),afterHash:hash(after),added:Object.keys(after).filter(k=>!before[k]),deleted:Object.keys(before).filter(k=>!after[k]),changed:Object.keys(before).filter(k=>after[k]&&JSON.stringify(before[k])!==JSON.stringify(after[k]))};
if(outputPath)await writeFile(outputPath,JSON.stringify(result,null,2));console.log(JSON.stringify(result,null,2));
if(result.added.length||result.deleted.length||result.changed.length)process.exitCode=1;
