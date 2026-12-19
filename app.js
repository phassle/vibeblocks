'use strict';
const $=id=>document.getElementById(id);
const COLORS={mint:'#80eaba',lilac:'#bca5ff',coral:'#ff9c88',sky:'#85ddff',gold:'#ffd36d',berry:'#e993c9'};
const RIDES={sun:{name:'Sun Kart',label:'Small and nimble',color:'#f9b252',roof:'#fbe8a6', speed:8.6},sea:{name:'Pink Coupe',label:'Low and fast',color:'#ed8eab',roof:'#ffe2ed',speed:10.1},pine:{name:'Forest Van',label:'Tall and steady',color:'#65aa82',roof:'#d4eed9',speed:7.8}};
const worldMin=-32,worldMax=31,footLimit=31.65,carLimit=31.35;
const lanes=[-23,0,23];
const laneOf=v=>lanes.reduce((best,lane)=>Math.abs(lane-v)<Math.abs(best-v)?lane:best,0);
const onRoad=(x,z)=>Math.abs(x-laneOf(x))<=2||Math.abs(z-laneOf(z))<=2;
const HOUSES=[[-12,-11,'houseWarm',1],[7,-11,'houseLilac',1],[-12,7,'houseLilac',-1],[7,7,'houseWarm',-1],
 [-19,11,'houseWarm',1],[-13,14,'houseWarm',1],[12,12,'houseLilac',1],[14,-19,'houseWarm',1],[7,-19,'houseLilac',1],[-19,-18,'houseLilac',1]];
const TREES=[[-13,-4],[-6,-7],[6,-7],[13,-4],[-14,5],[-7,13],[13,13],[5,11],[-3,-14],[4,-14],
 [-19,-10],[-15,-13],[-12,-16],[-16,-19],[-7,-18],[-18,-6],[-10,-18],[-17,19],[-18,9],[-7,19],[16,18],[19,12],[19,-13],[-28,-11],[-28,8],[6,28],[-9,28]];
const LAMPS=[[-4,-3],[4,3],[-4,3],[4,-3],[-4,-11],[4,11],[-19,-19],[-27,5],[-19,5],[-19,19],[-8,19],[4,19],[16,19],[19,19],[19,5],[19,-19],[27,5],[-5,-19],[5,-27],[19,-27],[27,17]];
let MODELS={};
const BLOCKS=[null,['Grass','#72ad5f'],['Oak','#ae7b51'],['Brick','#c97561'],['Emerald','#65b69b'],['Sunshine','#eac779'],['Lavender','#ad99d8'],['Sky','#85cedd'],['Stone','#bcc1ac'],['Leaf','#43866b'],['Limestone','#e9dfbc']];
const key=(x,y,z)=>x+','+y+','+z;
const rgb=c=>[parseInt(c.slice(1,3),16)/255,parseInt(c.slice(3,5),16)/255,parseInt(c.slice(5,7),16)/255];
const clamps=(x,a,b)=>Math.max(a,Math.min(b,x));
const saved=(k)=>{try{return localStorage.getItem('vb:'+k)||'';}catch{return '';}};
const keep=(k,v)=>{try{if(v)localStorage.setItem('vb:'+k,v);else localStorage.removeItem('vb:'+k);}catch{}};
const session=(k,v)=>{try{if(v!==undefined){if(v)sessionStorage.setItem('vb:'+k,v);else sessionStorage.removeItem('vb:'+k);}return sessionStorage.getItem('vb:'+k)||'';}catch{return '';}};
const cleanCode=s=>String(s||'').toUpperCase().replace(/[\s-]/g,'');
const validCode=s=>/^[2-9A-HJ-NP-Z]{6}$/.test(s);
const AVATAR_COLORS=Object.keys(COLORS),HATS=['cap','crown','leaf','none'];
let custom;try{custom=JSON.parse(saved('avatar'));}catch{}
const avatar={color:AVATAR_COLORS.includes(custom?.color)?custom.color:'mint',hat:HATS.includes(custom?.hat)?custom.hat:'none'};
$('avatar-color').value=avatar.color;$('avatar-hat').value=avatar.hat;
let room='',owner='',client='',world=null,live=false,busy=false,editing=false,joining=false;
let parked=null;
const enterDistance=1.85;
let syncing=false,restart=false,scene=null,noticeTimer=null,raf=0,netTimer=null,selected=3;
let me={x:.5,y:1,z:5.5,yaw:0,heading:0,pitch:0,vy:0,grounded:true,vehicle:'',driveSpeed:0},stick={x:0,z:0,id:null},look={id:null,x:0,y:0,scale:.003};
let firstPerson=false,sprinting=false,cameraLooked=0,camBlend=0;
const newGait=()=>({phase:0,strength:0,air:0,bob:0,run:0});
const localGait=newGait();
function animateGait(g,dx,dz,dt,air,vehicle){
 if(vehicle){if(g.strength||g.air||g.bob)Object.assign(g,newGait());return;}
 const distance=Math.hypot(dx,dz),speed=dt>0?distance/dt:0;
 if(!air&&speed>.12)g.phase=(g.phase+distance*3.85)%(2*Math.PI);
 const active=air?0:clamps((speed-.12)/1.45,0,1),spring=1-Math.exp(-22*dt);
 g.strength+=(active-g.strength)*spring;
 g.air+=(Number(air)-g.air)*(1-Math.exp(-18*dt));
 g.run+=(clamps((speed-4.3)/2.3,0,1)-g.run)*(1-Math.exp(-12*dt));
 if(g.strength<.004&&!active){g.strength=0;if(!air)g.phase=0;}
 if(g.air<.004&&!air)g.air=0;
 g.bob=(.011+.014*g.run)*Math.abs(Math.sin(g.phase))*g.strength;
}
function swingFor(j,g){
 if(!g||!j)return 0;
 const stride=Math.sin(g.phase)*g.strength;
 // Left leg and right arm advance together. In the air, blend to a fixed tuck.
 switch(j){
 case 'leftLeg':return stride*(.54+.20*g.run)+g.air*.23;
 case 'rightLeg':return -stride*(.54+.20*g.run)-g.air*.18;
 case 'leftArm':return -stride*(.40+.16*g.run)+g.air*.28;
 case 'rightArm':return stride*(.40+.16*g.run)+g.air*.25;
 default:return 0;
 }
}
function avatarBatches(mesh){
 const accents=mesh.accentVertexRanges||[],limbs=Object.entries(mesh.limbRanges||{});
 const len=mesh.vertices.length/6,bounds=new Set([0,len]);
 for(const [start,count] of accents){bounds.add(start);bounds.add(start+count);}
 for(const [,r] of limbs){bounds.add(r.start);bounds.add(r.start+r.count);}
 const sorted=[...bounds].sort((a,b)=>a-b);
 return sorted.slice(0,-1).map((start,i)=>{
  const limb=limbs.find(([,r])=>start>=r.start&&start<r.start+r.count);
  return {start,count:sorted[i+1]-start,accent:accents.some(([a,n])=>start>=a&&start<a+n),joint:limb?.[0],pivot:limb?.[1].pivot};
 });
}
const heldTurns=new Map(),pedals=new Map();
const keys=new Set(),people=new Map(),initial=baseTown();
let touchMode=matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0;
const useTouch=()=>{touchMode=true;document.body.classList.add('touch');};
if(touchMode)useTouch();
function message(text){
 const e=live?$('toast'):$('menu-status');e.textContent=text;
 if(live){clearTimeout(noticeTimer);e.hidden=!text;if(text)noticeTimer=setTimeout(()=>{e.hidden=true;},2750);}
}
function baseTown(){
 const m=new Map(),put=(x,y,z,k)=>m.set(key(x,y,z),k);
 for(let x=worldMin;x<=worldMax;x++)for(let z=worldMin;z<=worldMax;z++){
  const road=onRoad(x,z);
  const sidewalk=Math.abs(x-laneOf(x))<=4||Math.abs(z-laneOf(z))<=4;
  const plaza=x>=-19&&x<=-6&&z>=8&&z<=19,shore=x>=28;
  put(x,0,z,x>=30?7:shore||plaza&&!road?10:road?8:sidewalk?10:1);
 }
 // Bench, flower beds and low seafront rail; the old central town stays at its original coordinates.
 for(let dx=0;dx<4;dx++){
  put(-17+dx,1,-11,2);put(-8+dx,1,-15,4);
  put(-17+dx,1,-7,4);put(-17+dx,1,-8,dx%2?6:5);
 }
 for(let z=worldMin;z<=worldMax;z++)put(29,1,z,z%4===0?2:10);

 const house=(x,z,wall,roof,front)=>{
  const door=front===1?4:0;
  for(let dx=0;dx<6;dx++)for(let dz=0;dz<5;dz++)put(x+dx,0,z+dz,2);
  for(let dx=0;dx<6;dx++)for(let dz=0;dz<5;dz++)if(!dx||dx===5||!dz||dz===4)for(let y=1;y<=3;y++){
    if(dz===door&&dx===3&&y<3)continue;
    put(x+dx,y,z+dz,(y===2&&((!dz&&(dx===1||dx===4))||(dz===4&&(dx===1||dx===4))||((!dx||dx===5)&&dz===2)))?7:wall);
  }
  for(let dx=-1;dx<=6;dx++)for(let dz=-1;dz<=5;dz++){
   put(x+dx,4,z+dz,roof);
   if(dx>=1&&dx<=4)put(x+dx,5,z+dz,roof);
   if(dx===2||dx===3)put(x+dx,6,z+dz,roof);
  }
  put(x+3,0,z+door+front,10);
 };
 for(const [x,z,id,front] of HOUSES)house(x,z,id==='houseWarm'?10:6,id==='houseWarm'?3:2,front);
 for(const [x,z] of TREES){
   for(let y=1;y<=3;y++)put(x,y,z,2);
   for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++){put(x+a,3,z+b,9);if(!a||!b)put(x+a,4,z+b,9);}
   put(x,5,z,4);
 }
 for(let x=10;x<=12;x++)for(let z=-5;z<=-3;z++)put(x,1,z,7);
 put(11,2,-4,10);put(11,3,-4,7);
 for(const [x,z] of LAMPS){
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
function townMesh(blocks,edits={}){
 const v=[],facades=[];
 for(const [x,z,id,front] of HOUSES){
  const hasModel=meshData(id)?.length;
  if(!hasModel)continue;
  const changed=Object.keys(edits).some(k=>{const [a,b,c]=k.split(',').map(Number);return a>=x-1&&a<=x+6&&b>=1&&b<=7&&c>=z-1&&c<=z+5;});
  if(!changed)facades.push({id,x,z,front});
 }
 const extra=[];
 for(const [id,sites,width,height] of [['tree',TREES,1,5],['streetlamp',LAMPS,0,3]]){
  if(!meshData(id)?.length)continue;
  for(const [x,z] of sites){
   const changed=Object.keys(edits).some(k=>{const [a,b,c]=k.split(',').map(Number);return Math.abs(a-x)<=width&&b>=1&&b<=height&&Math.abs(c-z)<=width;});
   if(!changed)extra.push({id,x,z,width,height});
  }
 }
 for(const [k,kind] of blocks){
  const [x,y,z]=k.split(',').map(Number);
  if(y>0&&y<7&&facades.some(h=>x>=h.x-1&&x<=h.x+6&&z>=h.z-1&&z<=h.z+5))continue;
  if(y>0&&extra.some(h=>y<=h.height&&Math.abs(x-h.x)<=h.width&&Math.abs(z-h.z)<=h.width))continue;
  let c=rgb(BLOCKS[kind][1]);
  if(y===0&&(kind===8||kind===10)){
    const road=kind===8;c=rgb(road?'#626c71':'#ded4ba');
    const line=(x1,z1,x2,z2,y1,col)=>face(v,[[x1,y1,z1],[x1,y1,z2],[x2,y1,z2],[x2,y1,z1]],rgb(col));
    const laneX=x-laneOf(x),laneZ=z-laneOf(z);
    if(road&&Math.abs(laneZ)>3&&laneX===0&&z%3===0)line(x+.42,z+.07,x+.57,z+.91,1.008,'#fff0ae');
    if(road&&Math.abs(laneX)>3&&laneZ===0&&x%3===0)line(x+.07,z+.42,x+.91,z+.57,1.008,'#fff0ae');
    if(road&&Math.abs(laneZ)>2&&Math.abs(laneX)===2){
      const edge=laneX===-2?.031:.969;line(x+edge-.014,z,x+edge+.014,z+1,1.008,'#e6e9e1');
    }
    if(road&&Math.abs(laneX)>2&&Math.abs(laneZ)===2){
      const edge=laneZ===-2?.031:.969;line(x,z+edge-.014,x+1,z+edge+.014,1.008,'#e6e9e1');
    }
  }
  const variation=.95+(((x*199+z*227+y*17)%19+19)%19)/170;
  for(let i=0;i<6;i++){
   const [dx,dy,dz]=ADJ[i];
   if(blocks.has(key(x+dx,y+dy,z+dz))||(y===0&&i===2))continue;
   face(v,UNIT[i].map(([a,b,c])=>[x+a,y+b,z+c]),c,SHADE[i]*variation);
  }
 }
 return {data:new Float32Array(v),facades,extra};
}
const meshData=id=>MODELS[id]?.vertices||MODELS[id];
function direction(yaw,pitch){const c=Math.cos(pitch);return [-Math.sin(yaw)*c,Math.sin(pitch),-Math.cos(yaw)*c];}
function camera(){
 if(firstPerson){return {origin:[me.x,me.y+(me.vehicle ? .85 : 1.55),me.z],forward:direction(me.yaw,me.pitch),distance:0};}
 const pitch=clamps(me.pitch-.28-.11*camBlend,-1.08,.72),forward=direction(me.yaw,pitch);
 const shift=.47-.32*camBlend,px=me.x+Math.cos(me.yaw)*shift,pz=me.z-Math.sin(me.yaw)*shift,py=me.y+1.63-.48*camBlend;
 const wanted=4.15+1.1*camBlend;
 let d=wanted;
 for(let t=.28;t<=wanted;t+=.15){
   const x=px-forward[0]*t,y=py-forward[1]*t,z=pz-forward[2]*t;
   if(y<1.17||solid(world.blocks,Math.floor(x),Math.floor(y),Math.floor(z))){d=Math.max(.24,t-.19);break;}
 }
 return {origin:[px-forward[0]*d,py-forward[1]*d,pz-forward[2]*d],forward,distance:d};
}
function viewProjection(aspect,cam){
 const f=1/Math.tan(Math.PI*66/360),n=.045,far=64;
 const p=[f/aspect,0,0,0,0,f,0,0,0,0,(far+n)/(n-far),-1,0,0,2*far*n/(n-far),0];
 const [a,b,c]=cam.forward,[ex,ey,ez]=cam.origin,l=Math.hypot(a,c),x=-c/l,z=a/l;
 const ux=-z*b,uy=z*a-x*c,uz=x*b;
 const v=[x,ux,-a,0,0,uy,-b,0,z,uz,-c,0,-(x*ex+z*ez),-(ux*ex+uy*ey+uz*ez),a*ex+b*ey+c*ez,1];
 const out=new Float32Array(16);
 for(let col=0;col<4;col++)for(let row=0;row<4;row++)for(let j=0;j<4;j++)out[col*4+row]+=p[j*4+row]*v[col*4+j];
 return out;
}
function renderEngine(canvas){
 const gl=canvas.getContext('webgl',{antialias:true,alpha:false});
 if(!gl)throw Error('WebGL is unavailable. Try opening the link in Safari or Chrome.');
 const sh=(t,s)=>{const q=gl.createShader(t);gl.shaderSource(q,s);gl.compileShader(q);if(!gl.getShaderParameter(q,gl.COMPILE_STATUS))throw Error('This device could not render the world.');return q;};
 const program=gl.createProgram();
 gl.attachShader(program,sh(gl.VERTEX_SHADER,'attribute vec3 p;attribute vec3 c;uniform mat4 m;uniform vec3 offset;uniform vec2 rotation;uniform vec3 tint;uniform float recolor;uniform vec4 bend;varying vec3 color;varying float distance;void main(){vec2 q=p.yz-bend.zw;vec2 limb=bend.zw+vec2(q.x*bend.x-q.y*bend.y,q.x*bend.y+q.y*bend.x);vec3 v=vec3(p.x*rotation.x+limb.y*rotation.y,limb.x,-p.x*rotation.y+limb.y*rotation.x)+offset;gl_Position=m*vec4(v,1.);color=mix(c,tint*(.61+.39*clamp(max(max(c.r,c.g),c.b)/.80,0.,1.)),recolor);distance=gl_Position.w;}'));
 gl.attachShader(program,sh(gl.FRAGMENT_SHADER,'precision mediump float;varying vec3 color;varying float distance;void main(){float fog=smoothstep(18.,52.,distance);gl_FragColor=vec4(mix(color,vec3(.71,.875,.965),fog),1.);}'));
 gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error('Could not start graphics.');
 const pa=gl.getAttribLocation(program,'p'),ca=gl.getAttribLocation(program,'c'),mat=gl.getUniformLocation(program,'m');
 const offset=gl.getUniformLocation(program,'offset'),rotation=gl.getUniformLocation(program,'rotation'),tintU=gl.getUniformLocation(program,'tint'),recolor=gl.getUniformLocation(program,'recolor');
 const bend=gl.getUniformLocation(program,'bend');
 const ground=gl.createBuffer(),dynamic=gl.createBuffer(),wire=gl.createBuffer(),modelBuffers={};
 let size=0,facades=[],extra=[],avatarParts=null;
 gl.useProgram(program);gl.enableVertexAttribArray(pa);gl.enableVertexAttribArray(ca);
 gl.enable(gl.DEPTH_TEST);gl.clearColor(.71,.875,.965,1);
 function draw(buf,n,mode){
  gl.bindBuffer(gl.ARRAY_BUFFER,buf);
  gl.vertexAttribPointer(pa,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(ca,3,gl.FLOAT,false,24,12);
  gl.drawArrays(mode||gl.TRIANGLES,0,n);
 }
 function push(data,buf,usage){gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,data,usage);}
 function transform(x=0,y=0,z=0,a=0,t,joint=0,pivot){
  gl.uniform3f(offset,x,y,z);gl.uniform2f(rotation,Math.cos(a),Math.sin(a));gl.uniform3f(tintU,...(t||[1,1,1]));gl.uniform1f(recolor,t?1:0);
  gl.uniform4f(bend,Math.cos(joint),Math.sin(joint),joint?pivot[1]:0,joint?pivot[2]:0);
 }
 function model(id,x,y,z,yaw,tint,gait){
  const v=meshData(id);if(!v?.length)return false;
  if(!modelBuffers[id]){
   const b=gl.createBuffer();push(new Float32Array(v),b,gl.STATIC_DRAW);modelBuffers[id]=b;
  }
  if(id==='avatar'&&MODELS[id]?.vertices){
   avatarParts??=avatarBatches(MODELS[id]);
   gl.bindBuffer(gl.ARRAY_BUFFER,modelBuffers[id]);
   gl.vertexAttribPointer(pa,3,gl.FLOAT,false,24,0);gl.vertexAttribPointer(ca,3,gl.FLOAT,false,24,12);
   for(const p of avatarParts){
    transform(x,y,z,yaw,p.accent?tint:undefined,swingFor(p.joint,gait),p.pivot);
    gl.drawArrays(gl.TRIANGLES,p.start,p.count);
   }
  }else{transform(x,y,z,yaw,tint);draw(modelBuffers[id],v.length/6);}
  return true;
 }
 function car(v,p,x,y,z,yaw){
  const ride=RIDES[p.vehicle];if(model('car'+p.vehicle,x,y,z,yaw))return;
  const c=rgb(ride.color),roof=rgb(ride.roof),dark=[.13,.16,.18],glass=[.32,.56,.63];
  const b=(dx,dy,dz,w,h,d,col)=>box(v,x+dx,y+dy,z+dz,w,h,d,col,yaw,x,z);
  b(-.53,.22,-.92,1.06,.27,1.84,c);b(-.46,.44,-.86,.92,.16,1.72,c);b(-.38,.60,-.33,.76,.26,.72,glass);
  b(-.42,.84,-.35,.84,.075,.76,roof);
  for(const dx of [-.57,.32])for(const dz of [-.68,.37])b(dx,.03,dz,.25,.36,.33,dark);
  b(-.39,.42,-.95,.22,.11,.08,[.99,.92,.57]);b(.16,.42,-.95,.22,.11,.08,[.99,.92,.57]);
  b(-.43,.41,.88,.17,.10,.08,[1,.27,.25]);b(.26,.41,.88,.17,.10,.08,[1,.27,.25]);
 }
 function person(v,p,x,y,z,yaw){
  if(p.vehicle&&RIDES[p.vehicle]){car(v,p,x,y,z,yaw);return;}
  const c=rgb(COLORS[p.avatar.color]||COLORS.mint),light=[.92,.79,.64],dark=[.14,.20,.24];
  const b=(dx,dy,dz,w,h,d,col)=>box(v,x+dx,y+dy,z+dz,w,h,d,col,yaw,x,z);
  if(!model('avatar',x,y,z,yaw,c,p.gait)){
   b(-.25,.42,-.19,.5,.5,.38,c);b(-.215,.94,-.21,.43,.42,.42,light);
   b(-.41,.4,-.14,.14,.46,.28,c);b(.27,.4,-.14,.14,.46,.28,c);
   b(-.23,.04,-.16,.19,.38,.32,dark);b(.04,.04,-.16,.19,.38,.32,dark);
   b(-.122,1.16,-.223,.048,.045,.02,dark);b(.076,1.16,-.223,.048,.045,.02,dark);
  }
  const h=meshData('avatar')?.length?1.63:1.34;
  if(p.avatar.hat==='cap'){b(-.24,h,-.24,.48,.12,.48,c);b(-.23,h-.01,-.38,.46,.05,.22,c);}
  if(p.avatar.hat==='crown'){b(-.23,h,-.22,.46,.08,.44,[.98,.73,.22]);for(const dx of [-.21,-.055,.10])b(dx,h+.08,-.21,.105,.13,.42,[1,.83,.31]);}
  if(p.avatar.hat==='leaf')b(-.045,h-.01,-.09,.12,.26,.18,[.31,.72,.32]);
 }
 return {
  set(map,edits){const t=townMesh(map,edits);size=t.data.length/6;facades=t.facades;extra=t.extra;push(t.data,ground,gl.STATIC_DRAW);},
  render(dt,target,cam){
   const ratio=Math.min(1.7,devicePixelRatio||1),w=Math.max(1,Math.floor(canvas.clientWidth*ratio)),h=Math.max(1,Math.floor(canvas.clientHeight*ratio));
   if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
   gl.viewport(0,0,w,h);gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);gl.uniformMatrix4fv(mat,false,viewProjection(w/h,cam));
   transform();draw(ground,size);
   for(const house of facades)model(house.id,house.x+3,1,house.z+2.5,house.front===1?Math.PI:0);
   for(const prop of extra)model(prop.id,prop.x+.5,1,prop.z+.5,Math.abs(prop.x+prop.z)%5*.33);
   const v=[];
   const parkedCar=p=>{if(p)car(v,{vehicle:p.id},p.x,p.y,p.z,p.heading);};
   parkedCar(parked);
   if(!firstPerson&&cam.distance>.65)person(v,{avatar,vehicle:me.vehicle,gait:localGait},me.x,me.y+localGait.bob,me.z,me.heading);
   for(const p of people.values()){
    const s=p.draw,t=p.pos,j=Math.min(1,dt*7),dx=(t.x-s.x)*j,dz=(t.z-s.z)*j;
    if(!t.vehicle)parkedCar(t.parked);
    s.x+=dx;s.y+=(t.y-s.y)*j;s.z+=dz;
    let a=(t.heading??t.yaw)-s.yaw;while(a>Math.PI)a-=2*Math.PI;while(a< -Math.PI)a+=2*Math.PI;s.yaw+=a*j;
    const airborne=t.y>1.05&&t.y%1>.065;
    animateGait(p.gait,dx,dz,dt,airborne,t.vehicle);
    person(v,{...p,vehicle:t.vehicle},s.x,s.y+p.gait.bob,s.z,s.yaw);
   }
   transform();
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
function space(x,y,z,car=false){
 const r=car ? .51 : .23;
 for(const dx of [-r,r])for(const dz of [-r,r])for(const dy of car?[.005,.9]:[.005,.8,1.65]){
   if(solid(world.blocks,Math.floor(x+dx),Math.floor(y+dy),Math.floor(z+dz)))return false;
 }
 return true;
}
function outsideParked(x,z){
 if(!parked||Math.abs(me.y-parked.y)>1.1)return true;
 const dx=x-parked.x,dz=z-parked.z,c=Math.cos(parked.heading),s=Math.sin(parked.heading);
 return Math.abs(dx*c-dz*s)>.73||Math.abs(dx*s+dz*c)>1.24;
}
function physic(dt){
 for(const h of heldTurns.values())if(performance.now()-h.started>220){h.used=true;cameraLooked=performance.now();me.yaw-=h.dir*1.72*dt;}

 let x=(keys.has('KeyD')||keys.has('ArrowRight')?1:0)-(keys.has('KeyA')||keys.has('ArrowLeft')?1:0)+stick.x;
 let z=(keys.has('KeyW')||keys.has('ArrowUp')?1:0)-(keys.has('KeyS')||keys.has('ArrowDown')?1:0)+stick.z;
 const m=Math.max(1,Math.hypot(x,z));x/=m;z/=m;
 if(me.vehicle){
   const pressed=[...pedals.values()],braking=pressed.includes('brake');
   const throttle=pressed.includes('gas')?Math.max(.7,z):z;
   const max=RIDES[me.vehicle].speed,wanted=braking?0:throttle>=0?max*throttle:3.5*throttle;
   const mix=Math.min(1,dt*(braking?10:throttle===0?2.45:3.4));me.driveSpeed+=(wanted-me.driveSpeed)*mix;
   const reverse=me.driveSpeed< -.18?-1:1;
   me.heading-=x*dt*reverse*(Math.abs(me.driveSpeed)>.2?1.65:1.04);
   const nx=clamps(me.x-Math.sin(me.heading)*me.driveSpeed*dt,-carLimit,carLimit);
   const nz=clamps(me.z-Math.cos(me.heading)*me.driveSpeed*dt,-carLimit,carLimit);
   if(space(nx,me.y,nz,true)){me.x=nx;me.z=nz;}
   else if(space(nx,me.y,me.z,true)){me.x=nx;me.driveSpeed*=.8;}
   else if(space(me.x,me.y,nz,true)){me.z=nz;me.driveSpeed*=.8;}
   else me.driveSpeed*=.52;
   if(performance.now()-cameraLooked>900){
     const d=Math.atan2(Math.sin(me.heading-me.yaw),Math.cos(me.heading-me.yaw));me.yaw+=d*Math.min(1,dt*4.5);
   }
 }else{
   const s=Math.sin(me.yaw),c=Math.cos(me.yaw),speed=(sprinting||keys.has('ShiftLeft')||keys.has('ShiftRight')?6.6:4.3)*dt;
   const dx=(x*c-z*s)*speed,dz=(-x*s-z*c)*speed;
   const nx=clamps(me.x+dx,-footLimit,footLimit),nz=clamps(me.z+dz,-footLimit,footLimit);
   if(space(nx,me.y,me.z)&&outsideParked(nx,me.z))me.x=nx;
   if(space(me.x,me.y,nz)&&outsideParked(me.x,nz))me.z=nz;
   if(Math.hypot(dx,dz)>.002)me.heading=Math.atan2(-dx,-dz);
 }

 me.vy-=13*dt;
 const y=me.y+me.vy*dt;
 if(y<1){me.y=1;me.vy=0;me.grounded=true;}
 else if(space(me.x,y,me.z,!!me.vehicle)){me.y=y;me.grounded=false;}
 else {if(me.vy<0){const edge=Math.floor(y+.005)+1;if(space(me.x,edge,me.z,!!me.vehicle))me.y=edge;me.grounded=true;}me.vy=0;}
}
function target(cam=camera()){
 if(me.vehicle)return null;
 let last=null;
 const [a,b,c]=cam.forward,[x,y,z]=cam.origin;
 for(let t=.10;t<=cam.distance+6.6;t+=.055){
  const q=[Math.floor(x+a*t),Math.floor(y+b*t),Math.floor(z+c*t)];
  if(last&&q[0]===last[0]&&q[1]===last[1]&&q[2]===last[2])continue;
  if(solid(world.blocks,...q)){return Math.hypot(q[0]+.5-me.x,q[1]-me.y,q[2]+.5-me.z)<=6.4?{hit:q,empty:last}:null;}
  last=q;
 }
 return null;
}
function jump(){if(live&&me.grounded&&!me.vehicle){me.vy=5.7;me.grounded=false;}}

async function api(path,body,headers={}){
 const h=body===null?{...headers}:{...headers,'Content-Type':'application/json'};
 const r=await fetch(path,{method:body===null?'GET':'POST',headers:h,...(body===null?{}:{body:JSON.stringify(body)})});
 const d=await r.json();if(!r.ok)throw Object.assign(Error(d.error||'Something went wrong.'),{status:r.status});return d;
}
function path(action){return '/api/'+action+'?code='+room;}
function headers(){return {'x-vb-player':client};}
let lastDraw='',avDirty=false;
function nameFor(id){const names=['Echo','Nova','Pearl','Spark','Seed','Cloud','Flash','Moss','Wave','Pinecone','Leaf','Sun','Comet','Twig','Mist','Moon'];return names[parseInt(id.slice(0,2),16)%names.length]+' '+id.slice(-2).toUpperCase();}
function updateFriends(){
 $('count').textContent=String(world.players.length);
 const sig=JSON.stringify(world.players.map(p=>[p.id,p.owner,p.build,p.avatar.color,p.pos.vehicle]))+world.me.build+me.vehicle;
 if(sig===lastDraw)return;
 lastDraw=sig;
 $('build-status').textContent=world.me.owner?'Owner · can build':world.me.build?'Builder · can build':'Visitor · explore';
 $('break').disabled=$('place').disabled=!world.me.build||!!me.vehicle;
 const ul=$('friends');ul.replaceChildren();
 for(const p of world.players){
  const li=document.createElement('li'),group=document.createElement('span'),chip=document.createElement('i');
  group.className='who';chip.className='chip';chip.style.background=COLORS[p.avatar.color]||COLORS.mint;group.append(chip,document.createTextNode(p.id===world.me.id?'You'+(p.owner?' · owner':''):nameFor(p.id)+(p.owner?' · owner':p.build?' · builder':'')+(p.pos.vehicle?' · driving':'')));
  li.append(group);
  if(world.me.owner&&!p.owner){
   const b=document.createElement('button');b.textContent=p.build?'Revoke build access':'Grant build access';b.addEventListener('click',()=>grant(p.id,!p.build));li.append(b);
  }
  ul.append(li);
 }
}
function update(s){
 if(!world)return;
 if(s.rev<world.rev)return;
 if(s.edits){world.edits=s.edits;world.blocks=currentMap(s.edits);if(scene)scene.set(world.blocks,s.edits);}
 world.me=s.me;world.rev=s.rev;world.players=s.players;
 const seen=new Set();
 for(const p of s.players){if(p.id===s.me.id)continue;seen.add(p.id);const old=people.get(p.id),jump=Math.hypot((old?.draw.x??0)-p.pos.x,(old?.draw.z??0)-p.pos.z)>8;people.set(p.id,{pos:p.pos,avatar:p.avatar,draw:!old||jump?{...p.pos}:old.draw,gait:!old||jump?newGait():old.gait});}
 for(const id of people.keys())if(!seen.has(id))people.delete(id);
 updateFriends();
}
async function ping(){
 if(!live||syncing||editing||restart)return;
 syncing=true;
 const token=client;
 try{
  const d=await api(path('sync'),{pos:sendPosition(),rev:world.rev,...(avDirty?{avatar}:{})},headers());
  if(live&&client===token){avDirty=false;update(d);}
 }catch(e){if(live&&client===token&&e.status===401){message('Reconnecting…');restart=true;try{await enter('join',room);}catch{}finally{restart=false;}}}
 finally{syncing=false;}
}
const sendPosition=()=>({x:me.x,y:me.y,z:me.z,yaw:me.yaw,heading:me.heading,vehicle:me.vehicle,...(parked&&!me.vehicle?{parked}:{})});
async function grant(id,build){
 try{update(await api(path('grant'),{player:id,build},headers()));message(build?'Build access granted.':'Build access revoked.');}catch(e){message(e.message);}
}
async function edit(which){
 if(!live||editing||me.vehicle)return;
 if(!world.me.build){message('Ask the world owner for build access.');return;}
 const q=target(),pos=which==='break'?q?.hit:q?.empty;
 if(!pos||pos[1]<1){message(which==='break'?'You cannot remove the ground.':'Aim at the side of a block.');return;}
 const [x,y,z]=pos;
 if(which==='place'&&x<=me.x+.22&&x+1>=me.x-.22&&z<=me.z+.22&&z+1>=me.z-.22&&y<=me.y+1.65&&y+1>=me.y){message('Move away from the block first.');return;}
 editing=true;
 try{await api(path('sync'),{pos:sendPosition(),rev:world.rev},headers());update(await api(path('edit'),{x,y,z,kind:which==='break'?0:selected},headers()));}
 catch(e){message(e.message);}
 finally{editing=false;}
}
let prev=0;
function frame(t){
 if(!live)return;
 const dt=prev?Math.min(.035,(t-prev)/1000):.016;prev=t;
 const lastX=me.x,lastZ=me.z;physic(dt);
 animateGait(localGait,me.x-lastX,me.z-lastZ,dt,!me.grounded,me.vehicle);
 camBlend+=(Number(!!me.vehicle)-camBlend)*(1-Math.exp(-7*dt));
 carPrompt();
 const cam=camera();scene.render(dt,target(cam)?.hit,cam);
 raf=requestAnimationFrame(frame);
}
function startScene(d){
 if(!scene)scene=renderEngine($('canvas'));
 room=d.code;client=d.player;owner=d.owner||saved('owner:'+room);
 if(d.owner){keep('owner:'+room,d.owner);keep('myworld',room);}
 session('player:'+room,client);keep('recent',room);
 if(!live){camBlend=0;parked=null;Object.assign(localGait,newGait());const start=d.players.find(p=>p.id===d.me.id)?.pos||{x:.5,y:1,z:5.5,yaw:0};me={...start,yaw:start.yaw+.08,heading:start.heading??start.yaw,pitch:-.025,vy:0,grounded:true,vehicle:'',driveSpeed:0};prev=0;lastDraw='';people.clear();}
 live=true;$('menu').hidden=true;$('game').hidden=false;$('room-code').textContent=room;$('room-code').setAttribute('aria-label','World code '+room.split('').join(' '));
 world={blocks:new Map(),rev:-1,me:d.me,players:[]};update(d);driveUI();
 try{history.replaceState(null,'','/?code='+room);}catch{}
 clearInterval(netTimer);netTimer=setInterval(ping,1100);cancelAnimationFrame(raf);raf=requestAnimationFrame(frame);
 if(touchMode)$('hint').textContent='Stick to move · Drag to look';
}
async function enter(action,code='',k=''){
 if(joining)return;
 joining=true;
 try{
  if(action==='join'&&!validCode(code))throw Error(code.length!==6?'Enter the six-character world code.':'Check your code. It does not contain I, O, 0 or 1.');
  if(!scene)scene=renderEngine($('canvas'));
  const r=await api('/api/'+action+(action==='join'?'?code='+code:''),{avatar,...(action==='create'?{key:k}:{})},
   action==='join'?{'x-vb-owner':saved('owner:'+code),'x-vb-player':session('player:'+code)}:{});
  startScene(r);
 }catch(e){message(e.message||'Could not connect.');}
 finally{joining=false;}
}
$('create').addEventListener('submit',async e=>{e.preventDefault();if(!$('create-key-label').hidden&&!$('create-key').value){message('Enter the start code to create a world.');$('create-key').focus();return;}await enter('create','',$('create-key').value);$('create-key').value='';});
$('join').addEventListener('submit',e=>{e.preventDefault();const code=cleanCode($('code').value);if(!validCode(code))$('code').focus();enter('join',code);});
$('code').addEventListener('input',e=>{e.target.value=e.target.value.toUpperCase().slice(0,18);message('');});
function showRecent(){const r=saved('myworld');$('resume').hidden=!r;if(r)$('resume').textContent='Continue my world · '+r;}
showRecent();
$('resume').addEventListener('click',()=>enter('join',saved('myworld')));
const linkParams=new URLSearchParams(location.search),linkedCode=cleanCode(linkParams.get('code')??linkParams.get('kod'));$('code').value=validCode(linkedCode)?linkedCode:'';
api('/models.json?v=ride4en',null).then(models=>{
 MODELS=models;if(world&&scene)scene.set(world.blocks,world.edits);
 document.body.dataset.meshes=Object.keys(models).length?'ready':'fallback';
}).catch(()=>{document.body.dataset.meshes='fallback';});
api('/api/config',null).then(d=>{$('create-key-label').hidden=!d.needsKey;$('create-key').required=d.needsKey;}).catch(e=>message(e.message));
$('share').addEventListener('click',async ()=>{
 const link=location.origin+'/?code='+room;
 if(typeof navigator.share==='function'){
   try{await navigator.share({title:'Play Vibe Blocks with me',text:'Open the link or enter world code '+room+'.',url:link});return;}
   catch(e){if(e.name==='AbortError')return;}
 }
 try{await navigator.clipboard.writeText(link);message('Link copied. Send it to your friend.');}
 catch{message('Share this world code: '+room.split('').join(' ')+'.');}
});
function panel(open){
 $('panel').hidden=!open;$('panel-toggle').setAttribute('aria-expanded',String(open));if(open&&document.pointerLockElement)document.exitPointerLock();
}
$('panel-toggle').addEventListener('click',()=>panel($('panel').hidden));
$('panel-close').addEventListener('click',()=>panel(false));
$('leave').addEventListener('click',()=>{
 live=false;clearInterval(netTimer);cancelAnimationFrame(raf);keys.clear();heldTurns.clear();pedals.clear();look.id=null;garage(false);panel(false);if(document.pointerLockElement)document.exitPointerLock();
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
 if(e.code==='KeyE'){if(canEnterCar())enterCar();else edit('place');}
 if(e.code==='KeyQ')edit('break');
 if(e.code==='KeyV')switchCamera();
 if(e.code==='KeyC')garage($('garage').hidden);
 if(e.code==='KeyF'&&me.vehicle)exitCar();
 if(/^Digit[0-9]$/.test(e.code)){selected=Number(e.code[5])||10;palette();}
});
addEventListener('keyup',e=>keys.delete(e.code));
addEventListener('blur',()=>{keys.clear();stick.x=stick.z=0;heldTurns.clear();pedals.clear();look.id=null;});
function turn(dx,dy,scale){cameraLooked=performance.now();me.yaw-=dx*scale;me.pitch=clamps(me.pitch-dy*scale,-1.43,1.43);}
function lookStart(e,surface){
 if(!live||look.id!==null)return;
 if(e.pointerType==='touch')useTouch();
 look={id:e.pointerId,x:e.clientX,y:e.clientY,scale:e.pointerType==='touch'?.006:.003};
 try{surface.setPointerCapture?.(e.pointerId);}catch{/* Window-level handlers still track the drag. */}
 if(e.pointerType==='mouse'&&e.button===0&&!document.pointerLockElement&&surface===$('canvas')){
   try{surface.requestPointerLock?.()?.catch?.(()=>{});}catch{/* Drag still works without pointer lock. */}
 }
}
for(const surface of [$('canvas'),$('look-pad')])surface.addEventListener('pointerdown',e=>lookStart(e,surface));
addEventListener('pointermove',e=>{
 if(document.pointerLockElement||look.id!==e.pointerId)return;
 turn(e.clientX-look.x,e.clientY-look.y,look.scale);look.x=e.clientX;look.y=e.clientY;
});
for(const event of ['pointerup','pointercancel','lostpointercapture'])addEventListener(event,e=>{if(look.id===e.pointerId)look.id=null;});
if(!window.PointerEvent){
 for(const surface of [$('canvas'),$('look-pad')])surface.addEventListener('touchstart',e=>{
  if(!live||look.id!==null||!e.changedTouches.length)return;
  const t=e.changedTouches[0];useTouch();look={id:t.identifier,x:t.clientX,y:t.clientY,scale:.006};e.preventDefault();
 },{passive:false});
 addEventListener('touchmove',e=>{
  const t=Array.from(e.changedTouches).find(x=>x.identifier===look.id);if(!t)return;
  turn(t.clientX-look.x,t.clientY-look.y,look.scale);look.x=t.clientX;look.y=t.clientY;e.preventDefault();
 },{passive:false});
 for(const event of ['touchend','touchcancel'])addEventListener(event,e=>{if(Array.from(e.changedTouches).some(x=>x.identifier===look.id))look.id=null;});
}
for(const element of [$('turn-left'),$('turn-right')]){
 const dir=Number(element.dataset.dir);let ignoreUntil=0;
 element.addEventListener('pointerdown',e=>{
  if(!live)return;
  if(e.pointerType==='touch')useTouch();
  heldTurns.set(e.pointerId,{dir,started:performance.now(),used:false});
  try{element.setPointerCapture?.(e.pointerId);}catch{}
 });
 const stop=e=>{const held=heldTurns.get(e.pointerId);if(held?.dir===dir){if(held.used)ignoreUntil=performance.now()+240;heldTurns.delete(e.pointerId);}};
 for(const event of ['pointerup','pointercancel','lostpointercapture'])addEventListener(event,stop);
 element.addEventListener('click',e=>{if(live&&(e.detail===0||performance.now()>=ignoreUntil)){cameraLooked=performance.now();me.yaw-=dir*.31;}});
}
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

function canEnterCar(){
 return !!(parked&&!me.vehicle&&me.grounded&&Math.abs(parked.y-me.y)<.45&&Math.hypot(me.x-parked.x,me.z-parked.z)<=enterDistance);
}
function carPrompt(){
 const canEnter=canEnterCar(),showPark=!!parked&&!me.vehicle&&!canEnter;
 if($('get-in').hidden===canEnter)$('get-in').hidden=!canEnter;
 if($('parked-status').hidden===showPark)$('parked-status').hidden=!showPark;
}
function driveUI(){
 document.body.dataset.drive=me.vehicle?'on':'off';
 $('drive-status').hidden=!me.vehicle;
 $('drive-status').textContent=me.vehicle?RIDES[me.vehicle].name+' · use the stick to steer':'';
 $('exit-car').hidden=!me.vehicle;
 $('gas').hidden=$('brake').hidden=!me.vehicle;
 $('jump').hidden=!!me.vehicle;
 $('sprint').hidden=!!me.vehicle;
 $('parked-status').textContent=parked?'Walk up to your '+RIDES[parked.id].name+' to get in.':'';
 carPrompt();
 $('touch-hint').textContent=me.vehicle?'Steer with the stick · Accelerate or brake · Drag on the right to look':'Move with the stick · Drag on the right or tap Left and Right to look';
 if(world)updateFriends();
}
function garage(open){
 $('garage').hidden=!open;$('garage-toggle').setAttribute('aria-expanded',String(open));
 if(open){panel(false);if(document.pointerLockElement)document.exitPointerLock();}
}
function openFootprint(x,y,z,heading){
 const a=-Math.sin(heading)*.68,b=-Math.cos(heading)*.68;
 return Math.abs(x)<carLimit-.2&&Math.abs(z)<carLimit-.2&&space(x,y,z,true)&&space(x+a,y,z+b,true)&&space(x-a,y,z-b,true);
}
function parkCar(id){
 if(!live||!RIDES[id])return;
 if(me.vehicle){message('Get out of your current car first.');return;}
 if(!me.grounded){message('Land before calling a car.');return;}
 let candidate=null;
 for(const d of [3.1,2.7,3.55]){
  for(const delta of [0,.62,-.62,1.3,-1.3,Math.PI]){
   const heading=me.yaw+delta,x=me.x-Math.sin(heading)*d,z=me.z-Math.cos(heading)*d;
   if(openFootprint(x,me.y,z,heading)){candidate={id,x,y:me.y,z,heading};break;}
  }
  if(candidate)break;
 }
 if(!candidate){message('Move somewhere open to call a car.');return;}
 parked=candidate;garage(false);driveUI();ping();
 message(RIDES[id].name+' parked nearby.');
}
function enterCar(){
 if(!canEnterCar()){message('Walk closer to your car to get in.');return;}
 const p=parked;if(!openFootprint(p.x,p.y,p.z,p.heading)){message('Your car is blocked. Choose a new parking spot from the garage.');return;}
 me.vehicle=p.id;me.x=p.x;me.y=p.y;me.z=p.z;me.heading=p.heading;
 me.yaw=p.heading;me.pitch=0;me.vy=0;me.driveSpeed=0;parked=null;
 Object.assign(localGait,newGait());pedals.clear();cameraLooked=0;
 garage(false);driveUI();ping();message('Driving: '+RIDES[me.vehicle].name+'.');
}
function exitCar(){
 if(!live||!me.vehicle)return;
 const p={id:me.vehicle,x:me.x,y:me.y,z:me.z,heading:me.heading};
 let exit=null;
 for(const delta of [Math.PI/2,-Math.PI/2,Math.PI,0]){
  const d=delta%Math.PI?1.32:1.55,angle=p.heading+delta,x=p.x-Math.sin(angle)*d,z=p.z-Math.cos(angle)*d;
  if(Math.abs(x)<footLimit&&Math.abs(z)<footLimit&&space(x,p.y,z)){exit={x,z};break;}
 }
 if(!exit){message('There is no room to get out. Move the car first.');return;}
 me.x=exit.x;me.z=exit.z;me.vehicle='';me.driveSpeed=0;parked=p;
 Object.assign(localGait,newGait());pedals.clear();cameraLooked=0;
 garage(false);driveUI();ping();message('Back on foot. Your car is parked.');
}
function switchCamera(){
 if(!live)return;firstPerson=!firstPerson;
 $('camera-toggle').textContent=firstPerson?'Third person':'First person';
 $('camera-toggle').setAttribute('aria-pressed',String(firstPerson));
}
$('garage-toggle').addEventListener('click',()=>garage($('garage').hidden));
$('garage-close').addEventListener('click',()=>garage(false));
$('get-in').addEventListener('click',enterCar);
$('exit-car').addEventListener('click',exitCar);
$('camera-toggle').addEventListener('click',switchCamera);
$('sprint').addEventListener('click',()=>{sprinting=!sprinting;$('sprint').setAttribute('aria-pressed',String(sprinting));$('sprint').textContent=sprinting?'Running':'Run';});
const rideIcon=(id,color,roof)=>{
 const top=id==='sea'?'<path d="M37 33 49 23h21l16 16" />':id==='pine'?'<path d="M27 37 37 19h36l13 20" />':'<path d="M38 40 48 28h20l12 12" />';
 return '<svg viewBox="0 0 112 74" aria-hidden="true"><rect width="112" height="74" rx="15" fill="#284338"/><g fill="'+roof+'">'+top+'</g><path fill="'+color+'" d="M18 45q0-9 10-9h56q11 0 13 10l2 11H15z"/><path d="M17 49h80" stroke="#fff9cd" stroke-opacity=".7" stroke-width="2"/><circle cx="34" cy="58" r="10" fill="#172621"/><circle cx="79" cy="58" r="10" fill="#172621"/><circle cx="34" cy="58" r="5" fill="#c6d6c3"/><circle cx="79" cy="58" r="5" fill="#c6d6c3"/><rect x="91" y="46" width="7" height="4" rx="2" fill="#fff3ac"/></svg>';
};
for(const [id,car] of Object.entries(RIDES)){
 const b=document.createElement('button');b.type='button';b.dataset.car=id;b.innerHTML=rideIcon(id,car.color,car.roof)+'<b>'+car.name+'</b><small>'+car.label+'</small>';
 b.addEventListener('click',()=>parkCar(id));$('garage-cars').append(b);
}

for(const name of ['gas','brake']){
 const button=$(name);
 button.addEventListener('pointerdown',e=>{
   if(!live||!me.vehicle)return;
   pedals.set(e.pointerId,name);button.classList.add('pressed');
   try{button.setPointerCapture?.(e.pointerId);}catch{}
 });
 const release=e=>{if(pedals.get(e.pointerId)===name){pedals.delete(e.pointerId);button.classList.remove('pressed');}};
 for(const ev of ['pointerup','pointercancel','lostpointercapture'])addEventListener(ev,release);
 button.addEventListener('click',e=>{if(e.detail!==0||!me.vehicle)return;if(name==='brake')me.driveSpeed=0;else me.driveSpeed=Math.max(2.4,me.driveSpeed);});
}
