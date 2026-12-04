import {readdir,readFile} from 'node:fs/promises';
const directory=new URL('../.next/static/chunks/',import.meta.url);
const forbidden=['meal:nutrition:v1:job:','meal:session:','NUTRITION_AUTOMATION_TOKEN','derivePassword'];
for(const name of await readdir(directory)){if(!name.endsWith('.js'))continue;const content=await readFile(new URL(name,directory),'utf8');for(const value of forbidden)if(content.includes(value))throw Error('Server-only module found in browser chunk: '+name+' ('+value+')');}
console.log('Browser chunks contain no nutrition job or authentication modules.');
