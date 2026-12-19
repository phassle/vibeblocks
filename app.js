'use strict';
const $=id=>document.getElementById(id);
const COLORS={mint:'#80eaba',lilac:'#bca5ff',coral:'#ff9c88',sky:'#85ddff',gold:'#ffd36d',berry:'#e993c9'};
const BLOCKS=[null,['Gräs','#72ad5f'],['Ek','#ae7b51'],['Tegel','#c97561'],['Smaragd','#65b69b'],['Sol','#eac779'],['Lavendel','#ad99d8'],['Himmel','#85cedd'],['Sten','#bcc1ac'],['Löv','#43866b'],['Vit kalk','#e9dfbc']];
const key=(x,y,z)=>x+','+y+','+z;
const rgb=c=>[parseInt(c.slice(1,3),16)/255,parseInt(c.slice(3,5),16)/255,parseInt(c.slice(5,7),16)/255];
const clamps=(x,a,b)=>Math.max(a,Math.min(b,x));
const saved=(k)=>{try{return localStorage.getItem('vb:'+k)||'';}catch{return '';}};
const keep=(k,v)=>{try{if(v)localStorage.setItem('vb:'+k,v);else localStorage.removeItem('vb:'+k);}catch{}};
const session=(k,v)=>{try{if(v!==undefined){if(v)sessionStorage.setItem('vb:'+k,v);else sessionStorage.removeItem('vb:'+k);}return sessionStorage.getItem('vb:'+k)||'';}catch{return '';}};
const cleanCode=s=>String(s||'').trim().toUpperCase().replace(/[^2-9A-HJ-NP-Z]/g,'').slice(0,6);
const AVATAR_COLORS=Object.keys(COLORS),HATS=['cap','crown','leaf','none'];
let custom;try{custom=JSON.parse(saved('avatar'));}catch{}
const avatar={color:AVATAR_COLORS.includes(custom?.color)?custom.color:'mint',hat:HATS.includes(custom?.hat)?custom.hat:'cap'};
$('avatar-color').value=avatar.color;$('avatar-hat').value=avatar.hat;
let room='',owner='',client='',world=null,live=false,busy=false,editing=false,joining=false;
let syncing=false,restart=false,scene=null,noticeTimer=null,raf=0,netTimer=null,selected=3;
let me={x:.5,y:1,z:5.5,yaw:0,pitch:0,vy:0,grounded:true},stick={x:0,z:0,id:null},look={id:null,x:0,y:0};
const keys=new Set(),people=new Map(),initial=baseTown();
const touchMode=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
document.body.classList.toggle('touch',touchMode);
function message(text){
 const e=live?$('toast'):$('menu-status');e.textContent=text;
 if(live){clearTimeout(noticeTimer);e.hidden=!text;if(text)noticeTimer=setTimeout(()=>{e.hidden=true;},2750);}
}
function baseTown(){
 const m=new Map(),put=(x,y,z,k)=>m.set(key(x,y,z),k);
 for(let x=-16;x<=15;x++)for(let z=-16;z<=15;z++){
  const path=(Math.abs(x)<=2||Math.abs(z)<=2)||(Math.abs(x)<=4&&Math.abs(z)<=4);
  put(x,0,z,path?((x+z)%4===0?10:8):1);
 }
 const house=(x,z,wall,roof)=>{
  for(let dx=0;dx<6;dx++)for(let dz=0;dz<5;dz++)put(x+dx,0,z+dz,2);
  for(let dx=0;dx<6;dx++)for(let dz=0;dz<5;dz++)if(!dx||dx===5||!dz||dz===4)for(let y=1;y<=3;y++){
    if(dz===4&&dx===3&&y<3)continue;
    put(x+dx,y,z+dz,(y===2&&((!dz&&(dx===1||dx===4))||(dz===4&&(dx===1||dx===4))||((!dx||dx===5)&&dz===2)))?7:wall);
  }
  for(let dx=-1;dx<=6;dx++)for(let dz=-1;dz<=5;dz++){
   put(x+dx,4,z+dz,roof);
   if(dx>=1&&dx<=4)put(x+dx,5,z+dz,roof);
   if(dx===2||dx===3)put(x+dx,6,z+dz,roof);
  }
  put(x+3,0,z+5,10);
 };
 house(-12,-11,10,3);house(6,-11,6,2);house(-12,6,5,4);house(7,7,10,6);
 for(const [x,z] of [[-13,-3],[-7,-5],[6,-4],[13,-4],[-14,3],[-7,12],[13,13],[5,11],[-2,-13],[3,-13]]){
   for(let y=1;y<=3;y++)put(x,y,z,2);
   for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){put(x+a,3,z+b,9);if(!a||!b)put(x+a,4,z+b,9);}
   put(x,5,z,4);
 }
 for(let x=-1;x<=1;x++)for(let z=-1;z<=1;z++)put(x,1,z,7);
 put(0,2,0,10);put(0,3,0,7);
 for(const [x,z] of [[-3,-3],[3,3],[-3,3],[3,-3]]){
  put(x,1,z,2);put(x,2,z,2);put(x,3,z,5);
 }
 return m;
}
function currentMap(edits){
 const map=new Map(initial);
 for(const [k,v] of Object.entries(edits||{})){if(v)map.set(k,v);else map.delete(k);}
 return map;
}
const UNIT=[[[0,0,0],[0,0,1],[0,1,1],[0,1,0]],[[1,0,1],[1,0,0],[1,1,0],[1,1,1]],[[0,0,1],[0,0,0],[1,0,0],[1,0,1]],[[0,1,0],[0,1,1],[1,1,1],[1,1,0]],[[1,0,0],[0,0,0],[0,1,0],[1,1,0]],[[0,0,1],[1,0,1],[1,1,1],[0,1,1]]];
const ADJ=[[-1,0,0],[1,0,0],[0,-1,0],[0,1,0],[0,0,-1],[0,0,1]];
const SHADE=[.79,.9,.57,1.08,.72,.95];
function face(verts,indices,color,mul=1){
 const c=color.map(x=>Math.min(1,x*mul));
 for(const i of [0,1,2,0,2,3])verts.push(...indices[i],...c);
}
function box(verts,x,y,z,w,h,d,color,angle=0,ox=0,oz=0){
 const sin=Math.sin(angle),cos=Math.cos(angle);
 const rotate=(qx,qy,qz)=>{const a=qx-ox,b=qz-oz;return [a*cos+b*sin+ox,qy,-a*sin+b*cos+oz];};
 for(let i=0;i<6;i++)face(verts,UNIT[i].map(([a,b,c])=>rotate(x+a*w,y+b*h,z+c*d)),color,SHADE[i]);
}
function townMesh(blocks){
 const v=[];
 for(const [k,kind] of blocks){
  const [x,y,z]=k.split(',').map(Number),c=rgb(BLOCKS[kind][1]);
  const variation=.95+(((x*199+z*227+y*17)%19+19)%19)/170;
  for(let i=0;i<6;i++){
   const [dx,dy,dz]=ADJ[i];
   if(blocks.has(key(x+dx,y+dy,z+dz))||(y===0&&i===2))continue;
   face(v,UNIT[i].map(([a,b,c])=>[x+a,y+b,z+c]),c,SHADE[i]*variation);
  }
 }
 return new Float32Array(v);
}
function lookDir(){const c=Math.cos(me.pitch);return [-Math.sin(me.yaw)*c,Math.sin(me.pitch),-Math.cos(me.yaw)*c];}
function viewProjection(aspect){
 const f=1/Math.tan(Math.PI*66/360),n=.045,far=64;
 const p=[f/aspect,0,0,0,0,f,0,0,0,0,(far+n)/(n-far),-1,0,0,2*far*n/(n-far),0];
 const [a,b,c]=lookDir(),l=Math.hypot(a,c),x=-c/l,z=a/l;
 const ux=-z*b,uy=z*a-x*c,uz=x*b,ey=me.y+1.53;
 const v=[x,ux,-a,0,0,uy,-b,0,z,uz,-c,0,-(x*me.x+z*me.z),-(ux*me.x+uy*ey+uz*me.z),a*me.x+b*ey+c*me.z,1];
 const out=new Float32Array(16);
 for(let col=0;col<4;col++)for(let row=0;row<4;row++)for(let j=0;j<4;j++)out[col*4+row]+=p[j*4+row]*v[col*4+j];
 return out;
}
function renderEngine(canvas){
 const gl=canvas.getContext('webgl',{antialias:true,alpha:false});
 if(!gl)throw Error('WebGL saknas. Prova att öppna länken i Safari eller Chrome.');
 const sh=(t,s)=>{const q=gl.createShader(t);gl.shaderSource(q,s);gl.compileShader(q);if(!gl.getShaderParameter(q,gl.COMPILE_STATUS))throw Error('Världen kunde inte ritas på den här enheten.');return q;};
 const program=gl.createProgram();
 gl.attachShader(program,sh(gl.VERTEX_SHADER,'attribute vec3 p;attribute vec3 c;uniform mat4 m;varying vec3 color;varying float distance;void main(){gl_Position=m*vec4(p,1.);color=c;distance=gl_Position.w;}'));
 gl.attachShader(program,sh(gl.FRAGMENT_SHADER,'precision mediump float;varying vec3 color;varying float distance;void main(){float fog=smoothstep(18.,52.,distance);gl_FragColor=vec4(mix(color,vec3(.69,.86,.81),fog),1.);}'));
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Grafikstarten misslyckades.');
 const pa=gl.getAttribLocation(program,'p'),ca=gl.getAttribLocation(program,'c'),mat=gl.getUniformLocation(program,'m');
 const ground=gl.createBuffer(),dynamic=gl.createBuffer(),wire=gl.createBuffer();
 let size=0;
 gl.useProgram(program);gl.enableVertexAttribArray(pa);gl.enableVertexAttribArray(ca);
 gl.enable(gl.DEPTH_TEST);gl.clearColor(.69,.86,.81,1);
 function draw(buf,n,mode){
  gl.bindBuffer(gl.ARRAY_BUFFER,buf);
  gl.vertexAttribPointer(pa,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(ca,3,gl.FLOAT,false,24,12);
  gl.drawArrays(mode||gl.TRIANGLES,0,n);
 }
 function push(data,buf,usage){gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,data,usage);}
 return {
  set(map){const v=townMesh(map);size=v.length/6;push(v,ground,gl.STATIC_DRAW);},
  render(dt,target){
   const ratio=Math.min(1.7,devicePixelRatio||1),w=Math.max(1,Math.floor(canvas.clientWidth*ratio)),h=Math.max(1,Math.floor(canvas.clientHeight*ratio));
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
   gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniformMatrix4fv(mat,false,viewProjection(w/h));
   draw(ground,size);
   const v=[];
   for(const p of people.values()){
    const s=p.draw,t=p.pos,j=Math.min(1,dt*7);s.x+=(t.x-s.x)*j;s.y+=(t.y-s.y)*j;s.z+=(t.z-s.z)*j;
    let a=t.yaw-s.yaw;while(a>Math.PI)a-=2*Math.PI;while(a< -Math.PI)a+=2*Math.PI;s.yaw+=a*j;
    const {x,y,z,yaw}=s,c=rgb(COLORS[p.avatar.color]||COLORS.mint),light=[.92,.79,.64],dark=[.14,.20,.24];
    const b=(dx,dy,dz,w,h,d,col)=>box(v,x+dx,y+dy,z+dz,w,h,d,col,yaw,x,z);
    b(-.25,.42,-.19,.5,.5,.38,c);b(-.215,.94,-.21,.43,.42,.42,light);
    b(-.41,.4,-.14,.14,.46,.28,c);b(.27,.4,-.14,.14,.46,.28,c);
    b(-.23,.04,-.16,.19,.38,.32,dark);b(.04,.04,-.16,.19,.38,.32,dark);
    b(-.122,1.16,-.223,.048,.045,.02,dark);b(.076,1.16,-.223,.048,.045,.02,dark);
    if(p.avatar.hat==='cap'){b(-.24,1.34,-.24,.48,.12,.48,c);b(-.23,1.33,-.38,.46,.05,.22,c);}
    if(p.avatar.hat==='crown'){b(-.23,1.34,-.22,.46,.08,.44,[.98,.73,.22]);for(const dx of [-.21,-.055,.10])b(dx,1.42,-.21,.105,.13,.42,[1,.83,.31]);}
    if(p.avatar.hat==='leaf')b(-.045,1.33,-.09,.12,.26,.18,[.31,.72,.32]);
   }
   if(v.length){push(new Float32Array(v),dynamic,gl.DYNAMIC_DRAW);draw(dynamic,v.length/6);}
   if(target){
    const t=[],s=.004,[x,y,z]=target,bits=[[0,0,0],[1,0,0],[1,0,1],[0,0,1],[0,1,0],[1,1,0],[1,1,1],[0,1,1]];
    for(const i of [0,1,1,2,2,3,3,0,4,5,5,6,6,7,7,4,0,4,1,5,2,6,3,7]){const[a,b,c]=bits[i];t.push(x+a*(1+2*s)-s,y+b*(1+2*s)-s,z+c*(1+2*s)-s,1,1,.75);}
    push(new Float32Array(t),wire,gl.DYNAMIC_DRAW);draw(wire,t.length/6,gl.LINES);
   }
  }
 };
}
function solid(map,x,y,z){return map.has(key(x,y,z));}
function space(x,y,z){
 for(const dx of [-.23,.23])for(const dz of [-.23,.23])for(const dy of [.005,.8,1.65]){
   if(solid(world.blocks,Math.floor(x+dx),Math.floor(y+dy),Math.floor(z+dz)))return false;
 }
 return true;
}
function physic(dt){
 let x=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0)+stick.x;
 let z=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0)+stick.z;
 const m=Math.max(1,Math.hypot(x,z));x/=m;z/=m;
 const s=Math.sin(me.yaw),c=Math.cos(me.yaw),speed=4.3*dt;
 const nx=clamps(me.x+(x*c-z*s)*speed,-15.65,15.65),nz=clamps(me.z+(-x*s-z*c)*speed,-15.65,15.65);
 if(space(nx,me.y,me.z))me.x=nx;
 if(space(me.x,me.y,nz))me.z=nz;
 me.vy-=13*dt;
 const y=me.y+me.vy*dt;
 if(y<1){me.y=1;me.vy=0;me.grounded=true;}
 else if(space(me.x,y,me.z)){me.y=y;me.grounded=false;}
 else {if(me.vy<0){const edge=Math.floor(y+.005)+1;if(space(me.x,edge,me.z))me.y=edge;me.grounded=true;}me.vy=0;}
}
function target(){
 let last=null;
 const [a,b,c]=lookDir();
 for(let t=.06;t<=6.05;t+=.054){
  const q=[Math.floor(me.x+a*t),Math.floor(me.y+1.53+b*t),Math.floor(me.z+c*t)];
  if(last&&q[0]===last[0]&&q[1]===last[1]&&q[2]===last[2])continue;
  if(solid(world.blocks,...q))return {hit:q,empty:last};
  last=q;
 }
 return null;
}
function jump(){if(live&&me.grounded){me.vy=5.7;me.grounded=false;}}
async function api(path,body,headers={}){
 const h=body===null?{...headers}:{...headers,'Content-Type':'application/json'};
 const r=await fetch(path,{method:body===null?'GET':'POST',headers:h,...(body===null?{}:{body:JSON.stringify(body)})});
 const d=await r.json();if(!r.ok)throw Object.assign(Error(d.error||'Något gick fel.'),{status:r.status});return d;
}
function path(action){return '/api/'+action+'?code='+room;}
function headers(){return {'x-vb-player':client};}
let lastDraw='',avDirty=false;
function nameFor(id){const names=['Eko','Nova','Pärla','Gnista','Frö','Moln','Blixt','Mossa','Våg','Kotte','Löv','Sol','Komet','Kvist','Dis','Måne'];return names[parseInt(id.slice(0,2),16)%names.length]+' '+id.slice(-2).toUpperCase();}
function updateFriends(){
 $('count').textContent=String(world.players.length);
 const sig=JSON.stringify(world.players.map(p=>[p.id,p.owner,p.build,p.avatar.color]))+world.me.build;
 if(sig===lastDraw)return;
 lastDraw=sig;
 $('build-status').textContent=world.me.owner?'Ägare · kan bygga':world.me.build?'Byggare · kan bygga':'Besökare · utforska';
 $('break').disabled=$('place').disabled=!world.me.build;
 const ul=$('friends');ul.replaceChildren();
 for(const p of world.players){
  const li=document.createElement('li'),group=document.createElement('span'),chip=document.createElement('i');
  group.className='who';chip.className='chip';chip.style.background=COLORS[p.avatar.color]||COLORS.mint;group.append(chip,document.createTextNode(p.id===world.me.id?'Du'+(p.owner?' · ägare':''):nameFor(p.id)+(p.owner?' · ägare':p.build?' · byggare':'')));
  li.append(group);
  if(world.me.owner&&!p.owner){
   const b=document.createElement('button');b.textContent=p.build?'Ta bort byggrätt':'Ge byggrätt';b.addEventListener('click',()=>grant(p.id,!p.build));li.append(b);
  }
  ul.append(li);
 }
}
function update(s){
 if(!world)return;
 if(s.rev<world.rev)return;
 if(s.edits){world.blocks=currentMap(s.edits);if(scene)scene.set(world.blocks);}
 world.me=s.me;world.rev=s.rev;world.players=s.players;
 const seen=new Set();
 for(const p of s.players){if(p.id===s.me.id)continue;seen.add(p.id);const old=people.get(p.id),jump=Math.hypot((old?.draw.x??0)-p.pos.x,(old?.draw.z??0)-p.pos.z)>8;people.set(p.id,{pos:p.pos,avatar:p.avatar,draw:!old||jump?{...p.pos}:old.draw});}
 for(const id of people.keys())if(!seen.has(id))people.delete(id);
 updateFriends();
}
async function ping(){
 if(!live||syncing||editing||restart)return;
 syncing=true;
 const token=client;
 try{
  const d=await api(path('sync'),{pos:{x:me.x,y:me.y,z:me.z,yaw:me.yaw},rev:world.rev,...(avDirty?{avatar}:{})},headers());
  if(live&&client===token){avDirty=false;update(d);}
 }catch(e){if(live&&client===token&&e.status===401){message('Försöker återansluta…');restart=true;try{await enter('join',room);}catch{}finally{restart=false;}}}
 finally{syncing=false;}
}
async function grant(id,build){
 try{update(await api(path('grant'),{player:id,build},headers()));message(build?'Byggrätt beviljad.':'Byggrätt togs bort.');}catch(e){message(e.message);}
}
async function edit(which){
 if(!live||editing)return;
 if(!world.me.build){message('Be världens ägare om byggrätt.');return;}
 const q=target(),pos=which==='break'?q?.hit:q?.empty;
 if(!pos||pos[1]<1){message(which==='break'?'Marken kan inte tas bort.':'Sikta mot sidan av ett block.');return;}
 const [x,y,z]=pos;
 if(which==='place'&&x<=me.x+.22&&x+1>=me.x-.22&&z<=me.z+.22&&z+1>=me.z-.22&&y<=me.y+1.65&&y+1>=me.y){message('Flytta dig från rutan först.');return;}
 editing=true;
 try{await api(path('sync'),{pos:{x:me.x,y:me.y,z:me.z,yaw:me.yaw},rev:world.rev},headers());update(await api(path('edit'),{x,y,z,kind:which==='break'?0:selected},headers()));}
 catch(e){message(e.message);}
 finally{editing=false;}
}
let prev=0;
function frame(t){
 if(!live)return;
 const dt=prev?Math.min(.035,(t-prev)/1000):.016;prev=t;
 physic(dt);
 scene.render(dt,target()?.hit);
 raf=requestAnimationFrame(frame);
}
function startScene(d){
 if(!scene)scene=renderEngine($('canvas'));
 room=d.code;client=d.player;owner=d.owner||saved('owner:'+room);
 if(d.owner){keep('owner:'+room,d.owner);keep('myworld',room);}
 session('player:'+room,client);keep('recent',room);
 if(!live){const start=d.players.find(p=>p.id===d.me.id)?.pos||{x:.5,y:1,z:5.5,yaw:0};me={...start,yaw:start.yaw+.08,pitch:-.025,vy:0,grounded:true};prev=0;lastDraw='';people.clear();}
 live=true;$('menu').hidden=true;$('game').hidden=false;$('room-code').textContent=room;
 world={blocks:new Map(),rev:-1,me:d.me,players:[]};update(d);
 try{history.replaceState(null,'','/?kod='+room);}catch{}
 clearInterval(netTimer);netTimer=setInterval(ping,1100);cancelAnimationFrame(raf);raf=requestAnimationFrame(frame);
 if(touchMode)$('hint').textContent='Styrspak: gå · Dra på bilden: titta';
}
async function enter(action,code='',k=''){
 if(joining)return;
 joining=true;
 try{
  if(action==='join'&&code.length!==6)throw Error('Skriv en världskod på sex tecken.');
  if(!scene)scene=renderEngine($('canvas'));
  const r=await api('/api/'+action+(action==='join'?'?code='+code:''),{avatar,...(action==='create'?{key:k}:{})},
   action==='join'?{'x-vb-owner':saved('owner:'+code),'x-vb-player':session('player:'+code)}:{});
  startScene(r);
 }catch(e){message(e.message||'Kunde inte ansluta.');}
 finally{joining=false;}
}
$('create').addEventListener('submit',async e=>{e.preventDefault();await enter('create','',$('create-key').value);$('create-key').value='';});
$('join').addEventListener('submit',e=>{e.preventDefault();enter('join',cleanCode($('code').value));});
$('code').addEventListener('input',e=>{e.target.value=cleanCode(e.target.value);});
function showRecent(){const r=saved('myworld');$('resume').hidden=!r;if(r)$('resume').textContent='Fortsätt min värld · '+r;}
showRecent();
$('resume').addEventListener('click',()=>enter('join',saved('myworld')));
$('code').value=cleanCode(new URLSearchParams(location.search).get('kod'));
api('/api/config',null).then(d=>{$('create-key-label').hidden=!d.needsKey;$('create-key').required=d.needsKey;}).catch(e=>message(e.message));
$('share').addEventListener('click',async ()=>{
 const link=location.origin+'/?kod='+room;
 try{await navigator.clipboard.writeText(link);message('Inbjudningslänken är kopierad.');}catch{message('Dela världskoden '+room+'.');}
});
function panel(open){
 $('panel').hidden=!open;$('panel-toggle').setAttribute('aria-expanded',String(open));if(open&&document.pointerLockElement)document.exitPointerLock();
}
$('panel-toggle').addEventListener('click',()=>panel($('panel').hidden));
$('panel-close').addEventListener('click',()=>panel(false));
$('leave').addEventListener('click',()=>{
 live=false;clearInterval(netTimer);cancelAnimationFrame(raf);keys.clear();panel(false);if(document.pointerLockElement)document.exitPointerLock();
 $('game').hidden=true;$('menu').hidden=false;showRecent();message('');
});
for(const k of ['color','hat'])$('avatar-'+k).addEventListener('change',e=>{avatar[k]=e.target.value;avDirty=true;keep('avatar',JSON.stringify(avatar));ping();});
for(const x of ['break','place'])$(x).addEventListener('click',()=>edit(x));
$('jump').addEventListener('pointerdown',e=>{e.preventDefault();jump();});
$('jump').addEventListener('click',e=>{if(e.detail===0)jump();});
const visiblePalette=[1,2,3,4,5,6,7,8,9,10];
function palette(){
 $('palette').replaceChildren(...visiblePalette.map(k=>{const b=document.createElement('button');b.type='button';b.title=BLOCKS[k][0];b.setAttribute('aria-label',BLOCKS[k][0]);b.setAttribute('aria-pressed',String(k===selected));b.style.background=BLOCKS[k][1];b.onclick=()=>{selected=k;palette();};return b;}));
}
palette();
addEventListener('keydown',e=>{
 if(!live||/INPUT|SELECT|BUTTON/.test(document.activeElement?.tagName||''))return;
 if(['Space','ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.code))e.preventDefault();
 keys.add(e.code);if(e.repeat)return;
 if(e.code==='Space')jump();
 if(e.code==='KeyE')edit('place');
 if(e.code==='KeyQ')edit('break');
 if(/^Digit[0-9]$/.test(e.code)){selected=Number(e.code[5])||10;palette();}
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',()=>{keys.clear();stick.x=stick.z=0;});
function turn(dx,dy,scale){me.yaw-=dx*scale;me.pitch=clamps(me.pitch-dy*scale,-1.43,1.43);}
$('canvas').addEventListener('pointerdown',e=>{
 if(!live||look.id!==null)return;
 look={id:e.pointerId,x:e.clientX,y:e.clientY};$('canvas').setPointerCapture(e.pointerId);
 if(e.pointerType==='mouse'&&e.button===0&&!document.pointerLockElement){try{$('canvas').requestPointerLock?.()?.catch?.(()=>{});}catch{}}
});
$('canvas').addEventListener('pointermove',e=>{
 if(document.pointerLockElement||look.id!==e.pointerId)return;
 turn(e.clientX-look.x,e.clientY-look.y,e.pointerType==='touch'?.006:.003);look.x=e.clientX;look.y=e.clientY;
});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])$('canvas').addEventListener(ev,e=>{if(look.id===e.pointerId)look.id=null;});
document.addEventListener('mousemove',e=>{if(live&&document.pointerLockElement===$('canvas'))turn(e.movementX,e.movementY,.0025);});
$('canvas').addEventListener('contextmenu',e=>e.preventDefault());
const stickEl=$('stick'),thumb=stickEl.querySelector('i');
function stickMove(e){
 const r=stickEl.getBoundingClientRect(),radius=r.width*.32;
 const dx=(e.clientX-r.left-r.width/2)/radius,dy=(e.clientY-r.top-r.height/2)/radius;
 const len=Math.max(1,Math.hypot(dx,dy));stick.x=dx/len;stick.z=-dy/len;
 thumb.style.transform='translate('+stick.x*radius+'px,'+-stick.z*radius+'px)';
}
stickEl.addEventListener('pointerdown',e=>{if(stick.id!==null)return;stick.id=e.pointerId;stickEl.setPointerCapture(e.pointerId);stickMove(e);e.preventDefault();});
stickEl.addEventListener('pointermove',e=>{if(stick.id===e.pointerId)stickMove(e);});
for(const ev of ['pointerup','pointercancel','lostpointercapture'])stickEl.addEventListener(ev,e=>{if(e.pointerId===stick.id){stick.id=null;stick.x=stick.z=0;thumb.style.transform='none';}});
