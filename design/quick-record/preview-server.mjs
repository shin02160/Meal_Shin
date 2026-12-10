// Local-only R0 design preview; no production routes or environment credentials.
import {createServer} from 'node:http';
import {readFile} from 'node:fs/promises';
import {fileURLToPath} from 'node:url';
import {dirname,join,resolve} from 'node:path';
import {createRequire} from 'node:module';
const root=resolve(dirname(fileURLToPath(import.meta.url)),'../..');
const require=createRequire(join(root,'package.json'));
const {build}=require('esbuild');
const bundle=await build({entryPoints:[join(root,'design/quick-record/preview.tsx')],absWorkingDir:root,bundle:true,write:false,outdir:'preview-assets',platform:'browser',jsx:'automatic',define:{'process.env.NODE_ENV':'"production"'},plugins:[{name:'local-preview-link',setup(b){
 b.onResolve({filter:/^next\/link$/},()=>({path:'link',namespace:'preview'}));
 b.onLoad({filter:/.*/,namespace:'preview'},()=>({contents:"import React from 'react';export default function Link({children,...props}){return React.createElement('a',props,children)}",loader:'js',resolveDir:root}));
}}]});
const js=bundle.outputFiles.find(f=>f.path.endsWith('.js')).text;
const extraCss=bundle.outputFiles.find(f=>f.path.endsWith('.css')).text;
const css=(await Promise.all(['app/styles.css','app/review/diary.css','app/review/phase2.css'].map(p=>readFile(join(root,p),'utf8')))).join('\n')+'\n'+extraCss;
const html='<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Meal Note · 간편 기록 격리 시안</title><link rel="stylesheet" href="/preview.css"></head><body><div id="root"></div><script src="/preview.js"></script></body></html>';
const headers={'Cache-Control':'no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"default-src 'none'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' blob: data:; font-src 'self'; connect-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'"};
const server=createServer(async(req,res)=>{
 try{
  if(req.method!=='GET'){res.writeHead(405,headers);res.end();return;}
  const path=new URL(req.url,'http://localhost').pathname;
  if(path==='/'){res.writeHead(200,{...headers,'Content-Type':'text/html; charset=utf-8'});res.end(html);}
  else if(path==='/preview.js'){res.writeHead(200,{...headers,'Content-Type':'text/javascript; charset=utf-8'});res.end(js);}
  else if(path==='/preview.css'){res.writeHead(200,{...headers,'Content-Type':'text/css; charset=utf-8'});res.end(css);}
  else if(/^\/fonts\/[A-Za-z0-9-]+\.(woff2|ttf)$/.test(path)){
   const font=await readFile(join(root,'public',path));res.writeHead(200,{...headers,'Content-Type':path.endsWith('.ttf')?'font/ttf':'font/woff2'});res.end(font);
  }else{res.writeHead(404,headers);res.end();}
 }catch{res.writeHead(404,headers);res.end();}
});
const port=Number(process.env.QUICK_RECORD_PREVIEW_PORT||8788);
server.listen(port,'127.0.0.1',()=>console.log('R0 fictional-data preview: http://127.0.0.1:'+port));
for(const signal of ['SIGTERM','SIGINT'])process.on(signal,()=>server.close(()=>process.exit(0)));
