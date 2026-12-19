import {mkdirSync,readFileSync,writeFileSync,existsSync} from 'node:fs';
const r=f=>readFileSync(new URL(f,import.meta.url),'utf8'),out=new URL('./dist/',import.meta.url);
const modelFile=new URL('models.json',import.meta.url);
const models=existsSync(modelFile)?JSON.parse(readFileSync(modelFile,'utf8')):{};
for(const [id,m] of Object.entries(models)){
 const v=m?.vertices||m,ranges=m.accentVertexRanges;
 if(!Array.isArray(v)||v.length%18||v.length>210000||!v.every(Number.isFinite))throw Error('Invalid unindexed mesh: '+id);
 if(ranges&&!ranges.every(([a,n],i)=>Number.isInteger(a)&&Number.isInteger(n)&&a%3===0&&n>0&&n%3===0&&a>=0&&a+n<=v.length/6&&(!i||a>=ranges[i-1][0]+ranges[i-1][1])))throw Error('Invalid accent ranges: '+id);
 if(m.limbRanges){
  const rig=m.limbRanges,parts=Object.values(rig).sort((a,b)=>a.start-b.start);
  const keys=['leftLeg','rightLeg','leftArm','rightArm'];
  if(id!=='avatar'||Object.keys(rig).length!==keys.length||!keys.every(k=>Object.hasOwn(rig,k))||!parts.every(({start,count,pivot},i)=>
   Number.isInteger(start)&&Number.isInteger(count)&&start>=0&&start%3===0&&count>0&&count%3===0&&start+count<=v.length/6&&
   Array.isArray(pivot)&&pivot.length===3&&pivot.every(Number.isFinite)&&(!i||start>=parts[i-1].start+parts[i-1].count)))throw Error('Invalid avatar limbs: '+id);
 }
}
const assets={HTML:r('index.html'),CSS:r('style.css'),JS:r('app.js'),MODELS:JSON.stringify(models)};
mkdirSync(out,{recursive:true});
writeFileSync(new URL('_worker.js',out),r('worker-template.mjs').replace(/__(HTML|CSS|JS|MODELS)__/g,(_,name)=>JSON.stringify(assets[name])));
for(const f of ['_routes.json','index.html'])writeFileSync(new URL(f,out),r(f));
