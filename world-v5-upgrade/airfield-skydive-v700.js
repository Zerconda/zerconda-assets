// North Airfield scenic skydive (owner flow, Dec 2026).
// Yes at the desk -> walk out to the apron while one of the airfield planes taxis up -> board and sit
// (the pilot is already in the cockpit) -> take off from runway 09 and climb -> Jump -> free fall wearing the
// backpack -> parachute opens -> land back at the airfield.
// Models: backpack "Large Camping BackPack" (Sebastian Webster, CC BY 4.0), parachute "Parachute-simple"
// (b4_cobra, CC BY 4.0), pilot "Casual Backpacker Portrait" (restore50, CC BY 4.0).
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {clone as skClone} from 'three/addons/utils/SkeletonUtils.js';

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

 /* ---------- owner's Challenger 350 (its own geometry and texture; door and wheels split out so they move) ---------- */
 const DOORZ=-2.5+14*.535, SILL=4.15-14*.154;   // the jet's own passenger door, in the plane's frame
 let jetSrc=null;const jetReady=loader.loadAsync(ASSET('challenger-350-v3.glb')).then(g=>{g.scene.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;const m=o.material;if(!m.userData.zIn){m.userData.zIn=1;m.side=THREE.DoubleSide;m.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>','#include <map_fragment>\n if(!gl_FrontFacing) diffuseColor.rgb*=.16;')};m.customProgramCacheKey=()=>'zJetInside';m.needsUpdate=true}}});jetSrc=g.scene;return g.scene}).catch(e=>{console.warn('jet',e);return null});
 function addJet(g){return jetReady.then(src=>{if(!src||!g.parent)return;g.traverse(o=>{if(o!==g&&(o.name==='Challenger 350'||/challenger-350/.test(o.name))){o.visible=false;o.name='Challenger 350 (parked copy)'}});const j=src.clone(true);j.name='Challenger 350 (skydive)';g.userData.jet=j;j.position.set(0,4.15,-2.5);j.rotation.y=Math.PI/2;j.scale.setScalar(14);g.add(j);g.userData.door=j.getObjectByName('door');g.userData.wheels=['wheel_nose','wheel_main_l','wheel_main_r'].map(n=>j.getObjectByName(n)).filter(Boolean)})}
 // the portable stairway stands on the apron by itself; the plane pulls up to it
 const stopPose=new THREE.Object3D();
 let apronStairs=null;
 function placeStopPose(){stopPose.position.set(stopX(),0,stopZ());stopPose.rotation.set(0,-Math.PI/2,0);stopPose.updateMatrixWorld(true)}
 const STAIRS_AT=new THREE.Vector3(3.95,1.72,DOORZ);
 const FOOT=()=>{placeStopPose();return stopPose.localToWorld(new THREE.Vector3(6.6,0,DOORZ))};
 loader.loadAsync(ASSET('boarding-stairs-v2.glb')).then(g=>{const st=g.scene;st.traverse(o=>{if(o.isMesh){o.geometry.computeVertexNormals();o.material=new THREE.MeshStandardMaterial({color:0xb0b5b9,metalness:.45,roughness:.45});o.castShadow=true;o.receiveShadow=true}});
  const h=new THREE.Group();h.name='Apron airstairs (Challenger 350)';st.rotation.y=Math.PI;st.scale.setScalar(2.45);h.add(st);scene.add(h);apronStairs=h;parkStairs(0)}).catch(e=>console.warn('stairs',e));
 function parkStairs(out){if(!apronStairs)return;placeStopPose();const p=stopPose.localToWorld(STAIRS_AT.clone().add(new THREE.Vector3(out,0,0)));apronStairs.position.set(p.x,p.y-1.72,p.z);apronStairs.quaternion.copy(stopPose.quaternion);apronStairs.position.y=0;apronStairs.children[0].position.y=1.72;apronStairs.updateMatrixWorld(true)}
 // bones: aim a bone so its child lies along a world direction
 const _a=new THREE.Vector3(),_b=new THREE.Vector3(),_q=new THREE.Quaternion(),_q2=new THREE.Quaternion(),_q3=new THREE.Quaternion();
 function aim(bone,child,dir){if(!bone||!child||!bone.parent)return;bone.updateWorldMatrix(true,true);const cur=child.getWorldPosition(_a).sub(bone.getWorldPosition(_b));if(cur.lengthSq()<1e-10)return;cur.normalize();_q.setFromUnitVectors(cur,dir.clone().normalize());bone.getWorldQuaternion(_q2);bone.parent.getWorldQuaternion(_q3);bone.quaternion.copy(_q3.invert().multiply(_q.multiply(_q2)));bone.updateWorldMatrix(false,true)}
 function boneMap(root){const m={};root.traverse(o=>{if(o.isBone)m[o.name.toLowerCase().replace(/^mixamorig:?/,'').replace(/^bip01_?/,'')]=o});const f=(...res)=>{for(const re of res)for(const k in m)if(re.test(k))return m[k];return null};
  const side=(s,S)=>({thigh:f(new RegExp('^'+s+'_thigh$'),new RegExp('^'+S+'upleg$'),new RegExp('^thigh_'+s+'$')),calf:f(new RegExp('^'+s+'_calf$'),new RegExp('^'+S+'leg$'),new RegExp('^calf_'+s+'$')),foot:f(new RegExp('^'+s+'_foot$'),new RegExp('^'+S+'foot$'),new RegExp('^foot_'+s+'$')),toe:f(new RegExp('^'+s+'_toe0$'),new RegExp('^'+S+'toebase$'),new RegExp('^ball_'+s+'$')),
   upper:f(new RegExp('^'+s+'_upperarm$'),new RegExp('^'+S+'arm$'),new RegExp('^upperarm_'+s+'$')),fore:f(new RegExp('^'+s+'_forearm$'),new RegExp('^'+S+'forearm$'),new RegExp('^lowerarm_'+s+'$')),hand:f(new RegExp('^'+s+'_hand$'),new RegExp('^'+S+'hand$'),new RegExp('^hand_'+s+'$'))});
  return {pelvis:f(/^pelvis$/,/^hips$/,/pelvis|hips/),L:side('l','left'),R:side('r','right')}}
 // sat properly: hips on the cushion, thighs along the seat, shins down, feet flat, hands on the thighs
 function seatPose(root,B,seat,fwd,up){
  if(!B?.pelvis)return;root.updateWorldMatrix(true,true);
  const want=seat.clone().addScaledVector(up,.07+.09).addScaledVector(fwd,-.07),pel=B.pelvis.getWorldPosition(new THREE.Vector3());
  const d=want.sub(pel);if(root.parent){const a=root.parent.worldToLocal(root.getWorldPosition(new THREE.Vector3()).add(d));root.position.copy(a)}else root.position.add(d);root.updateWorldMatrix(true,true);
  const down=up.clone().negate();
  for(const k of['L','R']){const b=B[k];if(!b.thigh||!b.calf||!b.foot)continue;
   aim(b.thigh,b.calf,fwd.clone().addScaledVector(up,-.12));
   aim(b.calf,b.foot,down.clone().addScaledVector(fwd,.1));
   if(b.toe)aim(b.foot,b.toe,fwd.clone().addScaledVector(down,.12));
   if(b.upper&&b.fore&&b.hand){aim(b.upper,b.fore,down.clone().addScaledVector(fwd,.55));const hip=b.thigh.getWorldPosition(new THREE.Vector3()),kn=b.calf.getWorldPosition(new THREE.Vector3());const out=b.upper.getWorldPosition(new THREE.Vector3()).sub(B.pelvis.getWorldPosition(new THREE.Vector3()));out.addScaledVector(up,-out.dot(up)).addScaledVector(fwd,-out.dot(fwd));const t=hip.lerp(kn,.78).addScaledVector(up,.1).addScaledVector(out.normalize(),.035);aim(b.fore,b.hand,t.sub(b.fore.getWorldPosition(new THREE.Vector3())))}}
 }
 // The instructor model is one solid scan (no skeleton). Give it one: copy the skin weights from a game
 // character posed the same way (arms down), so the owner's model itself can sit in a seat.
 function rigStatue(statue,refRoot){
  const ref=skClone(refRoot);ref.position.set(0,0,0);ref.quaternion.identity();ref.scale.set(1,1,1);
  let body=null;ref.traverse(o=>{if(o.isSkinnedMesh&&o.name==='Body')body=o});
  if(!body)return null;
  const G=new THREE.Group();G.add(ref);ref.traverse(o=>{if(o.isMesh)o.visible=false});
  for(const o of[...ref.children])if(!o.isBone&&!o.getObjectByProperty('isBone',true)&&!o.isSkinnedMesh)ref.remove(o);
  ref.updateMatrixWorld(true);
  /* the character file's own default (standing) pose */
  const B=boneMap(ref);
  // arms down at the sides, like the scan
  for(const k of['L','R']){const b=B[k];if(b.upper&&b.fore){const sh=b.upper.getWorldPosition(new THREE.Vector3());const sx=Math.sign(sh.x)||1;aim(b.upper,b.fore,new THREE.Vector3(sx*.16,-1,0));if(b.hand)aim(b.fore,b.hand,new THREE.Vector3(sx*.1,-1,.06))}}
  ref.updateMatrixWorld(true);
  // size and stand it where the scan stands
  const n=body.geometry.attributes.position.count,P=new Float32Array(n*3),v=new THREE.Vector3();let mnY=1e9,mxY=-1e9,cx=0,cz=0;
  for(let i=0;i<n;i++){body.getVertexPosition(i,v);v.applyMatrix4(body.matrixWorld);P[i*3]=v.x;P[i*3+1]=v.y;P[i*3+2]=v.z;mnY=Math.min(mnY,v.y);mxY=Math.max(mxY,v.y);cx+=v.x;cz+=v.z}
  cx/=n;cz/=n;
  statue.updateMatrixWorld(true);const sb=new THREE.Box3().setFromObject(statue),sH=sb.max.y-sb.min.y,sc=sH/(mxY-mnY);
  const ox=(sb.min.x+sb.max.x)/2,oz=(sb.min.z+sb.max.z)/2;
  for(let i=0;i<n;i++){P[i*3]=(P[i*3]-cx)*sc+ox;P[i*3+1]=(P[i*3+1]-mnY)*sc+sb.min.y;P[i*3+2]=(P[i*3+2]-cz)*sc+oz}
  ref.scale.setScalar(sc);ref.position.set(ox-cx*sc,sb.min.y-mnY*sc,oz-cz*sc);ref.updateMatrixWorld(true);
  // nearest game-character vertex for every scan vertex
  const cell=.04,grid=new Map(),key=(a,b,c)=>a+','+b+','+c;
  for(let i=0;i<n;i++){const k=key(Math.floor(P[i*3]/cell),Math.floor(P[i*3+1]/cell),Math.floor(P[i*3+2]/cell));let L=grid.get(k);if(!L)grid.set(k,L=[]);L.push(i)}
  const si=body.geometry.attributes.skinIndex,sw=body.geometry.attributes.skinWeight;
  statue.traverse(o=>{if(!o.isMesh||o.isSkinnedMesh)return;
   const g=o.geometry.clone(),pa=g.attributes.position,m=pa.count,I=new Uint16Array(m*4),W=new Float32Array(m*4),w=new THREE.Vector3();
   for(let j=0;j<m;j++){w.fromBufferAttribute(pa,j).applyMatrix4(o.matrixWorld);const gx=Math.floor(w.x/cell),gy=Math.floor(w.y/cell),gz=Math.floor(w.z/cell);let best=-1,bd=1e9;
    for(let r=1;r<6&&best<0;r++){for(let a=-r;a<=r;a++)for(let b=-r;b<=r;b++)for(let c=-r;c<=r;c++){const L=grid.get(key(gx+a,gy+b,gz+c));if(!L)continue;for(const i of L){const dd=(P[i*3]-w.x)**2+(P[i*3+1]-w.y)**2+(P[i*3+2]-w.z)**2;if(dd<bd){bd=dd;best=i}}}}
    if(best<0)best=0;I[j*4]=si.getX(best);I[j*4+1]=si.getY(best);I[j*4+2]=si.getZ(best);I[j*4+3]=si.getW(best);W[j*4]=sw.getX(best);W[j*4+1]=sw.getY(best);W[j*4+2]=sw.getZ(best);W[j*4+3]=sw.getW(best)}
   g.setAttribute('skinIndex',new THREE.Uint16BufferAttribute(I,4));g.setAttribute('skinWeight',new THREE.Float32BufferAttribute(W,4));
   const sm=new THREE.SkinnedMesh(g,o.material);sm.name='Instructor (rigged scan)';sm.castShadow=true;sm.frustumCulled=false;
   o.matrixWorld.decompose(sm.position,sm.quaternion,sm.scale);G.add(sm);G.updateMatrixWorld(true);
   const sk=new THREE.Skeleton(body.skeleton.bones);sk.calculateInverses();sm.bind(sk,sm.matrixWorld)});
  G.userData.bones=B;return G;
 }
 const refChar=loader.loadAsync(ASSET('zerconda-male-v2.glb')).then(g=>g.scene).catch(e=>{console.warn('ref character',e);return null});
 const steerMouse={on:false,x:0};
 addEventListener('pointerdown',e=>{if(stage?.name!=='canopy'||e.target?.closest?.('button,select,input,[role=dialog]'))return;steerMouse.on=true;steerMouse.x=e.clientX/innerWidth*2-1});
 addEventListener('pointermove',e=>{if(steerMouse.on)steerMouse.x=e.clientX/innerWidth*2-1});
 addEventListener('pointerup',()=>{steerMouse.on=false});
 const pitchKeys={u:false,d:false};
 addEventListener('keydown',e=>{if(e.code==='ArrowUp'||e.code==='KeyW')pitchKeys.u=true;if(e.code==='ArrowDown'||e.code==='KeyS')pitchKeys.d=true});
 addEventListener('keyup',e=>{if(e.code==='ArrowUp'||e.code==='KeyW')pitchKeys.u=false;if(e.code==='ArrowDown'||e.code==='KeyS')pitchKeys.d=false});
 /* ---------- buttons (nearby action panel) ---------- */
 const mkButton=(id,label,onClick,when)=>{
  const b=document.createElement('button');b.textContent=label;b.style.display='none';document.body.append(b);b.onclick=onClick;
  register?.(b,{id,label,priority:160,when,target:()=>{const p=getPlayer();return{x:p.x,y:1.5,z:p.z}}});
  return b;
 };
 let stage=null;
 /* owner: you can only jump while the plane is over town, inside the walls */const overTown=()=>{const q=stage?.plane;return!!q&&q.x>-700&&q.x<598&&q.z>-1380&&q.z<230};
 mkButton('skydive-jump','Jump',()=>{if(stage?.name==='cruise'&&stage.ready&&overTown())beginFall()},()=>stage?.name==='cruise'&&stage.ready&&overTown());
 mkButton('skydive-skip-top','Skip to top',()=>{/* owner: straight to jump altitude, on the circuit over town, green light on */if(!stage||!['seat','taxi','roll','climb'].includes(stage.name))return;const ox=LAND.x-40,oz=LAND.z-160+620;stage.name='cruise';stage.t=3;stage.ready=true;stage.climbSpeed=62;stage.heading=-Math.PI/2;stage.plane={x:ox,z:oz,y:CRUISE,yaw:-Math.PI/2,pitch:0,roll:0};placeCraft(stage.plane);onMessage('Jump altitude · Green light · Jump when you are ready')},()=>!!stage&&['seat','taxi','roll','climb'].includes(stage.name));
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
 const steerInput=()=>{let v=(steerKeys.r?1:0)-(steerKeys.l?1:0);if(!v&&typeof steerMouse!=='undefined'&&steerMouse.on&&Math.abs(steerMouse.x)>.12)v=Math.max(-1,Math.min(1,steerMouse.x*1.6));try{for(const g of navigator.getGamepads?.()||[]){if(g&&Math.abs(g.axes[0])>.2)v=g.axes[0]}}catch{}return Math.max(-1,Math.min(1,v))};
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
  g.traverse(o=>{if(o.isLight)o.visible=true;if(o.name==='Open passenger doorway and grounded airstairs')o.visible=false});
  addJet(g);
  const cab=g.getObjectByName('Executive jet cabin (inside view)')||g;
  /* owner: more seats at the back of the cabin and a solid back wall */
  {const seats=[];cab.traverse(o=>{if(o.name==='Cream quilted executive passenger seat')seats.push(o)});const last=seats.filter(o=>Math.abs(o.position.z-(-5.4))<.05);
   for(const dz of[-1.5])for(const o of last){const c=o.clone(true);c.position.z+=dz;o.parent.add(c)}
   {/* the cabin's cross-section (same ellipse the cabin walls follow), closed off behind the last row */let mat=null;cab.traverse(o=>{if(!mat&&o.isMesh&&/bulkhead/i.test(o.name+(o.parent?.name||''))&&o.material&&!Array.isArray(o.material))mat=o.material});
    const sh=new THREE.Shape();sh.absellipse(0,3,1.66,1.52,0,Math.PI*2,false);const geo=new THREE.ShapeGeometry(sh,48);const wall=new THREE.Mesh(geo,(mat||new THREE.MeshStandardMaterial({color:0xe9e3d8,roughness:.8})).clone());wall.material.side=THREE.DoubleSide;wall.name='Rear cabin wall';wall.position.z=-7.55;wall.receiveShadow=true;
    const floorY=1.735;const clip=new THREE.Plane(new THREE.Vector3(0,1,0),-floorY);wall.material.clippingPlanes=null;
    {const pos=geo.attributes.position;for(let i=0;i<pos.count;i++)if(pos.getY(i)<floorY)pos.setY(i,floorY);pos.needsUpdate=true;geo.computeVertexNormals()}
    cab.add(wall);g.userData.rearWall=wall}}
  Promise.all([load('pilot','skydive-pilot-v1.glb',1.86),refChar]).then(([h,ref])=>{if(!ref)return;const G=rigStatue(h,ref);if(G){G.name='Skydive instructor';cab.add(G);g.userData.instr=G}}).catch(e=>console.warn('instructor',e));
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
 const stopX=()=>BOARD.x+DOORZ, stopZ=()=>BOARD.z-(J()+1.6);
 function begin(){
  const p=getPlayer();if(stage||!p)return false;
  stop();
  craft=makeCraft();
  if(!craft){onMessage('No plane is available right now.');return false}
  if(plane?.group)plane.group.visible=false;
  const taxiIn=curve([[plane.x,plane.z],[plane.x+4,plane.z-9],[plane.x+20,-389],[-30,-389],[-18,-381],[-20,stopZ()-.5],[-32,stopZ()],[stopX(),stopZ()]]);
  parkStairs(0);const F0=FOOT();
  const walk=bfsPath({x:p.x,z:p.z},{x:F0.x,z:F0.z});
  stage={name:'walk',t:0,walk,walkLen:polyLen(walk),walked:0,taxi:taxiIn,taxiLen:taxiIn.getLength(),taxied:0,plane:{x:plane.x,z:plane.z,yaw:0,y:0,pitch:0,roll:0},avatar:{x:p.x,z:p.z,y:0,yaw:0}};
  wearPack();
  onMessage('Scenic skydive · Head out to the apron · Your plane is taxiing up');
  return true;
 }
 function wearPack(){/* the canopy is fetched now, so it is already there the moment it opens (also on Skip to landing) */load('chute','skydive-parachute-v1.glb',5.4).catch(()=>{});load('pack','skydive-backpack-v1.glb',.62).then(h=>{if(!stage)return;pack=h.clone(true);pack.name='Skydive backpack (parachute)';stage.packPending=pack}).catch(e=>console.warn('backpack',e))}
 function beginFall(){
  const door=local(1.7,FLOOR()+1.0,DOORZ);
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
  debugBoard(){if(stage?.name!=='walk')return false;stage.taxied=stage.taxiLen;const q=stage.taxi.getPointAt(1),tg=stage.taxi.getTangentAt(1);stage.plane={x:q.x,z:q.z,y:0,yaw:Math.atan2(tg.x,tg.z),pitch:0,roll:0};placeCraft(stage.plane);const p=getPlayer(),F=FOOT();p.x=F.x;p.z=F.z;return true},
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
    {const parked=(S.name==='walk'&&S.taxied>=S.taxiLen)||S.name==='board'||(S.name==='seat'&&S.t<4);S.doorOpen=Math.max(0,Math.min(1,(S.doorOpen||0)+(parked?dt*.5:-dt*.6)));const dr=craft.userData.door;if(dr)dr.rotation.y=-2.75*(S.doorOpen*S.doorOpen*(3-2*S.doorOpen))}
    {const w=craft.userData.wheels,lp=S.lastPos;if(w&&lp&&(S.plane.y||0)<.5){const dx=S.plane.x-lp.x,dz=S.plane.z-lp.z,d=dx*Math.sin(S.plane.yaw)+dz*Math.cos(S.plane.yaw);for(const wh of w)wh.rotation.z+=d/((wh.name==='wheel_nose'?.024:.031)*14)}S.lastPos={x:S.plane.x,z:S.plane.z}}
   }
   // ---- passenger ----
   if(S.name==='walk'){
    /* owner: the player walks out to the plane on their own; boarding starts at the airstairs */globalThis.zSkyAnim=null;S.avatar={x:p.x,z:p.z,y:0,yaw:0};
    if(S.taxied>=S.taxiLen&&!S.toldStairs){S.toldStairs=1;onMessage('Your plane is ready · Walk to the airstairs')}
    const F=FOOT();if(S.taxied>=S.taxiLen&&(S.doorOpen||0)>.95&&Math.hypot(p.x-F.x,p.z-F.z)<2.6){S.name='board';S.t=0;
     const base=local(6.6,0,DOORZ),top=local(1.2,FLOOR(),DOORZ);S.board=[{x:p.x,z:p.z,y:0},{x:base.x,z:base.z,y:0},{x:top.x,z:top.z,y:FLOOR()}];S.boardLen=polyLen(S.board);S.boarded=0;onMessage('Board the plane')}
   }else if(S.name==='board'){
    S.boarded=Math.min(S.boardLen,S.boarded+dt*1.3);const w=along(S.board,S.boarded);
    const l1=Math.hypot(S.board[1].x-S.board[0].x,S.board[1].z-S.board[0].z),y=S.boarded<=l1?0:FLOOR()*(S.boarded-l1)/Math.max(.01,S.boardLen-l1);
    S.avatar={x:w.x,z:w.z,y,yaw:w.yaw};globalThis.zSkyAnim={speed:1.3};p.x=w.x;p.z=w.z;
    if(S.boarded>=S.boardLen){S.name='seat';S.t=0;onMessage('Take your seat · The pilot is starting up')}
   }else if(S.name==='seat'){
    globalThis.zSkyAnim={speed:0,seated:true};
    S.stairsOut=Math.min(12,(S.stairsOut||0)+(S.t>3?dt*2.4:0));parkStairs(S.stairsOut);
    if(S.t>22&&(S.stairsOut||0)>=12){S.name='taxi';S.t=0;S.taxi=curve([[S.plane.x,S.plane.z],[S.plane.x-25,S.plane.z-2],[-95,-385],[-112,-405],[-160,-405],[RUNWAY_START+8,-405],[RUNWAY_START-6,-420],[RUNWAY_START-2,RUNWAY_Z-6],[RUNWAY_START+12,RUNWAY_Z]]);S.taxiLen=S.taxi.getLength();S.taxied=0;onMessage('Taxiing to runway 09')}
   }else if(S.name==='taxi'||S.name==='roll'||S.name==='climb'||S.name==='cruise'){
    globalThis.zSkyAnim={speed:0,seated:true};const s=local(.98,FLOOR()-.35,3.6);p.x=s.x;p.z=s.z;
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
    const st=steerInput();if((st||pitchKeys.u||pitchKeys.d)&&!S.manual){S.manual=1;S.finalApp=0;onMessage('Steering · ← → or hold the mouse left / right to turn · ↑ faster · ↓ slow down')}
    if(!S.canopyHint){S.canopyHint=1;onMessage('Parachute open · Steer with ← → (or A / D), or hold the mouse on the left / right of the screen')}
    if(S.manual&&S.pos.y<70&&!S.finalSaid){S.finalSaid=1;onMessage('Final approach · Keep steering for the open field')}/* owner: never come down into buildings - the last 70 m always glide in to the clear landing field */
    if(S.manual){/* player-steered glide: turn with left/right, always gliding forward */if(S.yaw===undefined)S.yaw=0;S.yaw-=st*.75*dt;{/* stay within reach of the landing field: past 220 m the canopy turns you back */const ddx=LAND.x-S.pos.x,ddz=LAND.z-S.pos.z;if(Math.hypot(ddx,ddz)>220){let dy=Math.atan2(ddx,ddz)-S.yaw;dy=Math.atan2(Math.sin(dy),Math.cos(dy));S.yaw+=Math.sign(dy)*Math.min(Math.abs(dy),.9*dt)}}S.bank=(S.bank||0)+(st*.35-(S.bank||0))*Math.min(1,dt*3);const sp=S.pos.y>1?11*(pitchKeys.u?1.45:pitchKeys.d?.6:1):2;S.pos.x+=Math.sin(S.yaw)*sp*dt;S.pos.z+=Math.cos(S.yaw)*sp*dt;S.pos.y=Math.max(0,S.pos.y-(S.pos.y>8?8.5:2.4)*dt)}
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
    const s=local(.98,FLOOR()-.35,3.6);avatar.position.copy(s);SEATQ.setFromAxisAngle(v3.set(0,1,0),globalThis.zSeatYaw??0);avatar.quaternion.copy(craft.getWorldQuaternion(tmpQ)).multiply(SEATQ);
    /* owner: you stay in the cabin watching out of the windows while the plane taxis, takes off and climbs out */
    const inside=S.name==='seat'||S.name==='taxi'||S.name==='roll'||(S.name==='climb'&&S.t<14);
    avatar.visible=inside;
    {const cq=craft.getWorldQuaternion(tmpQ),fw=new THREE.Vector3(0,0,1).applyQuaternion(cq),upv=new THREE.Vector3(0,1,0).applyQuaternion(cq);avatar.updateMatrixWorld(true);
     if(!avatar.userData.zSkyB||!avatar.userData.zSkyB.pelvis?.parent){avatar.userData.zSkyB=boneMap(avatar)}
     seatPose(avatar,avatar.userData.zSkyB,local(.98,2.2,3.6),fw,upv);
        const I=craft.userData.instr;if(I?.userData.bones){I.position.set(0,0,0);I.quaternion.identity();I.updateMatrixWorld(true);seatPose(I,I.userData.bones,local(-.98,2.2,3.6),fw,upv)}}
    // chase camera off the right wing
    {const ci=craft.getObjectByName('Executive jet cabin (inside view)'),ex=craft.userData.jet;if(ci)ci.visible=inside;if(ex)ex.visible=!inside}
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
