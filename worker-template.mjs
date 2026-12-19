const HTML=__HTML__,JS=__JS__,CSS=__CSS__;
const AB='23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
const validCode=s=>typeof s==='string'&&/^[2-9A-HJ-NP-Z]{6}$/.test(s);
const validToken=s=>typeof s==='string'&&/^[0-9a-f]{48}$/.test(s);
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(24)),b=>b.toString(16).padStart(2,'0')).join('');
const randomCode=()=>Array.from(crypto.getRandomValues(new Uint8Array(6)),b=>AB[b&31]).join('');
async function hash(v){return Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(v))),b=>b.toString(16).padStart(2,'0')).join('');}
const A=['mint','lilac','coral','sky','gold','berry'];
const H=['cap','crown','leaf','none'];
const TTL=45000, MAX_EDITS=2000;
const security={'Cache-Control':'no-store','Content-Security-Policy':"default-src 'self'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; script-src 'self'; img-src 'self' data:; base-uri 'none'; form-action 'self'",'X-Content-Type-Options':'nosniff','Referrer-Policy':'no-referrer'};
const send=(d,type='application/json',status=200)=>new Response(type==='application/json'?JSON.stringify(d):d,{status,headers:{...security,'Content-Type':type+'; charset=utf-8'}});
const error=(message,status=400)=>Object.assign(new Error(message),{status});
const gone=e=>String(e).includes('no such table');
const avatar=a=>({color:A.includes(a?.color)?a.color:'mint',hat:H.includes(a?.hat)?a.hat:'cap'});
function pos(x){
 if(!x||!['x','y','z','yaw'].every(k=>Number.isFinite(x[k])))return null;
 return {x:Math.max(-15.65,Math.min(15.65,x.x)),y:Math.max(1,Math.min(12,x.y)),z:Math.max(-15.65,Math.min(15.65,x.z)),yaw:((x.yaw%6.283)+6.283)%6.283};
}
async function data(req,url){
 const origin=req.headers.get('origin');
 if(origin&&origin!==url.origin)throw error('Ogiltigt ursprung.',403);
 if(!req.headers.get('content-type')?.startsWith('application/json'))throw error('Endast JSON.');
 const reader=req.body?.getReader();
 if(!reader)throw error('Ingen data.');
 let bytes=0,text='';const d=new TextDecoder();
 try{for(;;){const {done,value}=await reader.read();if(done)break;bytes+=value.length;if(bytes>4096){await reader.cancel();throw error('För stor begäran.',413);}text+=d.decode(value,{stream:true});}text+=d.decode();}
 finally{reader.releaseLock();}
 try{return JSON.parse(text);}catch{throw error('Ogiltig JSON.');}
}
async function schema(db){
 await db.prepare('CREATE TABLE IF NOT EXISTS vb_worlds (code TEXT PRIMARY KEY, owner_hash TEXT NOT NULL, rev INTEGER NOT NULL, edits TEXT NOT NULL, created INTEGER NOT NULL)').run();
 await db.prepare('CREATE TABLE IF NOT EXISTS vb_players (code TEXT NOT NULL, id TEXT NOT NULL, auth_hash TEXT NOT NULL, owner INTEGER NOT NULL, build INTEGER NOT NULL, last_seen INTEGER NOT NULL, avatar TEXT NOT NULL, pos TEXT NOT NULL, PRIMARY KEY (code,id))').run();
 await db.prepare('CREATE INDEX IF NOT EXISTS vb_player_presence ON vb_players(code,last_seen)').run();
}
async function world(db,code){
 if(!validCode(code))throw error('Skriv en världskod på sex tecken.');
 let w;try{w=await db.prepare('SELECT owner_hash,rev,edits FROM vb_worlds WHERE code=?').bind(code).first();}
 catch(e){if(!gone(e))throw e;}
 if(!w)throw error('Ingen värld hittades med den koden.',404);return w;
}
async function who(db,req,code){
 const given=req.headers.get('x-vb-player');
 if(!validToken(given))throw error('Gå med igen för att spela.',401);
 const h=await hash(given);
 const p=await db.prepare('SELECT id,owner,build,avatar,pos FROM vb_players WHERE code=? AND auth_hash=?').bind(code,h).first();
 if(!p)throw error('Gå med igen för att spela.',401);
 return p;
}
async function state(db,code,p,since=-1){
 const w=await world(db,code);
 const list=(await db.prepare('SELECT id,owner,build,avatar,pos FROM vb_players WHERE code=? AND last_seen>? ORDER BY id').bind(code,Date.now()-TTL).all()).results;
 return {code,rev:w.rev,...(w.rev!==since?{edits:JSON.parse(w.edits)}:{}),
  me:{id:p.id,owner:!!p.owner,build:!!p.build},
  players:list.map(({id,owner,build,avatar:a,pos:where})=>({id,owner:!!owner,build:!!build,avatar:JSON.parse(a),pos:JSON.parse(where)}))};
}
async function join(db,req,code,w,d){
 const av=avatar(d.avatar),raw=req.headers.get('x-vb-owner'),praw=token(),h=await hash(praw),owner=validToken(raw)&&await hash(raw)===w.owner_hash;
 const previous=req.headers.get('x-vb-player');const old=validToken(previous)?await hash(previous):'';
 const now=Date.now();
 const spots=[{x:.5,z:5.5},{x:-1.55,z:5.5},{x:2.55,z:5.5},{x:-1.55,z:7.6},{x:2.55,z:7.6},{x:.5,z:8.6}];
 const active=(await db.prepare('SELECT pos FROM vb_players WHERE code=? AND last_seen>? AND auth_hash<>?').bind(code,now-TTL,old).all()).results.map(p=>JSON.parse(p.pos));
 const spot=spots.find(s=>active.every(p=>Math.hypot(s.x-p.x,s.z-p.z)>.72))||spots[active.length%spots.length];
 const spawn={...spot,y:1,yaw:0};
 if(old){
  const found=await db.prepare('SELECT id,owner,build FROM vb_players WHERE code=? AND auth_hash=? AND last_seen>?').bind(code,old,now-TTL).first();
  if(found){
   const keptOwner=!!found.owner||owner,keptBuild=!!found.build||owner;
   await db.prepare('UPDATE vb_players SET owner=?,build=?,last_seen=?,avatar=?,pos=? WHERE code=? AND id=?')
    .bind(keptOwner?1:0,keptBuild?1:0,now,JSON.stringify(av),JSON.stringify(spawn),code,found.id).run();
   return {...await state(db,code,{id:found.id,owner:keptOwner,build:keptBuild}),player:previous};
  }
 }
 await db.prepare('DELETE FROM vb_players WHERE code=? AND last_seen<=?').bind(code,now-TTL).run();
 const id=token().slice(0,12);
 const made=await db.prepare('INSERT INTO vb_players(code,id,auth_hash,owner,build,last_seen,avatar,pos) SELECT ?,?,?,?,?,?,?,? WHERE (SELECT COUNT(*) FROM vb_players WHERE code=? AND last_seen>?)<16')
   .bind(code,id,h,owner?1:0,owner?1:0,now,JSON.stringify(av),JSON.stringify(spawn),code,now-TTL).run();
 if(made.meta.changes!==1)throw error('Världen är full just nu.',409);
 return {...await state(db,code,{id,owner,build:owner}),player:praw};
}
async function api(req,url,env){
 const db=env.VIBEBLOCKS_DB,p=url.pathname,code=url.searchParams.get('code');
 if(!db)throw error('Världsdatabasen är inte ansluten.',503);
 if(p==='/api/config'&&req.method==='GET')return send({needsKey:!!env.VIBEBLOCKS_CREATE_KEY});
 if(p==='/api/create'&&req.method==='POST'){
  const d=await data(req,url);
  if(env.VIBEBLOCKS_CREATE_KEY&&(typeof d.key!=='string'||d.key.length>250||await hash(d.key)!==await hash(env.VIBEBLOCKS_CREATE_KEY)))throw error('Fel startkod.',403);
  await schema(db);
  const owner=token(),owner_hash=await hash(owner);
  for(let i=0;i<8;i++){
   const code=randomCode();
   const q=await db.prepare('INSERT OR IGNORE INTO vb_worlds(code,owner_hash,rev,edits,created) VALUES(?,?,0,?,?)').bind(code,owner_hash,'{}',Date.now()).run();
   if(q.meta.changes===1){
    const j=new Request(url,{headers:{'x-vb-owner':owner}});
    return send({...await join(db,j,code,{owner_hash},d),owner},'application/json',201);
   }
  }
  throw error('Det gick inte att skapa världen.',503);
 }
 if(p==='/api/join'&&req.method==='POST')return send(await join(db,req,code,await world(db,code),await data(req,url)),'application/json',201);
 if(!['/api/sync','/api/edit','/api/grant'].includes(p)||req.method!=='POST')throw error('Sidan finns inte.',404);
 const d=await data(req,url);
 await world(db,code);
 const player=await who(db,req,code);
 if(p==='/api/sync'){
  const next=pos(d.pos),changed=d.avatar?avatar(d.avatar):JSON.parse(player.avatar);
  if(next)await db.prepare('UPDATE vb_players SET last_seen=?,pos=?,avatar=? WHERE code=? AND id=?').bind(Date.now(),JSON.stringify(next),JSON.stringify(changed),code,player.id).run();
  else await db.prepare('UPDATE vb_players SET last_seen=?,avatar=? WHERE code=? AND id=?').bind(Date.now(),JSON.stringify(changed),code,player.id).run();
  return send(await state(db,code,player,Number.isInteger(d.rev)?d.rev:-1));
 }
 if(p==='/api/grant'){
  if(!player.owner)throw error('Bara världsägaren kan ändra byggrätt.',403);
  if(typeof d.player!=='string'||!/^[0-9a-f]{12}$/.test(d.player)||typeof d.build!=='boolean')throw error('Välj en besökare.');
  const q=await db.prepare('UPDATE vb_players SET build=? WHERE code=? AND id=? AND owner=0 AND last_seen>?').bind(d.build?1:0,code,d.player,Date.now()-TTL).run();
  if(q.meta.changes!==1)throw error('Besökaren är inte kvar.',404);
  return send(await state(db,code,player,-1));
 }
 if(!player.build)throw error('Ägaren måste ge dig byggrätt först.',403);
 const {x,y,z,kind}=d;
 if(![x,y,z,kind].every(Number.isInteger)||x< -16||x>15||z< -16||z>15||y<1||y>9||kind<0||kind>10)throw error('Du kan inte bygga utanför världen.');
 const local=JSON.parse(player.pos);
 if(Math.hypot(x+.5-local.x,y-local.y,z+.5-local.z)>8)throw error('Gå närmare rutan.');
 for(let i=0;i<10;i++){
  const w=await world(db,code),edits=JSON.parse(w.edits),k=x+','+y+','+z;
  if(Object.keys(edits).length>=MAX_EDITS&&!Object.hasOwn(edits,k))throw error('Världen har nått gränsen på 2 000 ändrade rutor.',409);
  edits[k]=kind;
  const q=await db.prepare('UPDATE vb_worlds SET edits=?,rev=rev+1 WHERE code=? AND rev=? AND EXISTS (SELECT 1 FROM vb_players WHERE code=? AND id=? AND build=1)')
    .bind(JSON.stringify(edits),code,w.rev,code,player.id).run();
  if(q.meta.changes===1)return send(await state(db,code,player,-1));
  if(!(await who(db,req,code)).build)throw error('Ägaren har tagit tillbaka byggrätten.',403);
  await new Promise(r=>setTimeout(r,7+Math.random()*20));
 }
 throw error('Flera byggde samtidigt. Försök igen.',503);
}
export default {async fetch(req,env){
 try{
  const url=new URL(req.url);
  if(url.pathname.startsWith('/api/'))return await api(req,url,env);
  if(req.method!=='GET')throw error('Metoden finns inte.',405);
  if(url.pathname==='/app.js')return send(JS,'text/javascript');
  if(url.pathname==='/style.css')return send(CSS,'text/css');
  if(url.pathname==='/'||url.pathname==='/index.html')return send(HTML,'text/html');
  throw error('Sidan finns inte.',404);
 }catch(e){if(!e.status)console.error('Vibe Blocks request failed',e.name,e.message);return send({error:e.status?e.message:'Världen svarar inte just nu. Försök igen.'},'application/json',e.status||503);}
}};
