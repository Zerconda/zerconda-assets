import * as T from 'three';

const site={x:-312,z:-919,y:.022,yaw:Math.PI-.76,width:9.76,depth:11.27};
const sin=Math.sin(site.yaw),cos=Math.cos(site.yaw);
const porchY=.208,wallFront=4.198,porchFront=5.62;

function within(x,z,halfWidth,halfDepth){
 const dx=x-site.x,dz=z-site.z;
 return Math.abs(dx*cos-dz*sin)<halfWidth&&Math.abs(dx*sin+dz*cos)<halfDepth;
}

const shellMin=[-4.50,.02,-5.36],shellMax=[4.50,4.71,wallFront];
function keepCameraOutside(camera,player,eyeY){
 if(Math.max(Math.abs(player.x-site.x),Math.abs(player.z-site.z))>19)return false;
 const fx=player.x-site.x,fz=player.z-site.z,cx=camera.x-site.x,cz=camera.z-site.z;
 const from=[fx*cos-fz*sin,eyeY-site.y,fx*sin+fz*cos];
 const to=[cx*cos-cz*sin,camera.y-site.y,cx*sin+cz*cos];
 let enter=0,exit=1,side=-1;
 for(let axis=0;axis<3;axis++){
  const delta=to[axis]-from[axis];
  if(Math.abs(delta)<1e-7){
   if(from[axis]<shellMin[axis]||from[axis]>shellMax[axis])return false;
   continue;
  }
  const first=(shellMin[axis]-from[axis])/delta,last=(shellMax[axis]-from[axis])/delta;
  const near=Math.min(first,last);
  if(near>enter){enter=near;side=axis;}
  exit=Math.min(exit,Math.max(first,last));
  if(enter>exit)return false;
 }
 if(side<0){
  side=0;
  for(let axis=1;axis<3;axis++){
   if(Math.min(shellMax[axis]-from[axis],from[axis]-shellMin[axis])<
      Math.min(shellMax[side]-from[side],from[side]-shellMin[side]))side=axis;
  }
 }
 const approach=Math.max(0,enter-.32/Math.max(.01,Math.hypot(camera.x-player.x,camera.y-eyeY,camera.z-player.z)));
 const safe=from.map((value,axis)=>value+(to[axis]-value)*approach);
 const outsideHigh=from[side]>=(shellMin[side]+shellMax[side])/2;
 safe[side]=outsideHigh?Math.max(safe[side],shellMax[side]+.12):Math.min(safe[side],shellMin[side]-.12);
 camera.set(site.x+safe[0]*cos+safe[2]*sin,site.y+safe[1],site.z-safe[0]*sin+safe[2]*cos);
 return true;
}

export function northWoodsCabinClears(x,z,pad=0){
 return within(x,z,site.width/2+pad+.6,site.depth/2+pad+.7);
}

export function installNorthWoodsCabin(forest,loadModel){
 const root=new T.Group();
 root.name='North Woods uploaded cabin';
 root.position.set(site.x,site.y,site.z);
 root.rotation.y=site.yaw;
 forest.add(root);
 const traveler=new T.Group();
 traveler.name='Rugged winter traveler';
 traveler.position.set(1.58,porchY,4.57);
 traveler.rotation.y=.06;
 /* owner: he says "What's up? What are you doing out here?" when you walk up to him (his jaw follows the words) */
 traveler.userData.zGreet={url:new URL('./north-woods-traveler-greet-v1.mp3',import.meta.url).href,r:5,step:.05,env:[0, 0, 0, 0.64, 0.91, 0.59, 0, 0.14, 0.98, 1, 0.5, 0.13, 0.0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0, 0.09, 0.36, 0.78, 0.71, 0.33, 0.41, 0.15, 0.22, 0.29, 0.1, 0.03, 0.47, 1, 1, 1, 0.62, 0.21, 0.25, 0.31, 0.31, 0.17, 0.01, 0, 0.21, 0.38, 0.24, 0.14, 0.07, 0.07, 0.16, 0.07]};
 root.add(traveler);
 let loaded=false,travelerLoaded=false;
 root.userData.ready=loadModel(new URL('./north-woods-cabin-v734.glb',import.meta.url).href).then(({scene})=>{
  const bounds=new T.Box3().setFromObject(scene);
  if(bounds.isEmpty())throw new Error('Cabin has no renderable geometry');
  const center=bounds.getCenter(new T.Vector3());
  scene.position.sub(new T.Vector3(center.x,bounds.min.y,center.z));
  scene.traverse(node=>{
   if(!node.isMesh)return;
   node.castShadow=true;
   node.receiveShadow=true;
  });
  root.add(scene);
  loaded=true;
 }).catch(error=>console.warn('North Woods cabin:',error));
 traveler.userData.ready=loadModel(new URL('./north-woods-traveler-v734.glb',import.meta.url).href).then(({scene})=>{
  const bounds=new T.Box3().setFromObject(scene);
  const height=bounds.max.y-bounds.min.y;
  if(!(height>0))throw new Error('Traveler has no renderable geometry');
  const scale=1.84/height,center=bounds.getCenter(new T.Vector3());
  scene.scale.multiplyScalar(scale);
  scene.position.sub(new T.Vector3(center.x,bounds.min.y,center.z).multiplyScalar(scale));
  scene.traverse(node=>{
   if(!node.isMesh)return;
   node.castShadow=true;
   node.receiveShadow=true;
  });
  const lean=new T.Group();
  lean.rotation.x=-.137;
  lean.add(scene);
  const leaningBounds=new T.Box3().setFromObject(lean);
  lean.position.y=-leaningBounds.min.y;
  traveler.add(lean);
  /* owner: he breathes, looks round and turns his head to you (and talks when you walk up) */
  try{globalThis.zAutoRig?.(scene)}catch(error){console.warn('North Woods traveler rig:',error)}
  travelerLoaded=true;
 }).catch(error=>console.warn('North Woods traveler:',error));
 const travelerX=site.x+traveler.position.x*cos+traveler.position.z*sin;
 const travelerZ=site.z-traveler.position.x*sin+traveler.position.z*cos;
 return {
  blocks(x,z){
   const dx=x-site.x,dz=z-site.z;
   const localX=dx*cos-dz*sin,localZ=dx*sin+dz*cos;
   return (loaded&&Math.abs(localX)<site.width*.45&&localZ>-site.depth*.47&&localZ<wallFront)||
    (travelerLoaded&&(x-travelerX)**2+(z-travelerZ)**2<.40**2);
  },
  heightAt(x,z){
   const dx=x-site.x,dz=z-site.z,localZ=dx*sin+dz*cos;
   if(loaded&&Math.abs(dx*cos-dz*sin)<4.8&&localZ>=wallFront&&localZ<=porchFront)return site.y+porchY;
   return null;
  },
  clampCamera:(camera,player,eyeY)=>loaded&&keepCameraOutside(camera,player,eyeY),
  travelerPosition:()=>travelerLoaded?{x:travelerX,z:travelerZ}:null
 };
}
