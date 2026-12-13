import {createFountainWater} from './fountain-water.js?v=20261119-residential-v130';
import {GROUND_LEVEL} from './ground-level.js?v=20261119-level-ground-v117';
import * as THREE from 'three';
// Replacement fountain: eliminates the black GLB geometry entirely.
// Physically lit limestone tiers, clear water, water jets and a walkable plaza.
const BASE='https://raw.githubusercontent.com/Zerconda/zerconda-assets/main/';
export async function installRealisticFountain({scene,centerX=48,centerZ=48,renderer}={}){
 const root=new THREE.Group();root.position.set(centerX,0,centerZ);root.name='Zerconda rebuilt limestone fountain';scene.add(root);
 const loader=new THREE.TextureLoader();
 const tex=loader.load(BASE+'realistic-assets/photographic-environment-v2/warm-paving.jpg');
 tex.colorSpace=THREE.SRGBColorSpace;tex.wrapS=tex.wrapT=THREE.RepeatWrapping;tex.repeat.set(9,9);tex.anisotropy=8;
 const paving=new THREE.MeshStandardMaterial({map:tex,color:0xffffff,roughness:.92,side:THREE.DoubleSide});
 const limestone=new THREE.MeshStandardMaterial({color:0xe3d8c6,roughness:.86,metalness:0,side:THREE.DoubleSide});
 const accent=new THREE.MeshStandardMaterial({color:0xb6a792,roughness:.82,side:THREE.DoubleSide});
 const waterFX=createFountainWater(root);
 const add=(geo,mat,x=0,y=0,z=0)=>{const m=new THREE.Mesh(geo,mat);m.position.set(x,y,z);m.receiveShadow=true;m.castShadow=false;root.add(m);return m};
 // All plaza geometry is explicitly upward-facing: no dark/inverted GLB faces.
 const plaza=add(new THREE.PlaneGeometry(54,54),paving,0,GROUND_LEVEL,0);plaza.rotation.x=-Math.PI/2;
 const ring=(outer,inner,h,y,mat)=>add(new THREE.RingGeometry(inner,outer,96),mat,0,y,0);
 function disk(radius,height,y,mat){return add(new THREE.CylinderGeometry(radius,radius,height,96),mat,0,y,0);}
 function basin(radius,baseY,wallH){
  disk(radius,.35,baseY,limestone);
  add(new THREE.CylinderGeometry(radius,radius,wallH,96,1,true),limestone,0,baseY+wallH/2,0);
  add(new THREE.CylinderGeometry(radius-.4,radius-.4,wallH-.2,96,1,true),accent,0,baseY+wallH/2,0);
  const rim=add(new THREE.TorusGeometry(radius-.06,.27,12,96),limestone,0,baseY+wallH,0);rim.rotation.x=Math.PI/2;
  waterFX.surface(radius-.43,baseY+wallH-.10);
 }
 // A low, broad coping supports seated visitors at 58cm above the plaza.
 disk(11.15,.12,.02,limestone);disk(10.8,.14,.09,limestone);
 add(new THREE.CylinderGeometry(10.8,10.8,.34,96,1,true),limestone,0,.30,0);
 add(new THREE.CylinderGeometry(10.25,10.25,.30,96,1,true),accent,0,.30,0);
 add(new THREE.CylinderGeometry(10.95,10.95,.12,128,1,true),limestone,0,.52,0);
 add(new THREE.CylinderGeometry(10.25,10.25,.12,128,1,true),limestone,0,.52,0);
 const coping=add(new THREE.RingGeometry(10.25,10.95,128),limestone,0,.58,0);coping.rotation.x=-Math.PI/2;coping.name='Comfort-height fountain seating rim';coping.userData.sitHeight=.58;
 waterFX.surface(10.25,.40);
 disk(3.35,2.22,1.265,limestone);
 add(new THREE.CylinderGeometry(1.5,2.15,3.4,48),limestone,0,3.95,0);
 basin(4.35,5.55,.65);
 add(new THREE.CylinderGeometry(.92,1.4,2.5,48),limestone,0,7.05,0);
 basin(2.5,8.3,.5);
 add(new THREE.CylinderGeometry(.33,.55,2.15,32),limestone,0,9.75,0);
 const top=add(new THREE.SphereGeometry(.5,24,16),accent,0,10.9,0);
 // Carved stone flutes and ornamental supports.
 for(let i=0;i<24;i++){
  const a=i*Math.PI/12;
  const x=Math.cos(a)*3.1,z=Math.sin(a)*3.1;
  add(new THREE.CylinderGeometry(.13,.19,1.8,12),accent,x,2.3,z);
 }
 const jet=waterFX.jet;
 for(let i=0;i<32;i++){
  const a=i*Math.PI/16;
  jet(new THREE.Vector3(Math.cos(a)*9.8,.52,Math.sin(a)*9.8),
      new THREE.Vector3(Math.cos(a)*5.4,.40,Math.sin(a)*5.4),3.0,.022);
 }
 for(let i=0;i<16;i++){
  const a=i*Math.PI/8;
  jet(new THREE.Vector3(Math.cos(a)*3.75,6.22,Math.sin(a)*3.75),
      new THREE.Vector3(Math.cos(a)*7.4,.40,Math.sin(a)*7.4),1.5,.020);
 }
 for(let i=0;i<12;i++){
  const a=i*Math.PI/6;
  jet(new THREE.Vector3(Math.cos(a)*2.05,8.82,Math.sin(a)*2.05),
      new THREE.Vector3(Math.cos(a)*3.55,6.10,Math.sin(a)*3.55),.9,.017);
 }
 const light=new THREE.HemisphereLight(0xffffff,0xe3d6c5,1.2);root.add(light);
 let elapsed=0;
 const flow=waterFX.finish();
 function update(dt){elapsed+=dt;flow.update(elapsed);}
 function canWalk(x,z,radius=.45){return Math.hypot(x-centerX,z-centerZ)>10.95+radius;}
 function dispose(){scene.remove(root);root.traverse(o=>{if(o.isMesh||o.isPoints){o.geometry.dispose();o.material.map?.dispose();o.material.dispose();}});tex.dispose();}
 const seats=Array.from({length:32},(_,i)=>{const angle=i*Math.PI/16;return{x:centerX+Math.cos(angle)*10.76,z:centerZ+Math.sin(angle)*10.76,facing:Math.PI/2-angle,sitHeight:.58,kind:'fountain edge'};});
 return {root,seats,update,canWalk,dispose,obstacles:[{x:centerX,z:centerZ,r:10.95}],stats:{replacedBlackGLB:true}};
}
