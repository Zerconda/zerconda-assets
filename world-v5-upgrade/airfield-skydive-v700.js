// North Airfield scenic skydive (owner flow, Dec 2026).
// Yes at the desk -> walk out to the apron while one of the airfield planes taxis up -> board and sit
// (the pilot is already in the cockpit) -> take off from runway 09 and climb -> Jump -> free fall wearing the
// backpack -> parachute opens -> land back at the airfield.
// Models: backpack "Large Camping BackPack" (Sebastian Webster, CC BY 4.0), parachute "Parachute-simple"
// (b4_cobra, CC BY 4.0), pilot "Casual Backpacker Portrait" (restore50, CC BY 4.0).
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';

const ASSET=n=>new URL('./assets/'+n,import.meta.url).href;
const BOARD={x:-45.5,z:-359.1};           // where the passenger waits on the apron
const RUNWAY_Z=-452, RUNWAY_START=-205;   // runway 09 threshold (heading east)
const LAND={x:-40,z:-352};                // landing zone on the apron
const CRUISE=450;

export function createAirfieldSkydive(scene,getPlayer,stop,onMessage,{plane=null,canWalk=()=>true,register=null}={}){
 const loader=new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
 const models={};
 const load=(key,file,height,fixAxis)=>models[key]??=loader.loadAsync(ASSET(file)).then(({scene:m})=>{
  m.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false}});
  const holder=new THREE.Group();holder.add(m);
  if(fixAxis)fixAxis(m);
  holder.updateMatrixWorld(true);
  const b=new THREE.Box3().setFromObject(m),size=b.getSize(new THREE.Vector3()),c=b.getCenter(new THREE.Vector3());
  const k=height/Math.max(.001,size.y);m.scale.multiplyScalar(k);holder.updateMatrixWorld(true);
  const b2=new THREE.Box3().setFromObject(m),c2=b2.getCenter(new THREE.Vector3());
  m.position.x-=c2.x;m.position.z-=c2.z;m.position.y-=b2.min.y;
  return holder;
 });

 /* ---------- buttons (nearby action panel) ---------- */
 const mkButton=(id,label,onClick,when)=>{
  const b=document.createElement('button');b.textContent=label;b.style.display='none';document.body.append(b);b.onclick=onClick;
  register?.(b,{id,label,priority:160,when,target:()=>{const p=getPlayer();return{x:p.x,y:1.5,z:p.z}}});
  return b;
 };
 let stage=null;
 /* owner: you can only jump while the plane is over town, inside the walls */const overTown=()=>{const q=stage?.plane;return!!q&&q.x>-700&&q.x<598&&q.z>-1380&&q.z<230};
 mkButton('skydive-jump','Jump',()=>{if(stage?.name==='cruise'&&stage.ready&&overTown())beginFall()},()=>stage?.name==='cruise'&&stage.ready&&overTown());
 mkButton('skydive-skip','Skip to landing',()=>{/* owner: jump straight to the last few metres so you still see yourself land */if(!stage||(stage.name!=='fall'&&stage.name!=='canopy'))return;if(stage.name==='fall')openChute();stage.pos.x=LAND.x+8;stage.pos.z=LAND.z-14;stage.pos.y=Math.min(stage.pos.y,45)},()=>(stage?.name==='fall'||stage?.name==='canopy')&&stage.pos?.y>50);
 mkButton('skydive-chute','Open parachute',()=>{if(stage?.name==='fall')openChute()},()=>stage?.name==='fall');

 /* ---------- the flying plane: a copy of one of the airfield planes ---------- */
 let craft=null,pilot=null,pack=null,chute=null;
 /* owner: engine sound (turbofan start-up, then a steady roar) and the cabin take-off announcement */
 const SND='https://zerconda.github.io/zerconda-assets/world-v5-upgrade/assets/';
 const mk=(f,v,loop=false)=>{const a=new Audio(SND+f);a.preload='auto';a.loop=loop;a.volume=v;return a};
 let eStart=null,eLoop=null,ann=null,wind=null;
 /* owner: steer the canopy left/right (A/D, arrow keys, or controller stick) */
 const steerKeys={l:false,r:false};
 addEventListener('keydown',e=>{if(e.code==='KeyA'||e.code==='ArrowLeft')steerKeys.l=true;if(e.code==='KeyD'||e.code==='ArrowRight')steerKeys.r=true});
 addEventListener('keyup',e=>{if(e.code==='KeyA'||e.code==='ArrowLeft')steerKeys.l=false;if(e.code==='KeyD'||e.code==='ArrowRight')steerKeys.r=false});
 const steerInput=()=>{let v=(steerKeys.r?1:0)-(steerKeys.l?1:0);try{for(const g of navigator.getGamepads?.()||[]){if(g&&Math.abs(g.axes[0])>.2)v=g.axes[0]}}catch{}return Math.max(-1,Math.min(1,v))};
 const play=a=>{try{a.currentTime=0;a.play().catch(()=>{})}catch{}};
 function soundStop(){for(const a of[eStart,eLoop,ann,wind])if(a){try{a.pause()}catch{}}}
 function soundUpdate(S,dt){
  if(!eStart){eStart=mk('skydive-engine-start-v2.mp3',.5);eLoop=mk('skydive-engine-loop-v2.mp3',0,true);ann=mk('skydive-takeoff-announce-v1.mp3',.9)}
  const n=S.name;
  if(n==='seat'&&!S.talked){S.talked=1;if(!S.voice)S.voice=mk('skydive-instructor-v1.mp3',1);play(S.voice)}
  if(n==='seat'&&!S.engStarted&&S.t>2){S.engStarted=1;eStart.volume=.32;play(eStart)}
  const want=n==='seat'?(S.t>8?.4:0):n==='taxi'?.42:n==='roll'?.75:n==='climb'?.68:n==='cruise'?.5:0;
  const spun=S.engStarted&&(eStart.paused||eStart.ended||eStart.currentTime>15);/* the steady run picks up as the start-up spool finishes */if(want>0&&eLoop.paused&&spun)play(eLoop);try{eLoop.preservesPitch=false;const pr=n==='roll'?1.12:n==='climb'?1.08:1;eLoop.playbackRate+=(pr-eLoop.playbackRate)*Math.min(1,dt*.6)}catch{}
  eLoop.volume=Math.max(0,Math.min(1,eLoop.volume+(want-eLoop.volume)*Math.min(1,dt*1.2)));
  if(want===0&&eLoop.volume<.02&&!eLoop.paused)eLoop.pause();
  if(n==='roll'&&!S.announced){S.announced=1;play(ann)}
  if(!wind)wind=mk('skydive-wind-v1.mp3',0,true);const ww=n==='fall'?.85:n==='canopy'?(S.pos?.y>2?.55:.15):0;if(ww>0&&wind.paused)play(wind);wind.volume=Math.max(0,Math.min(1,wind.volume+(ww-wind.volume)*Math.min(1,dt*2)));if(ww===0&&wind.volume<.02&&!wind.paused)wind.pause();
 }
 const v3=new THREE.Vector3(),tmpQ=new THREE.Quaternion(),SEATQ=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),globalThis.zSeatYaw??0);   // seated facing the nose
 function makeCraft(){
  if(!plane?.group)return null;
  const g=plane.group.clone(true);g.name='Skydive plane';g.visible=true;scene.add(g);
  g.traverse(o=>{if(o.isLight)o.visible=true});
  const seat=plane.pilotSeats?.[0];
  load('pilot','skydive-pilot-v1.glb',1.86).then(h=>{pilot=h.clone(true);pilot.name='Skydive pilot';
   // seated in the left cockpit seat: hips at seat height, legs hidden below the cockpit floor
   /* owner: the instructor sits next to you in the cabin (across the aisle, same row) and talks you through the jump */pilot.name='Skydive instructor';pilot.position.set(-.3,(plane.stairs?.floor??1.6),(plane.stairs?.z??6.5)-2.05);pilot.rotation.y=Math.atan2(1.28,-.85);   /* standing in the aisle beside your seat, turned to you */(g.getObjectByName('Executive jet cabin (inside view)')||g).add(pilot)}).catch(e=>console.warn('pilot',e));
  return g;
 }
 const local=(lx,ly,lz)=>craft.localToWorld(v3.set(lx,ly,lz)).clone();

 /* ---------- paths ---------- */
 function bfsPath(from,to){
  const C=.5,minX=Math.min(from.x,to.x)-30,minZ=Math.min(from.z,to.z)-30,W=Math.ceil((Math.abs(from.x-to.x)+60)/C),H=Math.ceil((Math.abs(from.z-to.z)+60)/C);
  const idx=(i,j)=>j*W+i,ok=new Uint8Array(W*H),prev=new Int32Array(W*H).fill(-1);
  for(let j=0;j<H;j++)for(let i=0;i<W;i++)ok[idx(i,j)]=canWalk(minX+i*C,minZ+j*C)?1:0;
  const si=Math.round((from.x-minX)/C),sj=Math.round((from.z-minZ)/C),ti=Math.round((to.x-minX)/C),tj=Math.round((to.z-minZ)/C);
  if(si<0||sj<0||si>=W||sj>=H)return[from,to];
  const q=[idx(si,sj)];prev[q[0]]=q[0];ok[q[0]]=1;
  for(let h=0;h<q.length;h++){const c=q[h],i=c%W,j=(c-i)/W;if(i===ti&&j===tj)break;
   for(const[di,dj]of[[1,0],[-1,0],[0,1],[0,-1],[1,1],[1,-1],[-1,1],[-1,-1]]){const ni=i+di,nj=j+dj;if(ni<0||nj<0||ni>=W||nj>=H)continue;const n=idx(ni,nj);if(!ok[n]||prev[n]>=0)continue;if(di&&dj&&(!ok[idx(i+di,j)]||!ok[idx(i,j+dj)]))continue;prev[n]=c;q.push(n)}}
  const end=idx(ti,tj);if(prev[end]<0)return[from,to];
  const pts=[];for(let c=end;;c=prev[c]){const i=c%W,j=(c-i)/W;pts.push({x:minX+i*C,z:minZ+j*C});if(prev[c]===c)break}
  pts.reverse();pts[0]={...from};pts.push({...to});
  // thin the grid path to corners
  const out=[pts[0]];for(let k=1;k<pts.length-1;k++){const a=out[out.length-1],b=pts[k+1];let clear=true;const n=Math.ceil(Math.hypot(b.x-a.x,b.z-a.z)/.25);for(let s=1;s<n;s++){const x=a.x+(b.x-a.x)*s/n,z=a.z+(b.z-a.z)*s/n;if(!canWalk(x,z)){clear=false;break}}if(!clear)out.push(pts[k])}out.push(pts[pts.length-1]);
  return out;
 }
 const polyLen=p=>p.reduce((s,q,i)=>i?s+Math.hypot(q.x-p[i-1].x,q.z-p[i-1].z):0,0);
 function along(p,d){for(let i=1;i<p.length;i++){const a=p[i-1],b=p[i],l=Math.hypot(b.x-a.x,b.z-a.z);if(d<=l||i===p.length-1){const t=l?Math.min(1,d/l):1;return{x:a.x+(b.x-a.x)*t,z:a.z+(b.z-a.z)*t,yaw:Math.atan2(b.x-a.x,b.z-a.z)}}d-=l}const q=p[p.length-1];return{...q,yaw:0}}
 const curve=pts=>new THREE.CatmullRomCurve3(pts.map(([x,z])=>new THREE.Vector3(x,0,z)),false,'centripetal',.5);

 /* ---------- stages ---------- */
 const K=()=>plane?.stairs?.z??3,J=()=>(plane?.stairs?.outer??3.2),FLOOR=()=>plane?.stairs?.floor??1.6;
 // The plane stops heading west with its door (right side) toward the waiting passenger.
 const stopX=()=>BOARD.x+K(), stopZ=()=>BOARD.z-(J()+1.6);
 function begin(){
  const p=getPlayer();if(stage||!p)return false;
  stop();
  craft=makeCraft();
  if(!craft){onMessage('No plane is available right now.');return false}
  if(plane?.group)plane.group.visible=false;
  const taxiIn=curve([[plane.x,plane.z],[plane.x+4,plane.z-9],[plane.x+20,-389],[-30,-389],[-18,-381],[-20,stopZ()-.5],[-32,stopZ()],[stopX(),stopZ()]]);
  const walk=bfsPath({x:p.x,z:p.z},{x:BOARD.x,z:BOARD.z});
  stage={name:'walk',t:0,walk,walkLen:polyLen(walk),walked:0,taxi:taxiIn,taxiLen:taxiIn.getLength(),taxied:0,plane:{x:plane.x,z:plane.z,yaw:0,y:0,pitch:0,roll:0},avatar:{x:p.x,z:p.z,y:0,yaw:0}};
  wearPack();
  onMessage('Scenic skydive · Head out to the apron · Your plane is taxiing up');
  return true;
 }
 function wearPack(){/* the canopy is fetched now, so it is already there the moment it opens (also on Skip to landing) */load('chute','skydive-parachute-v1.glb',5.4).catch(()=>{});load('pack','skydive-backpack-v1.glb',.62).then(h=>{if(!stage)return;pack=h.clone(true);pack.name='Skydive backpack (parachute)';stage.packPending=pack}).catch(e=>console.warn('backpack',e))}
 function beginFall(){
  const door=local(1.7,FLOOR()+1.0,K());
  const fwd=new THREE.Vector3(0,0,1).applyQuaternion(craft.quaternion);
  stage={...stage,name:'fall',t:0,pos:door,vel:new THREE.Vector3(fwd.x*30,0,fwd.z*30).add(new THREE.Vector3(1,0,0).applyQuaternion(craft.quaternion).multiplyScalar(3)),craftCarry:stage.plane};
  onMessage('Free fall · Open your parachute');
 }
 function openChute(){
  if(stage.name!=='fall')return;
  stage={...stage,name:'canopy',t:0};
  load('chute','skydive-parachute-v1.glb',5.4).then(h=>{if(stage?.name!=='canopy')return;chute=h.clone(true);chute.name='Skydive parachute';scene.add(chute)}).catch(e=>console.warn('parachute',e));
  onMessage('Parachute open · Steering for North Airfield');
 }
 function finish(){
  const p=getPlayer();soundStop();
  if(chute){chute.removeFromParent();chute=null}
  if(pack){pack.removeFromParent();pack=null}
  if(craft){craft.removeFromParent();craft=null;pilot=null}
  if(plane?.group)plane.group.visible=true;
  globalThis.zSkyAnim=null;
  if(stage?.pos){const ok=canWalk(stage.pos.x,stage.pos.z);p.x=ok?stage.pos.x:LAND.x;p.z=ok?stage.pos.z:LAND.z}
  stage=null;stop();
  onMessage('Touchdown · Welcome back to North Airfield');
 }

 function placeCraft(pl){craft.position.set(pl.x,pl.y||0,pl.z);craft.rotation.set(0,0,0);craft.rotateY(pl.yaw);craft.rotateX(-(pl.pitch||0));craft.rotateZ(pl.roll||0);craft.updateMatrixWorld(true)}

 return {
  get active(){return stage!==null&&stage.name!=='walk'},
  get stageName(){return stage?.name??null},
  parts(){const f=g=>{if(!g)return null;const o=[];g.traverse(m=>{if(m!==g&&(m.isMesh||m.isGroup)&&m.parent===g)o.push([m.name||m.type,m.visible,m.isMesh?1:0])});let vis=0,tot=0;g.traverse(m=>{if(m.isMesh){tot++;let v=!0,q=m;while(q&&q!==g){if(!q.visible)v=!1;q=q.parent}v&&vis++}});return{top:o.slice(0,40),vis,tot}};return{craft:f(craft),orig:f(plane?.group)}},debug(){let w=null;if(chute){const b=new THREE.Box3().setFromObject(chute);w=[b.min.toArray().map(v=>+v.toFixed(1)),b.max.toArray().map(v=>+v.toFixed(1)),chute.visible,!!chute.parent]}return{st:stage?[stage.name,+stage.t.toFixed(1),+(stage.taxied||0).toFixed(1),+(stage.taxiLen||0).toFixed(1)]:null,chute:w,pack:!!pack&&!!pack.parent,pilot:!!pilot,pos:stage?.pos?.toArray?.().map(v=>+v.toFixed(1))}},
  start:begin,
  debugBoard(){if(stage?.name!=='walk')return false;stage.taxied=stage.taxiLen;const q=stage.taxi.getPointAt(1),tg=stage.taxi.getTangentAt(1);stage.plane={x:q.x,z:q.z,y:0,yaw:Math.atan2(tg.x,tg.z),pitch:0,roll:0};placeCraft(stage.plane);const p=getPlayer();p.x=BOARD.x;p.z=BOARD.z;return true},
  skip(name){if(!stage)return;if(name==='cruise'){stage.name='cruise';stage.t=0;stage.ready=true;stage.heading=Math.PI/2;stage.climbSpeed=62;stage.plane={x:100,z:-452,y:CRUISE,yaw:Math.PI/2,pitch:0,roll:0};placeCraft(stage.plane)}},
  update(dt){
   if(!stage)return;
   dt=Math.min(.1,Math.max(0,dt))*(globalThis.zSkyTimeScale||1);stage.t+=dt;
   const p=getPlayer(),S=stage;soundUpdate(S,dt);
   if(S.name==='walk'||S.name==='board'||S.name==='seat'||S.name==='taxi'||S.name==='roll'||S.name==='climb'||S.name==='cruise'){
    // ---- plane motion ----
    if(S.name==='walk'||S.name==='board'){
     if(S.taxied<S.taxiLen){S.taxied=Math.min(S.taxiLen,S.taxied+dt*7*Math.min(1,(S.taxiLen-S.taxied)/12+.25));const u=S.taxied/S.taxiLen,q=S.taxi.getPointAt(u),tg=S.taxi.getTangentAt(u);S.plane={x:q.x,z:q.z,y:0,yaw:Math.atan2(tg.x,tg.z),pitch:0,roll:0}}
    }else if(S.name==='taxi'){
     S.taxied=Math.min(S.taxiLen,S.taxied+dt*9*Math.min(1,(S.taxiLen-S.taxied)/14+.3));const u=S.taxied/S.taxiLen,q=S.taxi.getPointAt(u),tg=S.taxi.getTangentAt(u);S.plane={x:q.x,z:q.z,y:0,yaw:Math.atan2(tg.x,tg.z),pitch:0,roll:0};
     if(S.taxied>=S.taxiLen){S.name='roll';S.t=0;S.speed=0;onMessage('Cleared for takeoff · Runway 09')}
    }else if(S.name==='roll'){
     S.speed=Math.min(62,S.speed+dt*7);S.plane.x+=S.speed*dt;S.plane.z=RUNWAY_Z;S.plane.yaw=Math.PI/2;
     if(S.speed>=48){S.plane.pitch=Math.min(.16,(S.plane.pitch||0)+dt*.12)}
     if(S.speed>=56){S.name='climb';S.t=0;S.heading=Math.PI/2;S.climbSpeed=62}
    }else if(S.name==='climb'||S.name==='cruise'){
     const climbing=S.name==='climb';
     // climb out east, then a gentle left turn back over the airfield
     // after lift-off, circle the airfield (left-hand orbit, radius ~320 m around the landing zone)
     const ORB={x:LAND.x-40,z:LAND.z-160,r:620};/* owner: wide, gentle circuit; it may pass outside the walls */
     if(S.t>3){const ox=S.plane.x-ORB.x,oz=S.plane.z-ORB.z,d=Math.hypot(ox,oz)||1;const tx=-oz/d,tz=ox/d;const corr=Math.max(-1,Math.min(1,(ORB.r-d)/120));const dx=tx+ox/d*corr,dz=tz+oz/d*corr;const want=Math.atan2(dx,dz);let diff=Math.atan2(Math.sin(want-S.heading),Math.cos(want-S.heading));const rate=Math.max(-.11,Math.min(.11,diff*.8));S.heading+=rate*dt;S.plane.roll=-rate*1.1}
     S.plane.yaw=S.heading;
     S.plane.x+=Math.sin(S.heading)*S.climbSpeed*dt;S.plane.z+=Math.cos(S.heading)*S.climbSpeed*dt;
     if(climbing){S.plane.y=Math.min(CRUISE,(S.plane.y||0)+dt*(8+Math.min(12,S.t*1.2)));S.plane.pitch=S.plane.y>=CRUISE?0:.16;if(S.plane.y>=CRUISE){S.name='cruise';S.t=0;S.ready=false;onMessage('Jump altitude · Get ready')}}
     else{S.plane.pitch=0;if(S.t>2.5&&!S.ready){S.ready=true}if(S.ready){const ot=overTown();if(ot!==S.wasOver){S.wasOver=ot;onMessage(ot?'Green light · Jump when you are ready':'Outside the walls · Wait until we are back over town')}}}
    }
    placeCraft(S.plane);
   }
   // ---- passenger ----
   if(S.name==='walk'){
    /* owner: the player walks out to the plane on their own; boarding starts at the airstairs */globalThis.zSkyAnim=null;S.avatar={x:p.x,z:p.z,y:0,yaw:0};
    if(S.taxied>=S.taxiLen&&!S.toldStairs){S.toldStairs=1;onMessage('Your plane is ready · Walk to the airstairs')}
    if(S.taxied>=S.taxiLen&&Math.hypot(p.x-BOARD.x,p.z-BOARD.z)<2.6){S.name='board';S.t=0;
     const base=local(J()+.9,0,K()),top=local(1.5,FLOOR(),K());S.board=[{x:p.x,z:p.z,y:0},{x:base.x,z:base.z,y:0},{x:top.x,z:top.z,y:FLOOR()}];S.boardLen=polyLen(S.board);S.boarded=0;onMessage('Board the plane')}
   }else if(S.name==='board'){
    S.boarded=Math.min(S.boardLen,S.boarded+dt*1.3);const w=along(S.board,S.boarded);
    const l1=Math.hypot(S.board[1].x-S.board[0].x,S.board[1].z-S.board[0].z),y=S.boarded<=l1?0:FLOOR()*(S.boarded-l1)/Math.max(.01,S.boardLen-l1);
    S.avatar={x:w.x,z:w.z,y,yaw:w.yaw};globalThis.zSkyAnim={speed:1.3};p.x=w.x;p.z=w.z;
    if(S.boarded>=S.boardLen){S.name='seat';S.t=0;onMessage('Take your seat · The pilot is starting up')}
   }else if(S.name==='seat'){
    globalThis.zSkyAnim={speed:0,seated:true};
    if(!S.stairsAway){S.stairsAway=true;craft.traverse(o=>{if(o.name==='Open passenger doorway and grounded airstairs')o.visible=false})}
    if(S.t>22){S.name='taxi';S.t=0;S.taxi=curve([[S.plane.x,S.plane.z],[S.plane.x-25,S.plane.z-2],[-95,-385],[-112,-405],[-160,-405],[RUNWAY_START+8,-405],[RUNWAY_START-6,-420],[RUNWAY_START-2,RUNWAY_Z-6],[RUNWAY_START+12,RUNWAY_Z]]);S.taxiLen=S.taxi.getLength();S.taxied=0;onMessage('Taxiing to runway 09')}
   }else if(S.name==='taxi'||S.name==='roll'||S.name==='climb'||S.name==='cruise'){
    globalThis.zSkyAnim={speed:0,seated:true};const s=local(.98,FLOOR()-.35,K()-3.0);p.x=s.x;p.z=s.z;
   }else if(S.name==='fall'){
    globalThis.zSkyAnim={speed:0};
    S.vel.y=Math.max(-52,S.vel.y-9.8*dt);S.vel.x*=1-dt*.35;S.vel.z*=1-dt*.35;
    // drift toward the landing zone
    {const dx=LAND.x-S.pos.x,dz=LAND.z-S.pos.z,dl=Math.hypot(dx,dz)||1;const tLeft=Math.max(1,(S.pos.y-150)/45+150/8.5);const want=Math.min(40,dl/tLeft);S.vel.x+=(dx/dl*want-S.vel.x)*Math.min(1,dt*.8);S.vel.z+=(dz/dl*want-S.vel.z)*Math.min(1,dt*.8)}
    S.pos.addScaledVector(S.vel,dt);p.x=S.pos.x;p.z=S.pos.z;
    if(craft){S.craftCarry.x+=Math.sin(S.craftCarry.yaw)*55*dt;S.craftCarry.z+=Math.cos(S.craftCarry.yaw)*55*dt;placeCraft(S.craftCarry);if(S.t>14){craft.removeFromParent();craft=null}}
    if(S.pos.y<=150)openChute();
   }else if(S.name==='canopy'){
    globalThis.zSkyAnim={speed:0};
    const st=steerInput();if(st&&!S.manual&&!S.finalApp){S.manual=1;onMessage('Steering · Left / right to turn')}
    if(!S.canopyHint){S.canopyHint=1;onMessage('Parachute open · A / D or ← → to steer')}
    if(S.manual&&S.pos.y<70){S.manual=0;S.finalApp=1;onMessage('Final approach · Landing in the open field at North Airfield')}/* owner: never come down into buildings - the last 70 m always glide in to the clear landing field */
    if(S.manual){/* player-steered glide: turn with left/right, always gliding forward */if(S.yaw===undefined)S.yaw=0;S.yaw-=st*.75*dt;{/* stay within reach of the landing field: past 220 m the canopy turns you back */const ddx=LAND.x-S.pos.x,ddz=LAND.z-S.pos.z;if(Math.hypot(ddx,ddz)>220){let dy=Math.atan2(ddx,ddz)-S.yaw;dy=Math.atan2(Math.sin(dy),Math.cos(dy));S.yaw+=Math.sign(dy)*Math.min(Math.abs(dy),.9*dt)}}S.bank=(S.bank||0)+(st*.35-(S.bank||0))*Math.min(1,dt*3);const sp=S.pos.y>1?11:2;S.pos.x+=Math.sin(S.yaw)*sp*dt;S.pos.z+=Math.cos(S.yaw)*sp*dt;S.pos.y=Math.max(0,S.pos.y-(S.pos.y>8?8.5:2.4)*dt)}
    else{const dx=LAND.x-S.pos.x,dz=LAND.z-S.pos.z,dl=Math.hypot(dx,dz);const h=Math.min(S.finalApp?60:40,dl/Math.max(.6,(S.pos.y-25)/8.5));   // reach the field while still well above the rooftops
    S.pos.x+=dl>.5?dx/dl*h*dt:0;S.pos.z+=dl>.5?dz/dl*h*dt:0;S.pos.y=Math.max(0,S.pos.y-(S.pos.y>8?8.5:2.4)*dt);S.yaw=Math.atan2(dx,dz);S.bank=0}
    /* owner: windy - gusts push you around and the canopy sways */if(S.pos.y>1.5){const gt=S.t,g=Math.sin(gt*.7)*.6+Math.sin(gt*1.9+1)*.4;S.pos.x+=(2.2+g*2.4)*dt;S.pos.z+=Math.sin(gt*.45)*1.6*dt;S.sway=Math.sin(gt*1.6)*.09+g*.07}else S.sway=0;
    /* owner: never through buildings - below 30 m you only come down over open ground; over anything else you hold height and glide on to the field */
    if(S.pos.y<30&&!canWalk(S.pos.x,S.pos.z)){S.pos.y=Math.max(S.pos.y,S.lastSafeY??30);const ddx=LAND.x-S.pos.x,ddz=LAND.z-S.pos.z,dd=Math.hypot(ddx,ddz)||1;S.pos.x+=ddx/dd*14*dt;S.pos.z+=ddz/dd*14*dt;S.manual=0;S.finalApp=1}else S.lastSafeY=S.pos.y;
    p.x=S.pos.x;p.z=S.pos.z;
    if(craft){S.craftCarry.x+=Math.sin(S.craftCarry.yaw)*55*dt;S.craftCarry.z+=Math.cos(S.craftCarry.yaw)*55*dt;placeCraft(S.craftCarry);if(S.t>8){craft.removeFromParent();craft=null}}
    if(chute){chute.position.set(S.pos.x,S.pos.y+.9,S.pos.z);chute.rotation.set(0,S.yaw||0,0);chute.rotateZ(-(S.bank||0)-(S.sway||0))}
    if(S.pos.y<=0.02){S.landT=(S.landT||0)+dt;if(chute){chute.position.y-=dt*2.5;chute.scale.y=Math.max(.05,chute.scale.y-dt*.8)}if(S.landT>1.6)finish()}
   }
  },
  apply(avatar,camera){
   const S=stage;if(!S)return;
   // backpack rides on the avatar's back
   if(S.packPending){const bone=(()=>{let b=null;avatar.traverse(o=>{if(!b&&o.isBone&&/spine2|spine_02|spine1|chest/i.test(o.name))b=o});return b})();if(bone){bone.add(S.packPending);pack=S.packPending;
     const s=1/Math.max(1e-4,bone.getWorldScale(v3).x);pack.scale.setScalar(s);pack.position.set(0,-.12*s,-.2*s);pack.rotation.set(0,Math.PI,0)}S.packPending=null}
   if(S.name==='walk')return;   // owner: walking out to the plane is under the player's own control (only the backpack is put on)
   avatar.rotation.x=0;avatar.visible=true;
   if(S.name==='board'){
    avatar.position.set(S.avatar.x,S.avatar.y,S.avatar.z);avatar.rotation.y=S.avatar.yaw;
    camera.position.set(S.avatar.x-Math.sin(S.avatar.yaw)*5.2,S.avatar.y+2.6,S.avatar.z-Math.cos(S.avatar.yaw)*5.2);camera.lookAt(S.avatar.x,S.avatar.y+1.3,S.avatar.z);
   }else if(['seat','taxi','roll','climb','cruise'].includes(S.name)){
    const s=local(.98,FLOOR()-.35,K()-3.0);avatar.position.copy(s);SEATQ.setFromAxisAngle(v3.set(0,1,0),globalThis.zSeatYaw??0);avatar.quaternion.copy(craft.getWorldQuaternion(tmpQ)).multiply(SEATQ);
    // chase camera off the right wing
    const inside=S.name==='seat';{const ci=craft.getObjectByName('Executive jet cabin (inside view)'),ex=craft.getObjectByName('Challenger 350');if(ci)ci.visible=inside;if(ex)ex.visible=!inside}
    if(inside){camera.position.copy(local(.25,FLOOR()+1.72,K()-.45));camera.lookAt(local(.25,FLOOR()+1.05,K()-2.5))}else{const back=local(14,5.5,-20);camera.position.copy(back);camera.lookAt(local(0,2.4,2))}
   }else if(S.name==='fall'||S.name==='canopy'){
    avatar.position.set(S.pos.x,S.pos.y,S.pos.z);
    const yaw=Math.atan2(S.vel?.x??0,S.vel?.z??1);avatar.rotation.set(S.name==='fall'?-1.25:0,S.name==='fall'?yaw:(S.yaw||0),S.name==='canopy'?-((S.bank||0)+(S.sway||0))*.6:0,'YXZ');
    const cy=S.name==='fall'?S.pos.y+6:S.pos.y+3.2,cd=S.name==='fall'?7:12;
    camera.position.set(S.pos.x-Math.sin(avatar.rotation.y)*cd,cy,S.pos.z-Math.cos(avatar.rotation.y)*cd);camera.lookAt(S.pos.x,S.pos.y+(S.name==='fall'?0:3.2),S.pos.z);
   }
   avatar.updateMatrixWorld(true);
  },
 };
}
