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
 let jetSrc=null;const jetReady=loader.loadAsync(ASSET('challenger-350-v11.glb')).then(g=>{g.scene.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;const m=o.material;if(!m.userData.zIn){m.userData.zIn=1;if(m.map)m.map.anisotropy=16;m.roughness=.7;m.metalness=0;/* owner: no glints/sparkle on the paint *//* owner: sharp up close and at angles */m.side=THREE.DoubleSide;m.onBeforeCompile=sh=>{sh.fragmentShader=sh.fragmentShader.replace('#include <map_fragment>','#ifdef USE_MAP\n vec4 sampledDiffuseColor = texture2D( map, vMapUv, -1.5 );\n diffuseColor *= sampledDiffuseColor;\n#endif\n if(!gl_FrontFacing) diffuseColor.rgb*=.92;/* owner: inside of the open doorway matches the plane, no black box; sharper texture levels so white paint never bleeds into the black paint at a distance */')};m.customProgramCacheKey=()=>'zJetInside3';m.needsUpdate=true}}});jetSrc=g.scene;return g.scene}).catch(e=>{console.warn('jet',e);return null});
 /* owner: you can't walk through the airstairs or the jet parked at them */
 const jetGrid=new Set(),stairGrid=new Set(),JC=.25,SC=.2,_bl=new THREE.Vector3(),_bm=new THREE.Matrix4();let stairInv=null,jetInv=null,invAt=0;
 function markGrid(root,M,grid,cell,maxY,skip){root.updateMatrixWorld(true);const v=new THREE.Vector3(),W=new THREE.Matrix4();root.traverse(o=>{if(!o.isMesh||!o.geometry?.attributes?.position||(skip&&skip(o)))return;W.multiplyMatrices(M,o.matrixWorld);const pa=o.geometry.attributes.position,step=Math.max(1,Math.floor(pa.count/90000));for(let i=0;i<pa.count;i+=step){v.fromBufferAttribute(pa,i).applyMatrix4(W);if(v.y>maxY||v.y<-.5)continue;const cx=Math.floor(v.x/cell),cz=Math.floor(v.z/cell);for(let a=-1;a<=1;a++)for(let b=-1;b<=1;b++)grid.add((cx+a)+','+(cz+b))}})}
 function buildStairGrid(){if(!apronStairs)return;stairGrid.clear();const st=apronStairs.children[0];if(!st)return;st.updateMatrix();const M=st.matrix.clone();markGrid(st,new THREE.Matrix4().multiplyMatrices(M,st.matrixWorld.clone().invert()),stairGrid,SC,2.4)}
 jetReady.then(src=>{if(!src)return;const M=new THREE.Matrix4().compose(new THREE.Vector3(0,4.15,-2.5),new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),Math.PI/2),new THREE.Vector3(14,14,14));markGrid(src,M,jetGrid,JC,2.0,o=>o.name==='door')});
 globalThis.zSkyBlocks=(x,z)=>{try{const now=performance.now();if(now-invAt>40){invAt=now;stairInv=apronStairs&&apronStairs.visible&&apronStairs.parent?(apronStairs.updateMatrixWorld(true),_bm.copy(apronStairs.matrixWorld).invert().clone()):null;jetInv=craft&&craft.visible&&stage&&stage.name==='walk'&&(craft.position.y||0)<1.5?(craft.updateMatrixWorld(true),new THREE.Matrix4().copy(craft.matrixWorld).invert()):null}
  if(stairInv&&stairGrid.size){_bl.set(x,0,z).applyMatrix4(stairInv);if(stairGrid.has(Math.floor(_bl.x/SC)+','+Math.floor(_bl.z/SC)))return true}
  if(jetInv&&jetGrid.size){_bl.set(x,0,z).applyMatrix4(jetInv);if(jetGrid.has(Math.floor(_bl.x/JC)+','+Math.floor(_bl.z/JC)))return true}}catch(e){}return false};
 function addJet(g){return jetReady.then(src=>{if(!src||!g.parent)return;g.traverse(o=>{if(o!==g&&(o.name==='Challenger 350'||/challenger-350/.test(o.name))){o.visible=false;o.name='Challenger 350 (parked copy)'}});const j=src.clone(true);j.name='Challenger 350 (skydive)';g.userData.jet=j;j.position.set(0,4.15,-2.5);j.rotation.y=Math.PI/2;j.scale.setScalar(14);g.add(j);g.userData.door=j.getObjectByName('door');/* owner: the door is cut cleanly from the plane, with its own edge and frame - it fits the opening exactly */{/* the open doorway shows the dark cabin behind it *//* owner: no box in the doorway */}g.userData.wheels=['wheel_nose','wheel_main_l','wheel_main_r'].map(n=>j.getObjectByName(n)).filter(Boolean)})}
 // the portable stairway stands on the apron by itself; the plane pulls up to it
 const stopPose=new THREE.Object3D();
 let apronStairs=null;
 function placeStopPose(){stopPose.position.set(stopX(),0,stopZ());stopPose.rotation.set(0,-Math.PI/2,0);stopPose.updateMatrixWorld(true)}
 const STAIRS_AT=new THREE.Vector3(3.5,1.72,DOORZ);/* owner: stairway right up against the plane */
 const FOOT=()=>{placeStopPose();return stopPose.localToWorld(new THREE.Vector3(6.15,0,DOORZ))};
 loader.loadAsync(ASSET('boarding-stairs-v2.glb')).then(g=>{const st=g.scene;st.traverse(o=>{if(o.isMesh){o.geometry.computeVertexNormals();o.material=new THREE.MeshStandardMaterial({color:0xb0b5b9,metalness:.45,roughness:.45});o.castShadow=true;o.receiveShadow=true}});
  const h=new THREE.Group();h.name='Apron airstairs (Challenger 350)';h.userData.distanceManaged=true;st.rotation.y=Math.PI;st.scale.setScalar(2.45);h.add(st);scene.add(h);apronStairs=h;parkStairs(0);try{buildStairGrid()}catch(e){console.warn('stair grid',e)}}).catch(e=>console.warn('stairs',e));
 function parkStairs(out){if(!apronStairs)return;apronStairs.visible=true;placeStopPose();const p=stopPose.localToWorld(STAIRS_AT.clone().add(new THREE.Vector3(out,0,0)));apronStairs.position.set(p.x,p.y-1.72,p.z);apronStairs.quaternion.copy(stopPose.quaternion);apronStairs.position.y=0;apronStairs.children[0].position.y=1.63;/* owner: casters on the ground */apronStairs.updateMatrixWorld(true)}
 // bones: aim a bone so its child lies along a world direction
 const _a=new THREE.Vector3(),_b=new THREE.Vector3(),_q=new THREE.Quaternion(),_q2=new THREE.Quaternion(),_q3=new THREE.Quaternion();
 function aim(bone,child,dir){if(!bone||!child||!bone.parent)return;bone.updateWorldMatrix(true,true);const cur=child.getWorldPosition(_a).sub(bone.getWorldPosition(_b));if(cur.lengthSq()<1e-10)return;cur.normalize();_q.setFromUnitVectors(cur,dir.clone().normalize());bone.getWorldQuaternion(_q2);bone.parent.getWorldQuaternion(_q3);bone.quaternion.copy(_q3.invert().multiply(_q.multiply(_q2)));bone.updateWorldMatrix(false,true)}
 const SEATX=.74;/* owner: the cabin seats sit in from the curved wall, so feet rest on the flat floor */
 function boneMap(root){const m={};root.traverse(o=>{if(o.isBone)m[o.name.toLowerCase().replace(/^mixamorig:?/,'').replace(/^bip01_?/,'')]=o});const f=(...res)=>{for(const re of res)for(const k in m)if(re.test(k))return m[k];return null};
  const side=(s,S)=>({thigh:f(new RegExp('^'+s+'_thigh$'),new RegExp('^'+S+'upleg$'),new RegExp('^thigh_'+s+'$')),calf:f(new RegExp('^'+s+'_calf$'),new RegExp('^'+S+'leg$'),new RegExp('^calf_'+s+'$')),foot:f(new RegExp('^'+s+'_foot$'),new RegExp('^'+S+'foot$'),new RegExp('^foot_'+s+'$')),toe:f(new RegExp('^'+s+'_toe0$'),new RegExp('^'+S+'toebase$'),new RegExp('^ball_'+s+'$')),
   upper:f(new RegExp('^'+s+'_upperarm$'),new RegExp('^'+S+'arm$'),new RegExp('^upperarm_'+s+'$')),fore:f(new RegExp('^'+s+'_forearm$'),new RegExp('^'+S+'forearm$'),new RegExp('^lowerarm_'+s+'$')),hand:f(new RegExp('^'+s+'_hand$'),new RegExp('^'+S+'hand$'),new RegExp('^hand_'+s+'$'))});
  return {pelvis:f(/^pelvis$/,/^hips$/,/pelvis|hips/),spine1:f(/^spine_01$/,/^spine$/,/^spine1$/),spine2:f(/^spine_02$/,/^spine1$/,/^spine2$/),spine3:f(/^spine_03$/,/^spine2$/,/^chest$/),neck:f(/^neck$/,/^neck_01$/,/neck/),head:f(/^head$/,/head$/),jaw:f(/^zjaw$/),L:side('l','left'),R:side('r','right')}}
 // sat properly: hips on the cushion, thighs along the seat, shins down, feet flat, hands on the thighs
 let poseHook=null,restBones=null;
 function hangLegs(avatar){/* standing legs (not the seat pose) under the canopy and in free fall */
  const B=boneMap(avatar);avatar.updateMatrixWorld(true);const q=avatar.getWorldQuaternion(new THREE.Quaternion()),up=new THREE.Vector3(0,1,0).applyQuaternion(q),fwd=new THREE.Vector3(0,0,1).applyQuaternion(q),down=up.clone().negate();
  for(const k of['L','R']){const b=B[k];if(!b.thigh||!b.calf||!b.foot)continue;aim(b.thigh,b.calf,down.clone().addScaledVector(fwd,.12));aim(b.calf,b.foot,down.clone().addScaledVector(fwd,-.06));if(b.toe)aim(b.foot,b.toe,fwd.clone().addScaledVector(down,.5))}
  if(B.spine1&&B.spine3)aim(B.spine1,B.spine3,up)}
 // owner: free fall is belly to earth in the skydiver's "box": back arched, head up, arms out with elbows bent and hands by the head, knees bent with the shins raised
 function fallPose(avatar,t){
  const B=boneMap(avatar);if(!B.pelvis||!B.neck)return;avatar.updateMatrixWorld(true);const q=avatar.getWorldQuaternion(new THREE.Quaternion()),up=new THREE.Vector3(0,1,0).applyQuaternion(q),fwd=new THREE.Vector3(0,0,1).applyQuaternion(q),back=fwd.clone().negate();
  const w=Math.sin(t*7.3)*.04,w2=Math.sin(t*5.1+1)*.05;/* the wind ruffles the limbs a little */
  if(B.spine1&&B.spine3)aim(B.spine1,B.spine3,up.clone().addScaledVector(back,.22));
  if(B.neck&&B.head)aim(B.neck,B.head,up.clone().addScaledVector(back,.55));
  const nk=B.neck.getWorldPosition(new THREE.Vector3()),pv=B.pelvis.getWorldPosition(new THREE.Vector3());
  const flat=v=>v.addScaledVector(up,-v.dot(up)).addScaledVector(fwd,-v.dot(fwd)).normalize();
  for(const k of['L','R']){const b=B[k];
   if(b.upper&&b.fore&&b.hand){const out=flat(b.upper.getWorldPosition(new THREE.Vector3()).sub(nk));
    aim(b.upper,b.fore,out.clone().multiplyScalar(.9).addScaledVector(up,.28).addScaledVector(back,.12+w));
    aim(b.fore,b.hand,up.clone().multiplyScalar(.95).addScaledVector(out,.18).addScaledVector(back,.08));
    const tip=b.hand.children.find(c=>c.isBone);if(tip)aim(b.hand,tip,up.clone().addScaledVector(out,.1))}
   if(b.thigh&&b.calf&&b.foot){const out=flat(b.thigh.getWorldPosition(new THREE.Vector3()).sub(pv));
    aim(b.thigh,b.calf,up.clone().multiplyScalar(-.92).addScaledVector(out,.32).addScaledVector(back,.1));
    aim(b.calf,b.foot,back.clone().multiplyScalar(.78).addScaledVector(up,-.6).addScaledVector(out,.12+w2));
    if(b.toe)aim(b.foot,b.toe,up.clone().multiplyScalar(-.75).addScaledVector(back,.55))}}
 }
 // owner: under the canopy both hands are up on the steering toggles; the side you turn toward pulls down
 function canopyArms(avatar,pull){
  const B=boneMap(avatar);if(!B.L.upper||!B.R.upper||!B.neck)return null;avatar.updateMatrixWorld(true);
  const up=new THREE.Vector3(0,1,0).applyQuaternion(avatar.getWorldQuaternion(new THREE.Quaternion())),fwd=new THREE.Vector3(0,0,1).applyQuaternion(avatar.getWorldQuaternion(new THREE.Quaternion()));
  const hands={};
  for(const k of['L','R']){const b=B[k];if(!b.fore||!b.hand)continue;
   const Sh=b.upper.getWorldPosition(new THREE.Vector3()),E0=b.fore.getWorldPosition(new THREE.Vector3()),W0=b.hand.getWorldPosition(new THREE.Vector3());
   const la=Sh.distanceTo(E0),lb=E0.distanceTo(W0);const out=Sh.clone().sub(B.neck.getWorldPosition(new THREE.Vector3()));out.addScaledVector(up,-out.dot(up)).addScaledVector(fwd,-out.dot(fwd)).normalize();
   const p=Math.max(0,k==='R'?pull:-pull);// 0 = hands high, 1 = toggle pulled down to the shoulder
   const T=Sh.clone().addScaledVector(up,(la+lb)*(.86-.62*p)).addScaledVector(out,.08+.1*p).addScaledVector(fwd,.04+.1*p);
   const ST=T.clone().sub(Sh);let dd=Math.min(ST.length(),la+lb-1e-3);ST.normalize();
   const ca=Math.max(-1,Math.min(1,(la*la+dd*dd-lb*lb)/(2*la*dd))),sa=Math.sqrt(1-ca*ca);
   const bend=out.clone().addScaledVector(fwd,-.3);bend.addScaledVector(ST,-bend.dot(ST)).normalize();
   const El=Sh.clone().addScaledVector(ST,la*ca).addScaledVector(bend,la*sa);
   aim(b.upper,b.fore,El.clone().sub(Sh));aim(b.fore,b.hand,T.clone().sub(b.fore.getWorldPosition(new THREE.Vector3())));
   b.hand.updateWorldMatrix(true,false);hands[k]=b.hand.getWorldPosition(new THREE.Vector3())}
  return hands}
 /* loudness of the instructor's voice, 25 steps a second (0-9), for his lips */const DAVE_JAW="0000000000147998766898634777654578764200000000025788877665468885225666752377411245455677666545655578763101466666421354553237987656788631000000000000157887446788887665567886422467753443465554322577777788852366556655434567775200000000000000025888657622553357888877778876410026620258874100000000000002687536766547888741256777666778765554334554323798741000000000000001588877778752269962367666777545435788776666764356677422566656788642114666667776666665566665577774200000000000001378877741000000001368645436986310000000000000000";
 /* owner: the seated pose is rebuilt from the character's own rest skeleton every frame - nothing is added on top of last frame's pose, so heads, arms and backs never drift or twist over time */
 function bindBase(root){const m=new Map();root.traverse(o=>{if(!o.isSkinnedMesh||!o.skeleton)return;const sk=o.skeleton;sk.bones.forEach((b,i)=>{if(m.has(b))return;const pi=sk.bones.indexOf(b.parent);if(pi<0||!sk.boneInverses[i]||!sk.boneInverses[pi])return;const L=sk.boneInverses[pi].clone().multiply(sk.boneInverses[i].clone().invert()),q=new THREE.Quaternion();L.decompose(new THREE.Vector3(),q,new THREE.Vector3());m.set(b,q)})});return m}
 function seatPose(root,B,seat,fwd,up,floorY,life){
  if(!B?.pelvis)return;if(!root.userData.zSeatBase)root.userData.zSeatBase=bindBase(root);for(const[b,q]of root.userData.zSeatBase)b.quaternion.copy(q);root.updateWorldMatrix(true,true);
  const ST=globalThis.zSeatTune||{};const want=seat.clone().addScaledVector(fwd,ST.hipZ??.035),pel=B.pelvis.getWorldPosition(new THREE.Vector3());let lbE=.46;{const b=B.L;if(b?.calf&&b?.foot)lbE=b.calf.getWorldPosition(new THREE.Vector3()).distanceTo(b.foot.getWorldPosition(new THREE.Vector3()))}want.addScaledVector(up,floorY+(ST.hipY??.545)-want.dot(up));/* owner: hips on the cushion so the thighs lie flat on it *//* owner: down on the leather cushion (0.45 m) and back in the seat */
  const d=want.sub(pel);if(root.parent){const a=root.parent.worldToLocal(root.getWorldPosition(new THREE.Vector3()).add(d));root.position.copy(a)}else root.position.add(d);root.updateWorldMatrix(true,true);
  const down=up.clone().negate(),side=new THREE.Vector3().crossVectors(up,fwd).normalize();
  // upright back against the seat
  if(B.spine1&&B.spine3)aim(B.spine1,B.spine3,up.clone().addScaledVector(fwd,-(ST.lean??.30)));/* leaning back against the reclined seat back */if(B.neck&&B.head)aim(B.neck,B.head,up.clone().addScaledVector(fwd,ST.neck??.16));
  for(const k of['L','R']){const b=B[k];if(!b.thigh||!b.calf||!b.foot)continue;
   const H=b.thigh.getWorldPosition(new THREE.Vector3()),K0=b.calf.getWorldPosition(new THREE.Vector3()),F0=b.foot.getWorldPosition(new THREE.Vector3());
   const la=H.distanceTo(K0),lb=K0.distanceTo(F0);
   // owner: thighs flat along the cushion, knees just past its front edge, shins straight down, feet flat on the floor
   const lat=H.clone().sub(root.getWorldPosition(new THREE.Vector3())).dot(side);
   const rise=Math.max(-.12,Math.min(.12,(floorY+(ST.kneeY??.565))-H.dot(up)));
   const Kn=H.clone().addScaledVector(fwd,Math.sqrt(Math.max(0,la*la-rise*rise))).addScaledVector(up,rise).addScaledVector(side,lat*(ST.spread??.30));
   aim(b.thigh,b.calf,Kn.clone().sub(H));
   const kw=b.calf.getWorldPosition(new THREE.Vector3());const hgt=Math.max(.05,kw.dot(up)-(floorY+(ST.ankle??.09)));const T=kw.clone().addScaledVector(fwd,Math.sqrt(Math.max(0,lb*lb-hgt*hgt))+(ST.shinFwd??0)).addScaledVector(down,hgt);/* the foot lands flat on the floor */
   aim(b.calf,b.foot,T.clone().sub(kw));
   if(b.toe)aim(b.foot,b.toe,fwd.clone().addScaledVector(down,ST.toe??.12));
   if(b.upper&&b.fore&&b.hand){/* owner: like a real jumper - elbows bent down by the sides, hands holding the harness straps in front of the chest (never arms hanging straight) */
    const sh=b.upper.getWorldPosition(new THREE.Vector3()),ua=sh.distanceTo(b.fore.getWorldPosition(new THREE.Vector3())),fa=b.fore.getWorldPosition(new THREE.Vector3()).distanceTo(b.hand.getWorldPosition(new THREE.Vector3())),sgn=Math.sign(sh.clone().sub(seat).dot(side))||1;
    /* hands rest on the thighs near the hips when the arms reach; if not (short arms, long body) they hold the harness straps at the chest */
    const palmL=side.clone().multiplyScalar(-sgn).applyQuaternion(b.hand.getWorldQuaternion(new THREE.Quaternion()).invert());/* at rest the palm faces the body */
    const hp=b.thigh.getWorldPosition(new THREE.Vector3()),kp=b.calf.getWorldPosition(new THREE.Vector3());
    let hd=hp.clone().lerp(kp,ST.thighAt??.42).addScaledVector(up,ST.thighUp??.10).addScaledVector(side,-sgn*(ST.thighIn??.015));const onLap=true;{const dd=hd.clone().sub(sh);if(dd.length()>(ua+fa)*.93)hd=sh.clone().addScaledVector(dd.normalize(),(ua+fa)*.93)}
    {const d=hd.clone().sub(sh);let L=d.length();const dn=d.clone().normalize();L=Math.min(L,(ua+fa)*.999);const ca=Math.max(-1,Math.min(1,(ua*ua+L*L-fa*fa)/(2*ua*L))),sa=Math.sqrt(1-ca*ca);
     const pole=side.clone().multiplyScalar(sgn*(ST.poleOut??.3)).addScaledVector(down,ST.poleDown??.8).addScaledVector(fwd,-(ST.poleBack??.55));pole.addScaledVector(dn,-pole.dot(dn)).normalize();
     const el=sh.clone().addScaledVector(dn,ua*ca).addScaledVector(pole,ua*sa);/* elbow bends out and down toward the armrest */
     aim(b.upper,b.fore,el.clone().sub(sh));aim(b.fore,b.hand,hd.clone().sub(b.fore.getWorldPosition(new THREE.Vector3())))}
    {/* fingers lie forward over the thigh, palm down (thumb in, little finger out) */const fb=b.hand.children.filter(c=>c.isBone),nm=c=>c.name.toLowerCase(),mid=fb.find(c=>/middle/.test(nm(c)))||fb.find(c=>/index/.test(nm(c)))||fb.find(c=>!/thumb/.test(nm(c)))||fb[0];
     if(mid){aim(b.hand,mid,fwd.clone().addScaledVector(down,.5).addScaledVector(side,-sgn*.1));const ix=fb.find(c=>/index/.test(nm(c))),pk=fb.find(c=>/pinky|little/.test(nm(c)))||fb.find(c=>/ring/.test(nm(c)));
      if(ix&&pk){b.hand.updateWorldMatrix(true,true);const hw0=b.hand.getWorldPosition(new THREE.Vector3()),fd=mid.getWorldPosition(new THREE.Vector3()).sub(hw0).normalize(),ac=pk.getWorldPosition(new THREE.Vector3()).sub(ix.getWorldPosition(new THREE.Vector3()));ac.addScaledVector(fd,-ac.dot(fd)).normalize();const wt=side.clone().multiplyScalar(sgn);wt.addScaledVector(fd,-wt.dot(fd)).normalize();const ang=Math.atan2(new THREE.Vector3().crossVectors(ac,wt).dot(fd),ac.dot(wt));
       const hq=b.hand.getWorldQuaternion(new THREE.Quaternion()),pq=b.hand.parent.getWorldQuaternion(new THREE.Quaternion());b.hand.quaternion.copy(pq.invert().multiply(new THREE.Quaternion().setFromAxisAngle(fd,ang).multiply(hq)));b.hand.updateWorldMatrix(false,true)}
      else if(!fb.some(c=>/thumb/.test(nm(c)))){/* no finger bones to go by: turn the palm (as it faced the body at rest) down onto the thigh */b.hand.updateWorldMatrix(true,true);const hq=b.hand.getWorldQuaternion(new THREE.Quaternion()),fd=mid.getWorldPosition(new THREE.Vector3()).sub(b.hand.getWorldPosition(new THREE.Vector3())).normalize(),pn=palmL.clone().applyQuaternion(hq);pn.addScaledVector(fd,-pn.dot(fd)).normalize();const wt=down.clone();wt.addScaledVector(fd,-wt.dot(fd)).normalize();const ang=Math.atan2(new THREE.Vector3().crossVectors(pn,wt).dot(fd),pn.dot(wt));
       const pq=b.hand.parent.getWorldQuaternion(new THREE.Quaternion());b.hand.quaternion.copy(pq.invert().multiply(new THREE.Quaternion().setFromAxisAngle(fd,ang).multiply(hq)));b.hand.updateWorldMatrix(false,true)}}}}}
  // alive: breathing, and a casual look around (or at whoever is talking)
  if(life&&B.head&&B.neck){const t=life.t,lookAt=life.lookAt;let yaw=Math.sin(t*.31+life.seed)*.35+Math.sin(t*.83+life.seed*2)*.12,pitch=Math.sin(t*.47+life.seed)*.06;
   if(lookAt){const hp=B.head.getWorldPosition(new THREE.Vector3());const v=lookAt.clone().sub(hp);yaw=Math.atan2(v.dot(side),v.dot(fwd))*.8+Math.sin(t*1.3)*.05;pitch=Math.atan2(v.dot(up),Math.hypot(v.dot(side),v.dot(fwd)))*.6}
   pitch=Math.max(-.35,Math.min(.12,pitch+(life.pitchBias||0)));/* owner: heads stay level - never tipped back looking at the ceiling */yaw=Math.max(-1,Math.min(1,yaw));const dir=fwd.clone().multiplyScalar(Math.cos(yaw)).addScaledVector(side,Math.sin(yaw)).multiplyScalar(Math.cos(pitch)).addScaledVector(up,Math.sin(pitch));
   const n0=B.neck.getWorldPosition(new THREE.Vector3()),h0=B.head.getWorldPosition(new THREE.Vector3());const cur=h0.clone().sub(n0).normalize();
   // turn the head about the neck: keep the neck line, rotate the face toward dir
   const q=new THREE.Quaternion().setFromAxisAngle(up,yaw*.85).multiply(new THREE.Quaternion().setFromAxisAngle(side,-pitch));
   const pw=B.head.parent.getWorldQuaternion(new THREE.Quaternion()),hw=B.head.getWorldQuaternion(new THREE.Quaternion());
   if(!B.head.userData.zRest)B.head.userData.zRest=hw.clone().premultiply(root.getWorldQuaternion(new THREE.Quaternion()).invert());
   const rest=root.getWorldQuaternion(new THREE.Quaternion()).multiply(B.head.userData.zRest);
   B.head.quaternion.copy(pw.invert().multiply(q.multiply(rest)));B.head.updateWorldMatrix(false,true);
   if(B.spine2){const br=Math.sin(t*1.6+life.seed)*.012;B.spine2.rotateX(br)}
   if(B.jaw){/* owner: his lips move with the actual words - open on the sounds, closed in the pauses */const e=life.talking&&life.vt!=null?(+DAVE_JAW[Math.floor(life.vt*25)]||0)/9:0,tg=Math.pow(e,1.2)*.085;B.jaw.userData.a=(B.jaw.userData.a||0)+(tg-(B.jaw.userData.a||0))*.45;B.jaw.rotation.x=B.jaw.userData.a}}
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
  // a jaw: the chin and lower lip open and close while he talks
  {const head=B.head;if(head){const sb2=new THREE.Box3().setFromObject(statue);const top=sb2.max.y;const noseY=top-.135,mouthY=noseY-.05,chinY=noseY-.115;
    let fz=-1e9;statue.traverse(o=>{if(!o.isMesh)return;const pa=o.geometry.attributes.position,w=new THREE.Vector3();for(let i=0;i<pa.count;i+=3){w.fromBufferAttribute(pa,i).applyMatrix4(o.matrixWorld);if(Math.abs(w.y-noseY)<.02)fz=Math.max(fz,w.z)}});
    const jaw=new THREE.Bone();jaw.name='zJaw';head.add(jaw);const pivot=new THREE.Vector3(0,mouthY+.035,fz-.085);head.updateMatrixWorld(true);jaw.position.copy(head.worldToLocal(pivot.clone()));jaw.updateMatrixWorld(true);
    G.traverse(o=>{if(!o.isSkinnedMesh||!o.name.startsWith('Instructor'))return;const sk=o.skeleton;const bones=[...sk.bones,jaw];const hi=sk.bones.indexOf(head),ji=bones.length-1;
     const ns=new THREE.Skeleton(bones);ns.calculateInverses();const pa=o.geometry.attributes.position,si=o.geometry.attributes.skinIndex,sw=o.geometry.attributes.skinWeight,w=new THREE.Vector3();
     for(let i=0;i<pa.count;i++){w.fromBufferAttribute(pa,i).applyMatrix4(o.matrixWorld);if(w.z<fz-.07||Math.abs(w.x)>.06||w.y>mouthY-.004||w.y<chinY-.03)continue;const k=Math.min(1,(mouthY-.004-w.y)/.012)*Math.min(1,(w.z-(fz-.07))/.03);if(k<=0)continue;
      // move part of the head's weight to the jaw
      for(let c=0;c<4;c++){const idx=[si.getX(i),si.getY(i),si.getZ(i),si.getW(i)][c];if(idx===hi){const wt=[sw.getX(i),sw.getY(i),sw.getZ(i),sw.getW(i)];const mv=wt[c]*k;wt[c]-=mv;let slot=wt.findIndex(v=>v===0);if(slot<0){slot=wt.indexOf(Math.min(...wt));wt[c]+=wt[slot];}const ids=[si.getX(i),si.getY(i),si.getZ(i),si.getW(i)];ids[slot]=ji;wt[slot]=mv;si.setXYZW(i,...ids);sw.setXYZW(i,...wt)}}}
     si.needsUpdate=sw.needsUpdate=true;o.bind(ns,o.bindMatrix)});
    B.jaw=jaw}}
  G.traverse(o=>{if(o.isSkinnedMesh&&o.material){const ms=[o.material].flat();for(const m of ms){m.roughness=1;m.metalness=0;if('envMapIntensity' in m)m.envMapIntensity=.35;if('specularIntensity' in m)m.specularIntensity=.2;m.needsUpdate=true}}});
  G.userData.bones=B;return G;
 }
 const refChar=loader.loadAsync(ASSET('zerconda-male-v2.glb')).then(g=>g.scene).catch(e=>{console.warn('ref character',e);return null});
 /* owner: in the cabin you can look anywhere - drag, or the arrow keys */const cabinLook={yaw:0,pitch:0,drag:null};
 const inCabin=()=>!!stage&&['seat','taxi','roll','climb'].includes(stage.name);
 addEventListener('pointerdown',e=>{if(!inCabin()||e.target?.closest?.('button,select,input,[role=dialog]'))return;cabinLook.drag={x:e.clientX,y:e.clientY}});
 addEventListener('pointermove',e=>{if(!cabinLook.drag)return;cabinLook.yaw-=(e.clientX-cabinLook.drag.x)*.006;cabinLook.pitch=Math.max(-.6,Math.min(.6,cabinLook.pitch-(e.clientY-cabinLook.drag.y)*.004));cabinLook.drag={x:e.clientX,y:e.clientY}});
 addEventListener('pointerup',()=>{cabinLook.drag=null});
 addEventListener('keydown',e=>{if(!inCabin())return;if(e.code==='ArrowLeft')cabinLook.yaw+=.12;if(e.code==='ArrowRight')cabinLook.yaw-=.12;if(e.code==='ArrowUp')cabinLook.pitch=Math.min(.6,cabinLook.pitch+.08);if(e.code==='ArrowDown')cabinLook.pitch=Math.max(-.6,cabinLook.pitch-.08)});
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
 let craft=null,pilot=null,pack=null,chute=null,chuteSrc=null;
 /* owner: engine sound (turbofan start-up, then a steady roar) and the cabin take-off announcement */
 const SND='https://zerconda.github.io/zerconda-assets/world-v5-upgrade/assets/';
 const mk=(f,v,loop=false)=>{const a=new Audio(SND+f);a.preload='auto';a.loop=loop;a.volume=v;return a};
 let eStart=null,eLoop=null,ann=null,wind=null,eArrive=null;
 /* owner: steer the canopy left/right (A/D, arrow keys, or controller stick) */
 const steerKeys={l:false,r:false};
 addEventListener('keydown',e=>{if(e.code==='KeyA'||e.code==='ArrowLeft')steerKeys.l=true;if(e.code==='KeyD'||e.code==='ArrowRight')steerKeys.r=true});
 addEventListener('keyup',e=>{if(e.code==='KeyA'||e.code==='ArrowLeft')steerKeys.l=false;if(e.code==='KeyD'||e.code==='ArrowRight')steerKeys.r=false});
 const steerInput=()=>{let v=(steerKeys.r?1:0)-(steerKeys.l?1:0);if(!v&&typeof steerMouse!=='undefined'&&steerMouse.on&&Math.abs(steerMouse.x)>.12)v=Math.max(-1,Math.min(1,steerMouse.x*1.6));try{for(const g of navigator.getGamepads?.()||[]){if(g&&Math.abs(g.axes[0])>.2)v=g.axes[0]}}catch{}return Math.max(-1,Math.min(1,v))};
 const play=a=>{try{a.currentTime=0;a.play().catch(()=>{})}catch{}};
 function soundStop(){for(const a of[eStart,eLoop,ann,wind,eArrive])if(a){try{a.pause()}catch{}}}
 function soundUpdate(S,dt){
  if(!eStart){eStart=mk('skydive-engine-start-v2.mp3',.5);eLoop=mk('skydive-engine-loop-v2.mp3',0,true);ann=mk('skydive-takeoff-announce-v3.mp3',1)}
  const n=S.name;
  {/* owner: you hear the jet's engines as it pulls up to you, then idling while you board */if(!eArrive)eArrive=mk('jet-engine-outside-v1.mp3',0,true);
   const taxiIn=n==='walk'&&(S.taxied||0)<(S.taxiLen||1),idle=(n==='walk'&&!taxiIn)||n==='board'||(n==='seat'&&S.t<3);let wa=taxiIn?.7:idle?.35:0;/* owner: only loud when you are outside and close to the jet */if(wa>0&&n==='walk'){let near=1;try{const pp=globalThis.zercondaViewerPosition,px=S.plane?.x,pz=S.plane?.z;if(pp&&px!=null){const d=Math.hypot(pp.x-px,pp.z-pz);near=Math.max(0,Math.min(1,(110-d)/80))**1.6}if(globalThis.zercondaIsIndoors?.())near*=.06}catch{}wa*=near}
   if(wa>0&&eArrive.paused)play(eArrive);eArrive.volume=Math.max(0,Math.min(1,eArrive.volume+(wa-eArrive.volume)*Math.min(1,dt*1.5)));if(wa===0&&eArrive.volume<.02&&!eArrive.paused)eArrive.pause();
   try{eArrive.preservesPitch=false;eArrive.playbackRate+=((taxiIn?1.06:.94)-eArrive.playbackRate)*Math.min(1,dt)}catch{}}
  if(n==='seat'&&!S.talked){S.talked=1;if(!S.voice)S.voice=mk('skydive-instructor-v1.mp3',1);play(S.voice)}
  if(n==='seat'&&!S.engStarted&&S.t>2){S.engStarted=1;eStart.volume=.32;play(eStart)}
  const annOn=!!(ann&&!ann.paused&&!ann.ended);const want=(n==='seat'?(S.t>8?.4:0):n==='taxi'?.42:n==='roll'?.75:n==='climb'?.68:n==='cruise'?.5:0)*(annOn?.3:1);/* the engines drop while the captain speaks */
  const spun=S.engStarted&&(eStart.paused||eStart.ended||eStart.currentTime>15);/* the steady run picks up as the start-up spool finishes */if(want>0&&eLoop.paused&&spun)play(eLoop);try{eLoop.preservesPitch=false;const pr=n==='roll'?1.12:n==='climb'?1.08:1;eLoop.playbackRate+=(pr-eLoop.playbackRate)*Math.min(1,dt*.6)}catch{}
  eLoop.volume=Math.max(0,Math.min(1,eLoop.volume+(want-eLoop.volume)*Math.min(1,dt*1.2)));
  if(want===0&&eLoop.volume<.02&&!eLoop.paused)eLoop.pause();
  if(((n==='taxi'&&S.t>1.5)||n==='roll')&&!S.announced){S.announced=1;play(ann)}/* owner: the captain tells you to get ready for take-off as the plane starts to taxi */
  if(!wind)wind=mk('skydive-wind-v1.mp3',0,true);const ww=n==='fall'?.85:n==='canopy'?(S.pos?.y>2?.55:.15):0;if(ww>0&&wind.paused)play(wind);wind.volume=Math.max(0,Math.min(1,wind.volume+(ww-wind.volume)*Math.min(1,dt*2)));if(ww===0&&wind.volume<.02&&!wind.paused)wind.pause();
 }
 const v3=new THREE.Vector3(),tmpQ=new THREE.Quaternion(),SEATQ=new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0,1,0),globalThis.zSeatYaw??0);   // seated facing the nose
 function skyRoot(){let r=scene;while(r.parent)r=r.parent;return r}
 function makeCraft(){
  if(!plane?.group)return null;
  const g=plane.group.clone(true);g.name='Skydive plane';g.visible=true;g.userData.distanceManaged=true;/* owner: the world's distance hiding never hides the plane, its wheels, the instructor or its door */skyRoot().add(g);/* owner: on the world itself, so the airfield hiding in the distance never hides the plane */
  g.traverse(o=>{if(o.isLight)o.visible=true;if(o.name==='Open passenger doorway and grounded airstairs')o.visible=false});
  addJet(g);
  const cab=g.getObjectByName('Executive jet cabin (inside view)')||g;
  /* the cabin itself has the back row and rear wall */
  /* owner: Dave (the skydive instructor) is his own rigged character, seated properly beside you */loader.loadAsync(ASSET('skydive-dave-v4.glb')).then(gl=>{const m=skClone(gl.scene);m.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;/* owner: no sparkle - plain matte material with just his colours; the inside of his mouth stays dark */o.material=o.material?.name==='mouth'?new THREE.MeshLambertMaterial({color:0x0b0506}):new THREE.MeshLambertMaterial({map:o.material.map});/* no shine at all, even at grazing angles */}});m.scale.setScalar(.97);/* the file is already in metres (1.9 m tall) */const G=new THREE.Group();G.name='Skydive instructor Dave';G.add(m);G.userData.bones=boneMap(m);cab.add(G);g.userData.instr=G}).catch(e=>console.warn('instructor',e));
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

 /* owner: the backpack's straps go around the wearer: over both shoulders, down the chest, a chest strap,
    and (once seated) a lap belt with a red buckle - each strap is laid on the character's own body surface */
 const strapMat=new THREE.MeshStandardMaterial({color:0x15171a,roughness:.75,side:THREE.DoubleSide});
 const buckleMat=new THREE.MeshStandardMaterial({color:0xc8201c,roughness:.45,metalness:.2});
 const metalMat=new THREE.MeshStandardMaterial({color:0x9aa0a6,roughness:.3,metalness:.8});
 function bodyPoints(avatar,skip){const pts=[];avatar.updateMatrixWorld(true);const inv=new THREE.Matrix4().copy(avatar.matrixWorld).invert(),v=new THREE.Vector3();
  avatar.traverse(o=>{if(!o.isSkinnedMesh||!o.visible)return;const g=o.geometry,si=g.attributes.skinIndex,sw=g.attributes.skinWeight,bn=o.skeleton?.bones||[],n=g.attributes.position.count,st=Math.max(1,Math.floor(n/50000));
   for(let i=0;i<n;i+=st){if(skip&&si&&sw){/* owner: arms, hands and head are left out, so a strap never runs over a hand holding it or climbs the neck */let bw=-1,bi=0;const W=[sw.getX(i),sw.getY(i),sw.getZ(i),sw.getW(i)],J=[si.getX(i),si.getY(i),si.getZ(i),si.getW(i)];for(let q=0;q<4;q++)if(W[q]>bw){bw=W[q];bi=J[q]}if(skip.has(bn[bi]))continue}
    o.getVertexPosition(i,v);v.applyMatrix4(o.matrixWorld).applyMatrix4(inv);pts.push(v.x,v.y,v.z)}});return new Float32Array(pts)}
 function despike(p,lim){/* a single point that jumps off the line (a fold of cloth, a stray vertex) is put back between its neighbours */for(let r=0;r<2;r++)for(let i=1;i<p.length-1;i++){const m=p[i-1].clone().add(p[i+1]).multiplyScalar(.5);if(m.distanceTo(p[i])>lim)p[i].copy(m)}return p}
 function ribbon(path,width,outward,fit){/* owner: each strap is three strands wide, and every point is laid on the body surface itself, so a strap wraps round the chest instead of cutting into the shirt */
  const P=[],I=[],C=3;for(let i=0;i<path.length;i++){const a=path[Math.max(0,i-1)],b=path[Math.min(path.length-1,i+1)],t=b.clone().sub(a).normalize(),n=outward(path[i]).clone().normalize(),sd=new THREE.Vector3().crossVectors(t,n).normalize().multiplyScalar(width/2);
   for(let c=0;c<C;c++){const V=path[i].clone().addScaledVector(sd,c/(C-1)*2-1);P.push(...(fit?fit(V,n):V).toArray())}
   if(i)for(let c=0;c<C-1;c++){const q=(i-1)*C+c,d=i*C+c;I.push(q,q+1,d,q+1,d+1,d)}}
  const g=new THREE.BufferGeometry();g.setAttribute('position',new THREE.Float32BufferAttribute(P,3));g.setIndex(I);g.computeVertexNormals();return g}
 function fitHarness(avatar,{lap=false,waist=true}={}){
  const B=boneMap(avatar);if(!B.pelvis||!B.neck||!B.L.upper||!B.R.upper)return null;avatar.updateMatrixWorld(true);
  const inv=new THREE.Matrix4().copy(avatar.matrixWorld).invert(),L=o=>o.getWorldPosition(new THREE.Vector3()).applyMatrix4(inv);
  const neck=L(B.neck),pel=L(B.pelvis),la=L(B.L.upper),ra=L(B.R.upper),sw=la.distanceTo(ra),k=sw/.34;
  const fwd=(()=>{const t=B.L.toe?L(B.L.toe).sub(L(B.L.foot)):new THREE.Vector3(0,0,1);t.y=0;return t.normalize()})(),up=new THREE.Vector3(0,1,0),side=new THREE.Vector3().crossVectors(up,fwd).normalize();
  const skip=new Set();for(const b of [B.L.upper,B.R.upper,B.head,...(lap?[]:[B.L.thigh,B.R.thigh])])b?.traverse(o=>{if(o.isBone)skip.add(o)});/* owner: the shoulder straps stop at the hips - they never run out along the thighs */
  const pts=bodyPoints(avatar,skip),n=pts.length/3,X=new Float32Array(n),Y=new Float32Array(n),Z=new Float32Array(n);
  const c=pel.clone();for(let i=0;i<n;i++){const v=new THREE.Vector3(pts[i*3],pts[i*3+1],pts[i*3+2]).sub(c);X[i]=v.dot(side);Y[i]=v.dot(up)+c.y;Z[i]=v.dot(fwd)}
  const fit=(V,nr)=>{/* push the strap point out along its normal until it sits just above every body point under it (or settle it down onto the surface) */let mx=-1e9;const r2=(.014*k)**2;for(let i=0;i<n;i++){const dx=pts[i*3]-V.x,dy=pts[i*3+1]-V.y,dz=pts[i*3+2]-V.z,t=dx*nr.x+dy*nr.y+dz*nr.z;if(t<-.05*k||t>.06*k)continue;if(dx*dx+dy*dy+dz*dz-t*t<r2&&t>mx)mx=t}
   return mx>-1e9?V.addScaledVector(nr,Math.max(-.01*k,Math.min(.06*k,mx+.008*k))):V};
  const toL=(x,y,z)=>c.clone().addScaledVector(side,x).addScaledVector(fwd,z).setY(c.y).addScaledVector(up,y-c.y);
  const ext=(fx,fy,fz,cond,sel)=>{let best=null;for(let i=0;i<n;i++){if(!cond(X[i],Y[i],Z[i]))continue;const v=sel(X[i],Y[i],Z[i]);if(best===null||v>best)best=v}return best};
  const yTop=neck.y,yBot=pel.y+.06*k,gap=.012*k,G=new THREE.Group();G.name='Parachute harness straps';
  const torso=(x,y,z)=>Math.abs(x)<.2*k&&y>yBot-.1*k&&y<yTop+.12*k;
  const outward=p=>{const q=p.clone().sub(c);const v=new THREE.Vector3(q.dot(side),0,q.dot(fwd));const o=side.clone().multiplyScalar(v.x*.3).addScaledVector(fwd,v.z).addScaledVector(up,Math.max(0,p.y-yTop+.04*k)*6);return o.normalize()};
  /* owner: the lap belt is its own piece - it never adds a second set of shoulder straps */
  if(!lap)for(const sgn of[-1,1]){const x0=sgn*.085*k,path=[];
   for(let y=yTop-.28*k;y<=yTop-.01*k;y+=.02*k){const zb=ext(0,0,0,(x,yy,z)=>Math.abs(x-x0)<.02*k&&Math.abs(yy-y)<.014*k&&z<0&&torso(x,yy,z),(x,yy,z)=>-z);if(zb!==null)path.push(toL(x0,y,-zb-gap))}
   const zf0=ext(0,0,0,(x,yy,z)=>Math.abs(x-x0)<.02*k&&Math.abs(yy-(yTop-.03*k))<.02*k&&z>0&&torso(x,yy,z),(x,yy,z)=>z)??.08*k,zb0=-(ext(0,0,0,(x,yy,z)=>Math.abs(x-x0)<.02*k&&Math.abs(yy-(yTop-.03*k))<.02*k&&z<0&&torso(x,yy,z),(x,yy,z)=>-z)??.08*k);
   for(let z=zb0;z<=zf0;z+=.015*k){const yt=ext(0,0,0,(x,yy,zz)=>Math.abs(x-x0)<.02*k&&Math.abs(zz-z)<.012*k&&yy>yTop-.12*k&&yy<yTop+.05*k&&Math.abs(x)<.2*k,(x,yy,zz)=>yy);if(yt!==null)path.push(toL(x0,yt+gap,z))}
   for(let y=yTop-.02*k;y>=yBot;y-=.02*k){const zf=ext(0,0,0,(x,yy,z)=>Math.abs(x-x0*(1-.25*(yTop-y)/(yTop-yBot)))<.02*k&&Math.abs(yy-y)<.014*k&&z>0&&torso(x,yy,z),(x,yy,z)=>z);if(zf!==null)path.push(toL(x0*(1-.25*(yTop-y)/(yTop-yBot)),y,zf+gap))}
   if(path.length>4){const m=new THREE.Mesh(ribbon(despike(path,.02*k),.045*k,outward,fit),strapMat);m.name='Shoulder strap';G.add(m)}}
  if(!lap){const yc=yTop-.2*k,path=[];for(let x=-.1*k;x<=.1*k;x+=.01*k){const zf=ext(0,0,0,(xx,yy,z)=>Math.abs(xx-x)<.012*k&&Math.abs(yy-yc)<.014*k&&z>0&&torso(xx,yy,z),(xx,yy,z)=>z);if(zf!==null)path.push(toL(x,yc,zf+gap*1.6))}
   if(path.length>4){const m=new THREE.Mesh(ribbon(despike(path,.015*k),.03*k,()=>fwd,fit),strapMat);m.name='Chest strap';G.add(m);const bk=new THREE.Mesh(new THREE.BoxGeometry(.05*k,.03*k,.012*k),metalMat);bk.position.copy(fit(path[path.length>>1].clone(),fwd)).addScaledVector(fwd,.008*k);bk.lookAt(bk.position.clone().add(fwd));G.add(bk)}}
  if(!lap&&waist){/* owner: a waist strap joins the two shoulder straps at the bottom */const yw=yBot+.012*k,path=[];for(let x=-.17*k;x<=.17*k;x+=.01*k){const zf=ext(0,0,0,(xx,yy,z)=>Math.abs(xx-x)<.012*k&&Math.abs(yy-yw)<.016*k&&z>0&&Math.abs(xx)<.24*k,(xx,yy,z)=>z);if(zf!==null)path.push(toL(x,yw,zf+gap*1.8))}
   if(path.length>4){const m=new THREE.Mesh(ribbon(despike(path,.015*k),.045*k,()=>fwd,fit),strapMat);m.name='Waist strap';G.add(m);const bk=new THREE.Mesh(new THREE.BoxGeometry(.06*k,.04*k,.014*k),metalMat);bk.position.copy(fit(path[path.length>>1].clone(),fwd)).addScaledVector(fwd,.009*k);bk.lookAt(bk.position.clone().add(fwd));bk.name='Waist buckle';G.add(bk)}}
  if(lap){/* owner: the seat belt lies across the top of the thighs at the hips, pulled snug (hands resting on the lap stay on top of it) */
   const zh=(B.L.thigh&&B.R.thigh)?L(B.L.thigh).add(L(B.R.thigh)).multiplyScalar(.5).sub(c).dot(fwd):0,y0=pel.y,path=[];
   for(let x=-.2*k;x<=.2*k;x+=.012*k){let best=null,bz=0,by=0;for(let i=0;i<n;i++){if(Math.abs(X[i]-x)>.014*k||Z[i]<zh+.02*k||Z[i]>zh+.12*k||Y[i]<y0-.08*k||Y[i]>y0+.16*k)continue;const sc=Z[i]*.4+(Y[i]-y0);if(best===null||sc>best){best=sc;bz=Z[i];by=Y[i]}}
    if(best!==null)path.push(toL(x,by+gap*.8,bz+gap*.8))}
   if(path.length>4){const nb=fwd.clone().add(up).normalize(),m=new THREE.Mesh(ribbon(despike(path,.015*k),.05*k,()=>nb,fit),strapMat);m.name='Seat belt';G.add(m);const bk=new THREE.Mesh(new THREE.BoxGeometry(.075*k,.045*k,.018*k),buckleMat);bk.position.copy(fit(path[path.length>>1].clone(),nb)).addScaledVector(nb,.011*k);bk.lookAt(bk.position.clone().add(nb));bk.name='Seat belt buckle (red)';G.add(bk)}}
  // keep the straps on the chest bone so they move with the body
  const bone=lap?B.pelvis:(B.spine3||B.spine2);bone.updateWorldMatrix(true,false);const bi=new THREE.Matrix4().copy(bone.matrixWorld).invert().multiply(avatar.matrixWorld);G.applyMatrix4(bi);bone.add(G);return G}
 function wearPack(){/* the canopy is fetched now, so it is already there the moment it opens (also on Skip to landing) */load('chute','skydive-parachute-v1.glb',5.4).then(h=>{chuteSrc=h}).catch(()=>{});load('pack','skydive-backpack-v1.glb',.62).then(h=>{if(!stage)return;pack=h.clone(true);pack.name='Skydive backpack (parachute)';stage.packPending=pack}).catch(e=>console.warn('backpack',e))}
 function beginFall(){/* owner: once you jump, the plane you left is the whole jet again (not the cabin inside view) */try{const ci=craft?.getObjectByName('Executive jet cabin (inside view)'),ex=craft?.userData.jet;if(ci)ci.visible=false;if(ex){ex.visible=true;ex.traverse(o=>{if(o.isMesh)o.visible=true})}}catch(e){}if(stage?.lapBelt?.removeFromParent){stage.lapBelt.removeFromParent();stage.lapBelt=2}stage?.harness?.traverse?.(o=>{if(/^Waist/.test(o.name))o.visible=true});
  const door=local(1.7,FLOOR()+1.0,DOORZ);
  const fwd=new THREE.Vector3(0,0,1).applyQuaternion(craft.quaternion);
  stage={...stage,name:'fall',t:0,pos:door,vel:new THREE.Vector3(fwd.x*30,0,fwd.z*30).add(new THREE.Vector3(1,0,0).applyQuaternion(craft.quaternion).multiplyScalar(3)),craftCarry:stage.plane};
  onMessage('Free fall · Open your parachute');
 }
 function openChute(){
  if(stage.name!=='fall')return;
  stage={...stage,name:'canopy',t:0};
  if(chuteSrc&&!chute){chute=chuteSrc.clone(true);chute.name='Skydive parachute';chute.userData.distanceManaged=true;skyRoot().add(chute)}
  load('chute','skydive-parachute-v1.glb',5.4).then(h=>{chuteSrc=h;if(stage?.name!=='canopy'||chute)return;chute=h.clone(true);chute.name='Skydive parachute';chute.userData.distanceManaged=true;skyRoot().add(chute)}).catch(e=>console.warn('parachute',e));
  onMessage('Parachute open · Steering for North Airfield');
 }
 function finish(){
  const p=getPlayer();soundStop();
  if(chute){chute.removeFromParent();chute=null}
  if(pack){pack.removeFromParent();pack=null}if(stage?.harness?.removeFromParent)stage.harness.removeFromParent();if(stage?.lapBelt?.removeFromParent)stage.lapBelt.removeFromParent();
  if(craft){craft.removeFromParent();craft=null;pilot=null}
  if(plane?.group)plane.group.visible=true;
  globalThis.zSkyAnim=null;
  if(stage?.pos){const ok=canWalk(stage.pos.x,stage.pos.z);p.x=ok?stage.pos.x:LAND.x;p.z=ok?stage.pos.z:LAND.z}
  stage=null;stop();
  onMessage('Touchdown · Welcome back to North Airfield');
 }

 /* owner: on the ground the jet's tyres sit on the real surface under them (apron, taxiway, runway) - never sunk into it */
 const gCache=new Map(),gRay=new THREE.Raycaster();let gField=null;
 function groundAt(x,z){const k=Math.round(x)+','+Math.round(z);if(gCache.has(k))return gCache.get(k);let y=0;try{if(!gField){let r=craft;while(r?.parent)r=r.parent;gField=r?.getObjectByName('Zerconda North Airfield')||null}if(gField){gRay.set(new THREE.Vector3(Math.round(x),3,Math.round(z)),new THREE.Vector3(0,-1,0));gRay.far=4;const h=gRay.intersectObject(gField,true).find(i=>i.object.visible);if(h)y=Math.max(0,Math.min(.5,h.point.y))}}catch(e){}if(gCache.size>4000)gCache.clear();gCache.set(k,y);return y}
 function gearGround(pl){const c=Math.cos(pl.yaw),s2=Math.sin(pl.yaw);let m=0;for(const [gx,gz] of [[0,7.58],[2.1,-3.84],[-2.1,-3.84]]){const wx=pl.x+gx*c+gz*s2,wz=pl.z-gx*s2+gz*c;m=Math.max(m,groundAt(wx,wz))}return m}
 function placeCraft(pl){craft.position.set(pl.x,(pl.y||0)+((pl.y||0)<.5?gearGround(pl)-.004:0),pl.z);craft.rotation.set(0,0,0);craft.rotateY(pl.yaw);craft.rotateX(-(pl.pitch||0));craft.rotateZ(pl.roll||0);craft.updateMatrixWorld(true)}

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
    {const parked=(S.name==='walk'&&S.taxied>=S.taxiLen)||S.name==='board'||(S.name==='seat'&&S.t<4);S.doorOpen=Math.max(0,Math.min(1,(S.doorOpen||0)+(parked?dt*.5:-dt*.6)));const dr=craft.userData.door;if(dr){{/* owner: the door swings open on its front hinge and stays there, like a real door */if(!dr.userData.c0)dr.userData.c0=dr.position.clone();const a=-1.7*(S.doorOpen*S.doorOpen*(3-2*S.doorOpen)),hw=.03755,/* owner: opens out like a real door, clear of the plane's side */c0=dr.userData.c0;dr.rotation.y=a;dr.position.set(c0.x+hw*Math.cos(a)-hw,c0.y,c0.z-hw*Math.sin(a));dr.visible=true}}}
    {const w=craft.userData.wheels,lp=S.lastPos;if(w)for(const wh of w){wh.visible=true;wh.traverse(q=>{q.visible=true})}/* owner: the wheels are always there */if(w&&lp&&(S.plane.y||0)<.5){const dx=S.plane.x-lp.x,dz=S.plane.z-lp.z,d=dx*Math.sin(S.plane.yaw)+dz*Math.cos(S.plane.yaw);for(const wh of w)wh.rotation.z+=d/((wh.name==='wheel_nose'?.024:.031)*14)}S.lastPos={x:S.plane.x,z:S.plane.z}}
   }
   // ---- passenger ----
   if(S.name==='walk'){
    /* owner: the player walks out to the plane on their own; boarding starts at the airstairs */globalThis.zSkyAnim=null;S.avatar={x:p.x,z:p.z,y:0,yaw:0};
    if(S.taxied>=S.taxiLen&&!S.toldStairs){S.toldStairs=1;onMessage('Your plane is ready · Walk to the airstairs')}
    const F=FOOT();if(S.taxied>=S.taxiLen&&(S.doorOpen||0)>.95&&Math.hypot(p.x-F.x,p.z-F.z)<2.6){S.name='board';S.t=0;
     const base=local(6.15,0,DOORZ),top=local(1.2,FLOOR(),DOORZ);S.board=[{x:p.x,z:p.z,y:0},{x:base.x,z:base.z,y:0},{x:top.x,z:top.z,y:FLOOR()}];S.boardLen=polyLen(S.board);S.boarded=0;onMessage('Board the plane')}
   }else if(S.name==='board'){
    S.boarded=Math.min(S.boardLen,S.boarded+dt*1.3);const w=along(S.board,S.boarded);
    const lx=craft.worldToLocal(v3.set(w.x,0,w.z)).x;const SP=[[6.15,0],[5.8,0.5],[5.25,0.66],[4.85,0.85],[4.47,1.03],[4.1,1.18],[3.73,1.32],[3.37,1.49],[3.0,1.6],[2.63,1.78],[2.5,1.91],[1.55,1.91],[1.2,FLOOR()]];let y=0;if(lx<=1.2)y=FLOOR();else for(let k=1;k<SP.length;k++){if(lx>=SP[k][0]){const [x0,y0]=SP[k-1],[x1,y1]=SP[k],t=(x0-lx)/(x0-x1);y=Math.max(0,y0+(y1-y0)*Math.min(1,Math.max(0,t)));break}}   /* owner: feet on the stairway's own steps */
    S.avatar={x:w.x,z:w.z,y,yaw:w.yaw};globalThis.zSkyAnim={speed:1.3};p.x=w.x;p.z=w.z;
    if(S.boarded>=S.boardLen){S.name='seat';S.t=0;onMessage('Take your seat · The pilot is starting up')}
   }else if(S.name==='seat'){
    globalThis.zSkyAnim={speed:0,seated:true};
    S.stairsOut=Math.min(12,(S.stairsOut||0)+(S.t>3?dt*2.4:0));parkStairs(S.stairsOut);
    if(S.t>22&&(S.stairsOut||0)>=12){S.name='taxi';S.t=0;S.taxi=curve([[S.plane.x,S.plane.z],[S.plane.x-25,S.plane.z-2],[-95,-385],[-112,-405],[-160,-405],[RUNWAY_START+8,-405],[RUNWAY_START-6,-420],[RUNWAY_START-2,RUNWAY_Z-6],[RUNWAY_START+12,RUNWAY_Z]]);S.taxiLen=S.taxi.getLength();S.taxied=0;onMessage('Taxiing to runway 09')}
   }else if(S.name==='taxi'||S.name==='roll'||S.name==='climb'||S.name==='cruise'){
    globalThis.zSkyAnim={speed:0,seated:true};const s=local(SEATX,FLOOR()-.35,3.6);p.x=s.x;p.z=s.z;
   }else if(S.name==='fall'){
    globalThis.zSkyAnim={speed:0};
    S.vel.y=Math.max(-52,S.vel.y-9.8*dt);S.vel.x*=1-dt*.35;S.vel.z*=1-dt*.35;
    // drift toward the landing zone
    {const dx=LAND.x-S.pos.x,dz=LAND.z-S.pos.z,dl=Math.hypot(dx,dz)||1;const tLeft=Math.max(1,(S.pos.y-150)/45+150/8.5);const want=Math.min(40,dl/tLeft);S.vel.x+=(dx/dl*want-S.vel.x)*Math.min(1,dt*.8);S.vel.z+=(dz/dl*want-S.vel.z)*Math.min(1,dt*.8)}
    S.pos.addScaledVector(S.vel,dt);p.x=S.pos.x;p.z=S.pos.z;
    if(craft){S.craftCarry.x+=Math.sin(S.craftCarry.yaw)*55*dt;S.craftCarry.z+=Math.cos(S.craftCarry.yaw)*55*dt;placeCraft(S.craftCarry);{const ci=craft.getObjectByName('Executive jet cabin (inside view)'),ex=craft.userData.jet;if(ci)ci.visible=false;if(ex)ex.visible=true}if(S.t>14){craft.removeFromParent();craft=null}}
    if(S.pos.y<=150)openChute();
   }else if(S.name==='canopy'){
    S.pull=(S.pull||0)+(((S.manual?steerInput():0)||0)-(S.pull||0))*Math.min(1,dt*6);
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
    if(craft){S.craftCarry.x+=Math.sin(S.craftCarry.yaw)*55*dt;S.craftCarry.z+=Math.cos(S.craftCarry.yaw)*55*dt;placeCraft(S.craftCarry);{const ci=craft.getObjectByName('Executive jet cabin (inside view)'),ex=craft.userData.jet;if(ci)ci.visible=false;if(ex)ex.visible=true}if(S.t>8){craft.removeFromParent();craft=null}}
    /* owner: the parachute is always there once it opens */if(!chute&&chuteSrc){chute=chuteSrc.clone(true);chute.name='Skydive parachute';chute.userData.distanceManaged=true;skyRoot().add(chute)}if(chute){if(!chute.parent)skyRoot().add(chute);chute.visible=true;chute.traverse(o=>{if(o.isMesh){o.visible=true;o.frustumCulled=false}})}
    if(chute&&!S.landAt){chute.position.set(S.pos.x,S.pos.y+.9,S.pos.z);chute.rotation.set(0,S.yaw||0,0);chute.rotateZ(-(S.bank||0)-(S.sway||0))}
    if(S.pos.y<=0.02){S.landT=(S.landT||0)+dt;/* owner: on landing the canopy drifts on ahead of him and settles flat on the ground (never through him); then it and the backpack go */if(chute){if(!S.landAt){S.landAt=chute.position.clone();S.landY0=chute.position.y}const pr=Math.min(1,S.landT/1.5),e=pr*pr*(3-2*pr),yaw=S.yaw||0;chute.position.set(S.landAt.x+Math.sin(yaw)*5.5*e,S.landY0+(.15-S.landY0)*e,S.landAt.z+Math.cos(yaw)*5.5*e);chute.rotation.set(0,yaw,0);chute.rotateX(1.45*e);chute.scale.y=Math.max(.12,1-e*.88)}if(S.landT>2.4)finish()}
   }
  },
  apply(avatar,camera){
   poseHook=null;/* owner: canopy/fall pose is laid on just before the frame is drawn, after the game's own animation */
   {let rs=scene;while(rs.parent)rs=rs.parent;if(!rs.userData.zSkyPoseHook){rs.userData.zSkyPoseHook=1;const prev=rs.onBeforeRender;rs.onBeforeRender=function(...a){prev?.apply(this,a);poseHook?.()}}}
   const S=stage;
   /* owner: put his arms and legs back to normal after the jump (the game's idle does not move every bone) */
   if(!S){if(restBones){for(const [b,q] of restBones)b.quaternion.copy(q);restBones=null}return}
   if(!restBones&&avatar){restBones=[];avatar.traverse(o=>{if(o.isBone)restBones.push([o,o.quaternion.clone()])})}
   // backpack rides on the avatar's back
   if(S.packPending){const bone=(()=>{let b=null;avatar.traverse(o=>{if(!b&&o.isBone&&/spine2|spine_02|spine1|chest/i.test(o.name))b=o});return b})();if(bone){bone.add(S.packPending);pack=S.packPending;
     const s=1/Math.max(1e-4,bone.getWorldScale(v3).x);pack.scale.setScalar(s);pack.position.set(0,-.12*s,-.2*s);pack.rotation.set(0,Math.PI,0);try{S.harness?.removeFromParent();S.harness=fitHarness(avatar)}catch(e){console.warn('harness',e)}}S.packPending=null}
   if(S.name==='walk')return;   // owner: walking out to the plane is under the player's own control (only the backpack is put on)
   avatar.rotation.x=0;avatar.visible=true;
   if(S.name==='board'){
    avatar.position.set(S.avatar.x,S.avatar.y,S.avatar.z);avatar.rotation.y=S.avatar.yaw;
    camera.position.set(S.avatar.x-Math.sin(S.avatar.yaw)*5.2,S.avatar.y+2.6,S.avatar.z-Math.cos(S.avatar.yaw)*5.2);camera.lookAt(S.avatar.x,S.avatar.y+1.3,S.avatar.z);
   }else if(['seat','taxi','roll','climb','cruise'].includes(S.name)){
    if(pack)pack.visible=false;/* owner: seated, the pack would poke through the seat back - only the straps show */
    const s=local(SEATX,FLOOR()-.35,3.6);avatar.position.copy(s);SEATQ.setFromAxisAngle(v3.set(0,1,0),globalThis.zSeatYaw??0);avatar.quaternion.copy(craft.getWorldQuaternion(tmpQ)).multiply(SEATQ);
    /* owner: you stay in the cabin watching out of the windows while the plane taxis, takes off and climbs out */
    const moving=S.name==='taxi'||S.name==='roll'||S.name==='climb'||S.name==='cruise';S.camT=(S.camT||0)+(1/60);const cyc=moving?(S.camT%20):0;const outsideShot=moving&&cyc>13;   /* owner: every so often an outside shot of the jet moving */
    const inside=!outsideShot;/* owner: you see yourself in your seat in the plane; now and then a shot of the whole jet from outside */   /* owner: never floating - once airborne the camera always shows the jet */
    craft.visible=true;
    avatar.visible=inside;
    {const cq=craft.getWorldQuaternion(tmpQ),fw=new THREE.Vector3(0,0,1).applyQuaternion(cq),upv=new THREE.Vector3(0,1,0).applyQuaternion(cq);avatar.updateMatrixWorld(true);
     if(!avatar.userData.zSkyB||!avatar.userData.zSkyB.pelvis?.parent){avatar.userData.zSkyB=boneMap(avatar)}
     const talking=!!(S.voice&&!S.voice.paused&&!S.voice.ended),tt=performance.now()/1000;
     seatPose(avatar,avatar.userData.zSkyB,local(SEATX,2.2,3.6),fw,upv,local(0,FLOOR(),0).dot(upv),{t:tt,seed:.7,pitchBias:-.06,lookAt:talking?local(-SEATX,3.1,3.6):null});
     if(!S.lapBelt&&S.name==='seat'&&S.t>.6){try{S.lapBelt=fitHarness(avatar,{lap:true})||1;if(S.harness?.parent){S.harness.removeFromParent();S.harness=fitHarness(avatar);S.harness?.traverse(o=>{if(/^Waist/.test(o.name))o.visible=false})/* owner: seated, the seat belt goes over the lap instead of the harness waist strap */}}catch(e){console.warn('belt',e);S.lapBelt=1}}
        const I=craft.userData.instr;if(I?.userData.bones){I.position.set(0,0,0);I.quaternion.identity();I.updateMatrixWorld(true);seatPose(I,I.userData.bones,local(-SEATX,2.2,3.6),fw,upv,local(0,FLOOR(),0).dot(upv),{t:tt,seed:2.1,pitchBias:-.24,talking,vt:S.voice?.currentTime,lookAt:talking?local(SEATX,3.1,3.6):null});if(!I.userData.strapped&&I.children[0]){I.userData.strapped=1;try{fitHarness(I.children[0],{waist:false});fitHarness(I.children[0],{lap:true})}catch(e){console.warn('dave straps',e)}}}}
    // chase camera off the right wing
    {const ci=craft.getObjectByName('Executive jet cabin (inside view)'),ex=craft.userData.jet;if(ci)ci.visible=inside;if(ex)ex.visible=!inside}if(apronStairs)apronStairs.visible=!inside;/* owner: the stairway never shows inside the cabin */
    if(inside){const eye=local(.25,FLOOR()+1.72,6.05);camera.position.copy(eye);const yw=Math.PI+cabinLook.yaw,pt=-.3+cabinLook.pitch;camera.lookAt(local(.25+Math.sin(yw)*2*Math.cos(pt),FLOOR()+1.72+Math.sin(pt)*2,6.05+Math.cos(yw)*2*Math.cos(pt)))}
    else if(outsideShot){const k=Math.floor(S.camT/20)%3,sp=[[30,6,14],[-28,4,-16],[14,16,-44]][k];camera.position.copy(local(...sp));camera.lookAt(local(0,3,1))}
    else{const k=Math.floor((S.camT||0)/9)%3,sp=[[30,8,-34],[-32,6,-24],[22,18,30]][k];camera.position.copy(local(...sp));camera.lookAt(local(0,2.6,1))}
   }else if(S.name==='fall'||S.name==='canopy'){
    if(pack)pack.visible=true;
    avatar.position.set(S.pos.x,S.pos.y,S.pos.z);
    const yaw=Math.atan2(S.vel?.x??0,S.vel?.z??1);avatar.rotation.set(S.name==='fall'?1.42*Math.min(1,(S.t||0)/.9)/* owner: belly to earth (rolls over as he leaves the door) */:0,S.name==='fall'?yaw:(S.yaw||0),S.name==='canopy'?-((S.bank||0)+(S.sway||0))*.6:0,'YXZ');
    if(S.name==='canopy'){
     /* runs after the game's own animation each frame, so the pose sticks: legs hanging straight, hands up on the toggles */
     poseHook=()=>{try{if(stage!==S)return;hangLegs(avatar);const hs=canopyArms(avatar,S.pull);/* the risers end in his hands */if(hs&&hs.L&&hs.R&&chute&&!S.landAt){chute.position.y=Math.max(hs.L.y,hs.R.y)-.03;chute.updateMatrixWorld(true)}avatar.updateMatrixWorld(true)}catch(e){console.warn('canopy pose',e)}}}
    else if(S.name==='fall')poseHook=()=>{try{if(stage===S){fallPose(avatar,S.t||0);avatar.updateMatrixWorld(true)}}catch(e){}};
    const cy=S.name==='fall'?S.pos.y+6:S.pos.y+3.4,cd=S.name==='fall'?7:12;
    camera.position.set(S.pos.x-Math.sin(avatar.rotation.y)*cd,cy,S.pos.z-Math.cos(avatar.rotation.y)*cd);camera.lookAt(S.pos.x,S.pos.y+(S.name==='fall'?0:3.6),S.pos.z);
   }
   avatar.updateMatrixWorld(true);
  },
 };
}
