// Zerconda Boxing Club · West Extension, on the open block south of the z=96 street (x -548..-492, z 110..161).
// Real 3D assets: boxing ring, heavy bags and gloves (see ATTRIBUTION-boxing-gym.md), Poly Haven pendant
// lamps and wall sconces, steel storage cabinets, water cooler and fire extinguisher from the project's assets.
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MeshoptDecoder} from 'three/addons/libs/meshopt_decoder.module.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export const BOXING_GYM={x:-520,z:135.5,w2:16,d2:12.5,h:7.2,floor:.14,sidewalkZ:110};

export function createBoxingGym(scene,{getPlayer,entryStone=null,renderer=null,register=null,doorSound=null}={}){
 const C=BOXING_GYM,W2=C.w2,D2=C.d2,H=C.h,T=.36,FY=C.floor;
 const U=f=>new URL('./assets/'+f,import.meta.url).href;
 const G=new THREE.Group();G.name='Zerconda Boxing Club';G.position.set(C.x,0,C.z);G.userData.customInterior=true;scene.add(G);
 const loader=new GLTFLoader();loader.setMeshoptDecoder(MeshoptDecoder);
 const tex=(f,srgb,rx=1,ry=1)=>{const t=new THREE.TextureLoader().load(U(f));if(srgb)t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(rx,ry);t.anisotropy=8;return t;};
 const cv=(w,h,draw,srgb=true)=>{const k=document.createElement('canvas');k.width=w;k.height=h;draw(k.getContext('2d'),w,h);const t=new THREE.CanvasTexture(k);if(srgb)t.colorSpace=THREE.SRGBColorSpace;t.wrapS=t.wrapT=THREE.RepeatWrapping;t.anisotropy=8;return t;};
 let seed=4417;const rnd=()=>(seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296;

 /* ---------- materials ---------- */
 const rubberMap=cv(1024,1024,(g,w,h)=>{g.fillStyle='#1d1f21';g.fillRect(0,0,w,h);
  for(let i=0;i<60000;i++){const v=24+rnd()*26|0;g.fillStyle=`rgb(${v},${v+1},${v+3})`;g.fillRect(rnd()*w,rnd()*h,1+rnd()*2,1+rnd()*2);}
  for(let i=0;i<5200;i++){const c=rnd();g.fillStyle=c<.55?'#5d6166':c<.8?'#7a2b25':'#2f4b63';g.globalAlpha=.55;g.fillRect(rnd()*w,rnd()*h,1.5+rnd()*1.5,1.5+rnd()*1.5);}g.globalAlpha=1;
  g.fillStyle='#0d0e0f';for(let k=0;k<=1;k++){g.fillRect(k*w-2,0,4,h);g.fillRect(0,k*h-2,w,4);}g.fillRect(w/2-1,0,2,h);g.fillRect(0,h/2-1,w,2);});
 rubberMap.repeat.set(1,1);
 const M={
  brick:new THREE.MeshStandardMaterial({map:tex('ph-dark-brick-v1.webp',true),normalMap:tex('ph-dark-brick-normal-v1.webp',false),roughnessMap:tex('ph-dark-brick-rough-v1.webp',false),roughness:1,color:'#d6cfc8'}),
  paint:new THREE.MeshStandardMaterial({normalMap:tex('ph-dark-brick-normal-v1.webp',false),normalScale:new THREE.Vector2(.8,.8),roughness:.82,color:'#dcd7ce'}),   // painted brick
  rubber:new THREE.MeshStandardMaterial({map:rubberMap,roughness:.93,metalness:0}),
  concrete:new THREE.MeshStandardMaterial({map:tex('stanwood-concrete-v212.webp',true),roughness:.35,metalness:.04,color:'#a9a7a3'}),
  ceiling:new THREE.MeshStandardMaterial({color:'#202225',roughness:.95}),
  steel:new THREE.MeshStandardMaterial({color:'#2a2d31',roughness:.45,metalness:.75}),
  brushed:new THREE.MeshStandardMaterial({color:'#b8bdc2',roughness:.28,metalness:.9}),
  black:new THREE.MeshStandardMaterial({color:'#121314',roughness:.55,metalness:.3}),
  cap:new THREE.MeshStandardMaterial({color:'#3a3d41',roughness:.7,metalness:.35}),
  walnut:new THREE.MeshStandardMaterial({map:tex('ph-walnut-v1.webp',true),normalMap:tex('ph-walnut-normal-v1.webp',false),roughnessMap:tex('ph-walnut-rough-v1.webp',false),roughness:.8,color:'#c08a5c'}),
  mirror:new THREE.MeshStandardMaterial({color:'#e6eaec',roughness:.03,metalness:1,envMapIntensity:1.3}),
  glass:new THREE.MeshPhysicalMaterial({color:'#a8bcc4',transparent:true,opacity:.22,roughness:.05,metalness:.1,side:THREE.DoubleSide,depthWrite:false}),
  warm:new THREE.MeshBasicMaterial({color:'#fff1d6',toneMapped:false}),
 };
 

 /* ---------- merged static geometry, one draw per material ---------- */
 const B=new Map();
 const put=(g,m)=>{if(!B.has(m))B.set(m,[]);g.deleteAttribute('uv1');B.get(m).push(g.index?g.toNonIndexed():g);};
 const uvBox=(w,h,d,tile)=>{const g=new THREE.BoxGeometry(w,h,d);if(tile){const uv=g.attributes.uv,dims=[[d,h],[d,h],[w,d],[w,d],[w,h],[w,h]];for(let f=0;f<6;f++)for(let k=0;k<4;k++){const i=f*4+k;uv.setXY(i,uv.getX(i)*dims[f][0]/tile,uv.getY(i)*dims[f][1]/tile);}}return g;};
 const box=(w,h,d,x,y,z,m,tile=0)=>{const g=uvBox(w,h,d,tile);g.translate(x,y,z);put(g,m);};
 const ibeam=(len,x,y,z,axis,m=M.steel,dep=.36,fl=.2)=>{const along=axis==='x';
  box(along?len:fl,.035,along?fl:len,x,y+dep/2-.018,z,m);box(along?len:fl,.035,along?fl:len,x,y-dep/2+.018,z,m);box(along?len:.022,dep,along?.022:len,x,y,z,m);};

 // floor: rubber training floor, polished concrete entry strip
 const ENTRY=3.2;
 box(2*W2-.04,FY,2*D2-.04,0,FY/2-.02,0,M.concrete,3);
 {const g=new THREE.PlaneGeometry(2*W2-2*T,2*D2-2*T-ENTRY).rotateX(-Math.PI/2);const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*(2*W2-2*T)/2,uv.getY(i)*(2*D2-2*T-ENTRY)/2);g.translate(0,FY+.003,ENTRY/2);put(g,M.rubber);}
 // shell: brick outside, painted block inside
 const DW=1.25,DH=2.75;          // front doorway half-width and height
 const WIN0=2.4,WIN1=13.6,WY0=.75,WY1=3.85;   // front windows (x from ±WIN0 to ±WIN1)
 const wall=(w,h,x,y,z,alongX)=>{box(alongX?w:T*.5,h,alongX?T*.5:w,alongX?x:x+(x>0?T*.25:-T*.25),y,alongX?z+(z>0?T*.25:-T*.25):z,M.brick,.62);box(alongX?w:T*.5,h,alongX?T*.5:w,alongX?x:x-(x>0?T*.25:-T*.25),y,alongX?z-(z>0?T*.25:-T*.25):z,M.paint,.62);};
 // back and side walls with high clerestory windows on the sides
 /* owner: a big roll-up garage door in the back wall lets the beach breeze in (opening x GX0..GX1, height GDH) */
 const GDX=-5.5,GDW=2.6,GDH=4.0,GX0=GDX-GDW,GX1=GDX+GDW;
 wall(GX0+W2,H,(-W2+GX0)/2,H/2,D2-T/2,true);wall(W2-GX1,H,(GX1+W2)/2,H/2,D2-T/2,true);wall(2*GDW,H-GDH,GDX,GDH+(H-GDH)/2,D2-T/2,true);
 for(const sx of [GX0,GX1])box(.12,GDH,T+.1,sx+(sx<GDX?.06:-.06),GDH/2,D2-T/2,M.black);box(2*GDW,.14,T+.1,GDX,GDH-.07,D2-T/2,M.black);
 box(2*GDW+.5,.62,.62,GDX,GDH+.36,D2-T-.33,M.steel);for(const sx of [GX0,GX1])box(.1,GDH,.14,sx+(sx<GDX?.12:-.12),GDH/2,D2-T-.1,M.steel);
 const SL=2*D2-2*T,NWIN=5,WW=2.5,PW=(SL-NWIN*WW)/(NWIN+1);
 for(const s of [-1,1]){const x=s*(W2-T/2);
  wall(SL,4.3,x,2.15,0,false);wall(SL,H-5.3,x,5.3+(H-5.3)/2,0,false);
  for(let j=0;j<=NWIN;j++){const z0=-SL/2+j*(PW+WW);wall(PW,1.0,x,4.8,z0+PW/2,false);
   if(j<NWIN){const z=z0+PW+WW/2;box(.05,1.0,WW,x,4.8,z,M.glass);box(T+.06,.07,WW,x,4.32,z,M.cap);for(const dz of [-WW/2+.03,0,WW/2-.03])box(T*.6,1.0,.06,x,4.8,z+dz,M.black);}}
 }
 // front wall: doorway, storefront glazing, brick piers, header
 box(2*W2,H-WY1,T,0,WY1+(H-WY1)/2,-D2+T/2,M.brick,.62);
 for(const s of [-1,1]){
  box(WIN0-DW,WY1,T,s*(DW+WIN0)/2,WY1/2,-D2+T/2,M.brick,.62);
  box(W2-WIN1,WY1,T,s*(WIN1+W2)/2,WY1/2,-D2+T/2,M.brick,.62);
  box(WIN1-WIN0,WY0,T,s*(WIN0+WIN1)/2,WY0/2,-D2+T/2,M.brick,.62);
  box(WIN1-WIN0,.1,T+.12,s*(WIN0+WIN1)/2,WY0,-D2+T/2,M.cap);
  box(WIN1-WIN0,WY1-WY0,.03,s*(WIN0+WIN1)/2,(WY0+WY1)/2,-D2+T/2,M.glass);
  for(let x=WIN0;x<=WIN1+.01;x+=(WIN1-WIN0)/4)box(.09,WY1-WY0,.16,s*x,(WY0+WY1)/2,-D2+T/2,M.black);
  box(WIN1-WIN0,.09,.16,s*(WIN0+WIN1)/2,WY1-.05,-D2+T/2,M.black);box(WIN1-WIN0,.07,.16,s*(WIN0+WIN1)/2,WY0+.12,-D2+T/2,M.black);
 }
 box(2*DW,WY1-DH,T,0,DH+(WY1-DH)/2,-D2+T/2,M.brick,.62);
 for(const s of [-1,1])box(.1,DH,.2,s*DW,DH/2,-D2+T/2,M.black);box(2*DW+.2,.12,.2,0,DH,-D2+T/2,M.black);
 // parapet and coping
 for(const s of [-1,1]){box(T+.04,.7,2*D2-2*T,s*(W2-T/2),H+.35,0,M.brick,.62);box(T+.2,.08,2*D2-2*T-.2,s*(W2-T/2),H+.74,0,M.cap);}
 for(const s of [-1,1]){box(2*W2+.06,.7,T+.06,0,H+.35,s*(D2-T/2),M.brick,.62);box(2*W2+.2,.08,T+.2,0,H+.74,s*(D2-T/2),M.cap);}
 box(2*W2-2*T+.02,.3,2*D2-2*T+.02,0,H+.05,0,M.cap);box(2*W2-2*T,.04,2*D2-2*T,0,H-.12,0,M.ceiling);
 // exposed steel roof structure
 for(let x=-W2+4;x<W2-1;x+=4)ibeam(2*D2-2*T,x,H-.32,0,'z');
 for(const z of [-6,0,6])ibeam(2*W2-2*T,0,H-.62,z,'x',M.steel,.24,.14);
 // steel entrance canopy on two tie rods
 box(5.4,.16,2.2,0,3.35,-D2-1.1,M.black);box(5.4,.06,2.2,0,3.25,-D2-1.1,M.cap);
 for(const s of [-1,1]){const a=new THREE.Vector3(s*2.4,3.42,-D2-2.1),b=new THREE.Vector3(s*2.4,5.0,-D2),d=b.clone().sub(a),g=new THREE.CylinderGeometry(.022,.022,d.length(),8);g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0,1,0),d.clone().normalize()));g.translate((a.x+b.x)/2,(a.y+b.y)/2,(a.z+b.z)/2);put(g,M.brushed);}
 // heavy-bag gantry: steel posts with a top rail, bags hang from it
 const BAGX=-11.2,BAGZ=[-6,-2,2,6],RAILY=2.62;
 for(const z of [-8,0,8]){box(.16,RAILY,.16,BAGX,RAILY/2,z,M.steel);box(.5,.02,.5,BAGX,FY+.01,z,M.steel);}
 ibeam(16.3,BAGX,RAILY+.12,0,'z',M.steel,.24,.16);
 // mirror wall behind the bags and glove wall opposite
 box(.04,2.2,15,-W2+T+.03,FY+.25+1.1,0,M.mirror);box(.05,.06,15.1,-W2+T+.04,FY+.25+2.23,0,M.black);box(.05,.06,15.1,-W2+T+.04,FY+.22,0,M.black);
 const RACKX=W2-T-.03,RACKZ0=-9.2,RACKZ1=-3.2;
 for(const y of [1.25,2.05]){box(.05,.22,RACKZ1-RACKZ0,RACKX-.025,y,(RACKZ0+RACKZ1)/2,M.walnut);}
 for(const y of [1.25,2.05])for(let z=RACKZ0+.6;z<RACKZ1-.3;z+=1.05)for(const side of [-1,1]){const g=new THREE.CylinderGeometry(.018,.018,.16,8).rotateZ(Math.PI/2);g.translate(RACKX-.12,y+.04,z+side*.17);put(g,M.brushed);}
 // illuminated sign plate above the door
 const signTex=cv(2048,300,(g,w,h)=>{g.fillStyle='#0f1112';g.fillRect(0,0,w,h);g.strokeStyle='#8c1f1a';g.lineWidth=10;g.strokeRect(14,14,w-28,h-28);
  g.textAlign='center';g.textBaseline='middle';g.fillStyle='#f4efe6';g.font='900 150px "Arial Black",Impact,system-ui,sans-serif';g.fillText('ZERCONDA BOXING',w/2,h*.44,w-140);
  g.font='600 46px system-ui,sans-serif';g.fillStyle='#d23a2e';g.fillText('TRAINING · SPARRING · CLASSES',w/2,h*.83,w-300);},true);
 const signMat=new THREE.MeshStandardMaterial({map:signTex,emissive:'#ffffff',emissiveMap:signTex,emissiveIntensity:.55,roughness:.6});
 const sign=new THREE.Mesh(new THREE.PlaneGeometry(9.6,1.41),signMat);sign.position.set(0,5.45,-D2-.19);sign.rotation.y=Math.PI;G.add(sign);
 {const back=new THREE.Mesh(new THREE.BoxGeometry(9.8,1.6,.12),M.black);back.position.set(0,5.45,-D2-.1);G.add(back);}
 // big wall lettering inside, behind the ring
 const wallTex=cv(2048,512,(g,w,h)=>{g.clearRect(0,0,w,h);g.textAlign='center';g.textBaseline='middle';g.fillStyle='#14161a';g.font='900 250px "Arial Black",Impact,system-ui,sans-serif';g.fillText('ZERCONDA',w/2,h*.4,w-60);g.fillStyle='#a52a22';g.font='800 120px "Arial Black",Impact,system-ui,sans-serif';g.fillText('BOXING CLUB',w/2,h*.83,w-400);});
 {const m=new THREE.Mesh(new THREE.PlaneGeometry(11,2.75),new THREE.MeshStandardMaterial({map:wallTex,transparent:true,roughness:.85}));m.position.set(4.5,4.6,D2-T-.02);m.rotation.y=Math.PI;G.add(m);}
 // ceiling light panels over the training floor
 for(const x of [-11,-4,8.5,13])for(const z of [-7,0,7])box(2.4,.05,.36,x,H-.5,z,M.warm);

 for(const [m,list] of B){const mesh=new THREE.Mesh(mergeGeometries(list,false),m);mesh.castShadow=m!==M.glass&&m!==M.warm;mesh.receiveShadow=true;mesh.name='Boxing club · '+(m.name||'shell');G.add(mesh);}

 /* ---------- sliding glass entrance doors ---------- */
 const doors=[];
 for(const s of [-1,1]){const leaf=new THREE.Group();leaf.position.set(s*DW/2,0,-D2+T/2);G.add(leaf);
  const fr=new THREE.Mesh(new THREE.BoxGeometry(DW,DH-.02,.06),M.glass);fr.position.y=DH/2;leaf.add(fr);
  for(const[w,h,x,y]of[[DW,.08,0,.04],[DW,.08,0,DH-.06],[.07,DH,-DW/2+.035,DH/2],[.07,DH,DW/2-.035,DH/2],[.04,.5,-s*(DW/2-.22),1.1]]){const b=new THREE.Mesh(new THREE.BoxGeometry(w,h,.09),w===.04?M.brushed:M.black);b.position.set(x,y,0);leaf.add(b);}
  doors.push({leaf,s});}
 let open=0;

 /* ---------- beach-side roll-up garage door (owner: big door to let the breeze in, with an open/close button and its motor sound) ---------- */
 const slatTex=cv(64,512,(g,w,h)=>{for(let y=0;y<h;y+=32){const gr=g.createLinearGradient(0,y,0,y+32);gr.addColorStop(0,'#eef0f1');gr.addColorStop(.35,'#c9cdd0');gr.addColorStop(.75,'#a3a9ad');gr.addColorStop(.94,'#7b8185');gr.addColorStop(1,'#4f5559');g.fillStyle=gr;g.fillRect(0,y,w,32);}},true);
 slatTex.repeat.set(1,GDH/(16*.1));
 const slatBump=cv(64,512,(g,w,h)=>{for(let y=0;y<h;y+=32){const gr=g.createLinearGradient(0,y,0,y+32);gr.addColorStop(0,'#fff');gr.addColorStop(.5,'#9a9a9a');gr.addColorStop(1,'#000');g.fillStyle=gr;g.fillRect(0,y,w,32);}},false);
 slatBump.repeat.set(1,GDH/(16*.1));
 const gTop={value:GDH+.02};
 const gMat=new THREE.MeshStandardMaterial({map:slatTex,bumpMap:slatBump,bumpScale:.6,metalness:.5,roughness:.46,color:'#e9ecee',side:THREE.DoubleSide});
 gMat.onBeforeCompile=sh=>{sh.uniforms.gTop=gTop;sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying float vGY;').replace('#include <begin_vertex>','#include <begin_vertex>\nvGY=(modelMatrix*vec4(transformed,1.)).y;');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nuniform float gTop;\nvarying float vGY;').replace('void main() {','void main() {\nif(vGY>gTop)discard;');};
 gMat.customProgramCacheKey=()=>'boxGarage';
 const gDoor=new THREE.Mesh(new THREE.BoxGeometry(2*GDW+.08,GDH,.05),gMat);gDoor.name='Boxing club beach-side roll-up garage door';gDoor.position.set(GDX,GDH/2,D2-T-.06);gDoor.castShadow=true;gDoor.receiveShadow=true;G.add(gDoor);
 {const rail=new THREE.Mesh(new THREE.BoxGeometry(2*GDW+.08,.07,.07),M.black);rail.position.set(0,-GDH/2+.035,0);gDoor.add(rail);
  const handle=new THREE.Mesh(new THREE.BoxGeometry(.22,.04,.06),M.brushed);handle.position.set(0,-GDH/2+.5,-.05);gDoor.add(handle);}
 let gOpen=false,gp=0;
 const gWorld=()=>({x:C.x+GDX,z:C.z+D2-T/2});
 const gNear=()=>{const p=getPlayer();if(!p)return false;const w=gWorld();return Math.abs(p.x-w.x)<GDW+1.2&&Math.abs(p.z-w.z)<3.2;};
 if(register){const btn=document.createElement('button');btn.type='button';btn.style.display='none';document.body.append(btn);
  btn.onclick=()=>{if(!gNear())return;gOpen=!gOpen;try{doorSound?.(gOpen)}catch(e){}};
  register(btn,{id:'boxing-club-garage-door',label:()=>gOpen?'Close garage door':'Open garage door',when:gNear,priority:122,target:()=>{const w=gWorld();return{x:w.x,y:1.6,z:w.z};}});}

 /* ---------- real 3D models ---------- */
 const obst=[];   // [x,z,w,d] in building coordinates
 const fit=(scene,{x=0,y=0,z=0,ry=0,height=null,width=null,scale=null,anchor='bottom',shadow=true})=>{
  const o=scene;o.rotation.y=ry;o.updateMatrixWorld(true);let bb=new THREE.Box3().setFromObject(o),sz=bb.getSize(new THREE.Vector3());
  const k=scale??(height?height/sz.y:width/Math.max(sz.x,sz.z));o.scale.multiplyScalar(k);o.updateMatrixWorld(true);bb=new THREE.Box3().setFromObject(o);
  const c=bb.getCenter(new THREE.Vector3());o.position.set(x-c.x+o.position.x,(anchor==='top'?y-bb.max.y:y-bb.min.y)+o.position.y,z-c.z+o.position.z);
  o.traverse(n=>{if(n.isMesh){n.castShadow=shadow;n.receiveShadow=true;}});G.add(o);return o;};
 const load=(f)=>loader.loadAsync(U(f)).then(g=>g.scene).catch(e=>{console.warn('Boxing club asset',f,e);return null;});
 const RING={x:5,z:2,w:7.4};
 const bags=[];
 /* owner: the red-shirted boxer trains on the heavy bag - his punching combo on a loop, the bag swings and thuds when he lands */
 const BOXER={x:BAGX+.76,z:-2};
 obst.push([BOXER.x,BOXER.z,.7,.7]);
 let boxer=null,bMixer=null,hands=[],lastHit=[-9,-9],bt=0;
 let hitBuf=null,hitCtx=null;const thud=(vol)=>{try{const C=hitCtx||(hitCtx=new(window.AudioContext||window.webkitAudioContext)());if(C.state!=='running')return;
  (hitBuf||(hitBuf=fetch(U('bag-hit-v1.mp3')).then(r=>r.arrayBuffer()).then(a=>C.decodeAudioData(a)))).then(buf=>{const g=C.createGain();g.gain.value=vol;g.connect(C.destination);const s=C.createBufferSource();s.buffer=buf;s.playbackRate.value=.92+Math.random()*.16;s.connect(g);s.start();});}catch(e){}};
 addEventListener('pointerdown',()=>{try{(hitCtx||(hitCtx=new(window.AudioContext||window.webkitAudioContext)())).resume?.()}catch(e){}},{passive:true});
 obst.push([RING.x,RING.z,RING.w+.2,RING.w+.2]);
 for(const z of BAGZ)obst.push([BAGX,z,.8,.8]);for(const z of [-8,0,8])obst.push([BAGX,z,.4,.4]);
 const LOCKZ=D2-T-.5;
 for(const x of [10.6,12.1,13.6])obst.push([x,LOCKZ,1.4,1.05]);
 obst.push([W2-T-.5,-D2+T+.8,.72,.72]);   // water cooler
 obst.push([RACKX-.2,(RACKZ0+RACKZ1)/2,.55,RACKZ1-RACKZ0+.2]); // glove wall
 const ready=Promise.all([
  load('boxing-ring-v1.glb').then(s=>s&&fit(s,{x:RING.x,z:RING.z,y:FY,width:RING.w})),
  load('boxing-bag-v1.glb').then(s=>{if(!s)return;for(const z of BAGZ){const b=fit(s.clone(true),{x:BAGX,z,y:RAILY,height:1.95,anchor:'top',ry:rnd()*6.28});b.name='Heavy bag';const pv=new THREE.Group();pv.position.set(BAGX,RAILY,z);G.add(pv);G.updateMatrixWorld(true);pv.attach(b);bags.push({pv,z,ang:0,vel:0,ang2:0,vel2:0});}}),
  load('boxing-glove-v1.glb').then(s=>{if(!s)return;let i=0;for(const y of [1.25,2.05])for(let z=RACKZ0+.6;z<RACKZ1-.3;z+=1.05){for(const side of [-1,1]){const g=s.clone(true);g.rotation.set(Math.PI,0,0);const o=fit(g,{x:RACKX-.2,z:z+side*.17,y:y-.05,height:.34,anchor:'top'});if(side<0){o.scale.x*=-1;}o.rotation.z=side*.06;}if(++i>40)break;}}),
  load('ph-modern-ceiling-lamp-01-v1.glb').then(s=>{if(!s)return;for(const[x,z]of[[RING.x-2.2,RING.z-2.2],[RING.x+2.2,RING.z-2.2],[RING.x-2.2,RING.z+2.2],[RING.x+2.2,RING.z+2.2]])fit(s.clone(true),{x,z,y:H-.3,height:2.1,anchor:'top',shadow:false});}),
  load('ph-industrial-wall-sconce-v1.glb').then(s=>{if(!s)return;for(const sx of [-1,1])fit(s.clone(true),{x:sx*(DW+.65),z:-D2-.14,y:2.2,height:.78,ry:-Math.PI/2});}),
  load('cmd2-tallcab-v1.glb').then(s=>{if(!s)return;for(const x of [10.6,12.1,13.6])fit(s.clone(true),{x,z:LOCKZ,y:FY,height:1.85,ry:Math.PI});}),
  load('cmd2-cooler-v1.glb').then(s=>s&&fit(s,{x:W2-T-.5,z:-D2+T+.8,y:FY,height:1.42,ry:-Math.PI/2})),
  load('cmd2-extinguisher-v1.glb').then(s=>s&&fit(s,{x:-DW-.8,z:-D2+T+.16,y:FY+.25,height:.55})),
  loader.loadAsync(U('boxing-red-shirt-boxer-v1.glb')).then(gl=>{const m=gl.scene;m.position.set(BOXER.x,FY,BOXER.z);m.rotation.y=-Math.PI/2;m.traverse(o=>{if(o.isMesh){o.castShadow=true;o.receiveShadow=true;o.frustumCulled=false;}if(o.isBone&&/HandMiddle3$/.test(o.name))hands.push(o);});m.name='Red-shirted boxer at the heavy bag';G.add(m);boxer=m;
   bMixer=new THREE.AnimationMixer(m);const clip=gl.animations.find(a=>a.name==='Punch_Combo')||gl.animations[0];if(clip){const a=bMixer.clipAction(clip);a.play();}}).catch(e=>console.warn('Boxing club boxer',e)),
 ]);

 /* mirror: one static reflection of the finished room, captured once the models are in */
 const mirror=G.children.find(m=>m.material===M.mirror);
 let mirrorDone=false,assetsIn=false;ready.then(()=>{assetsIn=true;});
 const captureMirror=()=>{mirrorDone=true;try{
  const rt=new THREE.WebGLCubeRenderTarget(512,{type:THREE.HalfFloatType,generateMipmaps:true,minFilter:THREE.LinearMipmapLinearFilter});
  const cam=new THREE.CubeCamera(.1,80,rt);cam.position.set(C.x-4,1.6,C.z);scene.add(cam);
  const was=mirror.visible;mirror.visible=false;cam.update(renderer,scene);mirror.visible=was;scene.remove(cam);
  M.mirror.envMap=rt.texture;M.mirror.envMapIntensity=1;M.mirror.needsUpdate=true;}catch(e){console.warn('Boxing club mirror',e);}};
 /* ---------- lights (only when close) ---------- */
 const lights=[];
 for(const[x,z,i]of[[RING.x,RING.z,26],[-9,-4,14],[-9,5,14],[11,-6,11]]){const l=new THREE.PointLight('#fff0dc',i,22,1.6);l.position.set(x,x===RING.x?4.55:4.7,z);l.visible=false;G.add(l);lights.push(l);}

 /* ---------- walkway from the sidewalk to the front door ---------- */
 const walkMat=entryStone||new THREE.MeshStandardMaterial({color:'#9b8a78',roughness:.6});
 {const len=(C.z-D2)-C.sidewalkZ,g=new THREE.PlaneGeometry(3.2,len).rotateX(-Math.PI/2);const uv=g.attributes.uv;for(let i=0;i<uv.count;i++)uv.setXY(i,uv.getX(i)*3.2/4,uv.getY(i)*len/4);
  const m=new THREE.Mesh(g,walkMat);m.position.set(0,.046,-D2-len/2);m.receiveShadow=true;m.name='Boxing club warm stone entry walkway';G.add(m);
  const step=new THREE.Mesh(new THREE.BoxGeometry(3.2,FY,.5),M.concrete);step.position.set(0,FY/2-.01,-D2-.25);step.receiveShadow=true;G.add(step);}

 /* ---------- walking, collision, height ---------- */
 const L=(x,z)=>[x-C.x,z-C.z];
 const INW=(a,b)=>Math.abs(a)<W2-T-.25&&Math.abs(b)<D2-T-.25;
 const api={root:G,ready,obst,
  contains(x,z){const[a,b]=L(x,z);return Math.abs(a)<W2-T&&Math.abs(b)<D2-T;},
  heightAt(x,z){const[a,b]=L(x,z);if(Math.abs(a)<W2&&Math.abs(b)<D2)return FY;if(Math.abs(a)<1.6&&b<=-D2&&b>-D2-.5)return FY;return null;},
  canWalk(x,z){const[a,b]=L(x,z);if(!(Math.abs(a)<W2+.3&&Math.abs(b)<D2+.3))return null;
   if(b>D2-T-.4&&Math.abs(a-GDX)<GDW-.3)return gp>.85;   // through the open garage door to the beach
   if(INW(a,b))return !obst.some(([ox,oz,w,d])=>Math.abs(a-ox)<w/2+.22&&Math.abs(b-oz)<d/2+.22);
   if(b<-D2+T+.3&&Math.abs(a)<DW-.25)return open>.7;   // through the open doorway only
   return false;},
  get garageOpen(){return gOpen},garageProgress:()=>gp,toggleGarage(){gOpen=!gOpen;try{doorSound?.(gOpen)}catch(e){}},
  update(dt){const p=getPlayer();if(!p)return;const[a,b]=L(p.x,p.z),dist=Math.hypot(a,b);G.visible=dist<460;
   for(const l of lights)l.visible=dist<60;
   if(boxer){boxer.visible=dist<90;if(dist<60&&bMixer){bt+=dt;bMixer.update(Math.min(dt,.1));boxer.updateMatrixWorld(true);
     const bag=bags.find(q=>q.z===BOXER.z);if(bag){hands.forEach((h,i)=>{const w=h.getWorldPosition(new THREE.Vector3());const bx=C.x+BAGX,bz=C.z+bag.z;const d=Math.hypot(w.x-bx,w.z-bz);
      if(d<.3&&w.y>.9&&w.y<2.2&&bt-lastHit[i]>.3){lastHit[i]=bt;bag.vel-=.26+Math.random()*.1;bag.vel2+=(Math.random()-.5)*.12;thud(Math.max(.05,Math.min(.9,1.1-dist/30)));}});}}}
   for(const q of bags){if(!q.ang&&!q.vel&&!q.ang2&&!q.vel2)continue;const k=Math.min(dt,.05);q.vel+=(-9.8/1.25*q.ang-1.6*q.vel)*k;q.ang+=q.vel*k;q.vel2+=(-9.8/1.25*q.ang2-1.6*q.vel2)*k;q.ang2+=q.vel2*k;
    if(Math.abs(q.ang)+Math.abs(q.vel)+Math.abs(q.ang2)+Math.abs(q.vel2)<1e-4){q.ang=q.vel=q.ang2=q.vel2=0;}q.pv.rotation.set(q.ang2,0,q.ang);}
   if(!mirrorDone&&renderer&&assetsIn&&dist<45&&!document.documentElement.classList.contains('zl-loading'))captureMirror();
   const near=Math.abs(a)<3&&b>-D2-4&&b<-D2+3.2;open+=((near?1:0)-open)*Math.min(1,dt*6);
   for(const d of doors)d.leaf.position.x=d.s*(DW/2+open*(DW-.08));
   {const t=gOpen?1:0;if(gp!==t){gp=t>gp?Math.min(1,gp+dt/6):Math.max(0,gp-dt/6);const e=gp*gp*(3-2*gp);gDoor.position.y=GDH/2+e*GDH;}
    /* closing: nobody gets shut in the door line */if(!gOpen&&gp<.9&&b>D2-T-.4&&b<D2+.35&&Math.abs(a-GDX)<GDW){p.z=C.z+(b<D2-T/2?D2-T-.45:D2+.4);}}}
 };
 (globalThis.zercondaIndoorZones||=[]).push((x,z)=>api.contains(x,z));
 globalThis.zBoxGymX=api;
 return api;
}
