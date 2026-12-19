import {mkdirSync,readFileSync,writeFileSync} from 'node:fs';
const r=f=>readFileSync(new URL(f,import.meta.url),'utf8'),out=new URL('./dist/',import.meta.url);
const assets={HTML:r('index.html'),CSS:r('style.css'),JS:r('app.js')};
mkdirSync(out,{recursive:true});
writeFileSync(new URL('_worker.js',out),r('worker-template.mjs').replace(/__(HTML|CSS|JS)__/g,(_,name)=>JSON.stringify(assets[name])));
for(const f of ['_routes.json','index.html'])writeFileSync(new URL(f,out),r(f));
