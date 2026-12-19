import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export function finishJetHangar(hangar){
 const shell=new T.Group();
 shell.name='Hangar 3 industrial interior';
 hangar.add(shell);
 const batches=new Map();
 const steel=(color,metalness=.46,roughness=.52)=>new T.MeshStandardMaterial({color,metalness,roughness});
 const frame=steel('#31383d'),galvanized=steel('#737b7e',.52,.47),ribs=steel('#565f63',.53,.49);
 const zinc=steel('#a1a29a',.51,.52),rubber=steel('#25292b',.08,.83),yellow=steel('#b58b31',.15,.65);
 const warm=new T.MeshBasicMaterial({color:'#fff1d8',toneMapped:false});
 let seed=578;
 const rand=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 function texture(w,h,paint){
  const canvas=document.createElement('canvas');
  canvas.width=w;canvas.height=h;
  paint(canvas.getContext('2d'),w,h);
  const map=new T.CanvasTexture(canvas);
  map.anisotropy=8;
  map.userData.preserveDetail=true;
  return map;
 }
 function put(w,h,d,x,y,z,material,angle=0){
  const geometry=new T.BoxGeometry(w,h,d).toNonIndexed();
  geometry.rotateZ(angle).translate(x,y,z);
  if(!batches.has(material))batches.set(material,[]);
  batches.get(material).push(geometry);
 }
 const aggregate=texture(1024,1024,(ctx,w,h)=>{
  ctx.fillStyle='#818184';ctx.fillRect(0,0,w,h);
  for(let i=0;i<1800;i++){
   const x=rand()*w,z=rand()*h,r=5+rand()*41;
   const wash=ctx.createRadialGradient(x,z,0,x,z,r);
   wash.addColorStop(0,i%2?'rgba(218,222,225,.046)':'rgba(34,38,40,.04)');wash.addColorStop(1,'transparent');
   ctx.fillStyle=wash;ctx.fillRect(x-r,z-r,2*r,2*r);
  }
  for(let i=0;i<39000;i++){
   ctx.fillStyle=i%3?'#1e1f1f20':'#fff8e326';
   ctx.fillRect(rand()*w,rand()*h,.45+rand()*1.65,.45+rand()*1.32);
  }
  for(let i=0;i<280;i++){
   ctx.strokeStyle=i%2?'#e6e3d72a':'#1b1b1a27';
   ctx.lineWidth=.35+rand()*.9;
   const x=rand()*w,y=rand()*h;
   ctx.beginPath();ctx.moveTo(x,y);ctx.quadraticCurveTo(x+25,y+2,x+50,y+rand()*6-3);ctx.stroke();
  }
 });
 aggregate.colorSpace=T.SRGBColorSpace;
 aggregate.wrapS=aggregate.wrapT=T.RepeatWrapping;
 aggregate.repeat.set(5,3.7);
 const concrete=steel('#e0ddd8',.18,.23);
 concrete.map=aggregate;concrete.bumpMap=aggregate;concrete.bumpScale=.009;
 const floor=new T.Mesh(new T.PlaneGeometry(39.3,26.45),concrete);
 floor.name='Polished concrete aircraft apron';
 floor.rotation.x=-Math.PI/2;floor.position.set(0,.174,-4.51);floor.receiveShadow=true;shell.add(floor);

 const joint=steel('#55544f',.03,.74);
 for(const x of [-15,-10,-5,0,5,10,15])put(.019,.002,26.4,x,.175,-4.51,joint);
 for(const z of [-15,-10,-5,0,5])put(39.28,.002,.018,0,.176,z,joint);
 for(const x of [-3.18,3.18]){
  put(.082,.002,24.75,x,.178,-4.58,yellow);
  put(.31,.004,25.0,x+Math.sign(x)*.24,.178,-4.58,frame);
  for(const offset of [-.125,.125])put(.025,.009,25,x+Math.sign(x)*.24+offset,.182,-4.58,zinc);
  for(let i=0;i<171;i++)put(.230,.006,.024,x+Math.sign(x)*.24,.183,-17+i*.145,ribs);
 }
 // Steel liner assembly. Leave the existing side entrance clear.
 for(const side of [-1,1]){
  for(let i=0;i<101;i++){
   const z=-17.65+i*.35;
   if(side<0&&Math.abs(z+13)<1.12)continue;
   put(.043,9.40,.043,side*19.75,4.90,z,ribs);
  }
  for(const y of [.28,3.28,6.55,9.56]){
   const spans=side<0&&y<3?[[-17.7,-14.04],[-11.95,17.7]]:[[-17.7,17.7]];
   for(const [from,to] of spans)put(.113,.13,to-from,side*19.59,y,(from+to)/2,frame);
  }
  for(const z of [-16.8,-10,-3,4,11,17]){
   put(.22,9.95,.48,side*19.48,5.12,z,frame);
   put(.43,.063,.71,side*19.43,.207,z,galvanized);
   for(const offset of [-.24,.24])put(.065,.046,.065,side*19.36,.256,z+offset,zinc);
  }
 }
 const slope=3.5/20.4, pitch=Math.atan(slope);
 const roofTexture=texture(512,256,(ctx,w,h)=>{
  for(let x=0;x<w;x++){
   const wave=.5+.5*Math.cos(x*Math.PI/8);
   const shade=Math.round(109+29*wave+rand()*4);
   ctx.fillStyle=`rgb(${shade},${shade+2},${shade+2})`;
   ctx.fillRect(x,0,1,h);
  }
  for(let y=0;y<h;y+=96){
   ctx.fillStyle='#343a3d';ctx.fillRect(0,y,w,2);
   ctx.fillStyle='#c4c8c6';ctx.fillRect(0,y+2,w,1);
  }
 });
 roofTexture.colorSpace=T.SRGBColorSpace;
 roofTexture.wrapS=roofTexture.wrapT=T.RepeatWrapping;
 roofTexture.repeat.set(2.4,2);
 const roofSteel=steel('#e3e5e1',.39,.54);
 roofSteel.map=roofTexture;roofSteel.bumpMap=roofTexture;roofSteel.bumpScale=.023;
 for(const side of [-1,1]){
  const liner=new T.Mesh(new T.PlaneGeometry(20.24,35.9),roofSteel);
  liner.rotation.order='ZYX';liner.rotation.x=Math.PI/2;liner.rotation.z=-side*pitch;
  liner.position.set(side*10.09,11.76,0);shell.add(liner);
  for(const x of [3.1,7,11,15,18.5])
   put(.133,.12,35.1,side*x,13.49-slope*x,0,galvanized);
  for(const z of [-15.8,-9.5,-3.1,3.35,10,16.7]){
   put(20.42,.26,.15,side*10.13,11.58,z,frame,-side*pitch);
   for(const dy of [-.144,.144])put(20.4,.055,.32,side*10.13,11.58+dy,z,frame,-side*pitch);
  }
 }
 for(const z of [-13,-4.8,3.4])for(const x of [-11.1,0,11.1]){
  const y=12.73-slope*Math.abs(x);
  for(const dx of [-.47,.47])put(.038,.63,.038,x+dx,y+.34,z,frame);
  put(1.53,.16,.85,x,y,z,frame);
  for(const dx of [-.35,.35])put(.58,.024,.71,x+dx,y-.089,z,warm);
  const lamp=new T.SpotLight('#fff2de',x===0?140:165,18,.92,.88,2);
  lamp.position.set(x,y-.11,z);lamp.target.position.set(x,.17,z+.35);
  shell.add(lamp,lamp.target);
 }
 for(const side of [-1,1])for(const z of [-8,1.6]){
  put(.18,.43,.23,side*19.45,4.7,z,frame);
  put(.048,.33,.17,side*19.345,4.7,z,warm);
  const lamp=new T.SpotLight('#ffe1ba',29,8,.83,.84,2);
  lamp.position.set(side*19.22,4.65,z);lamp.target.position.set(side*18,.18,z);
  shell.add(lamp,lamp.target);
 }

 const doorSurface=texture(768,384,(ctx,w,h)=>{
  const grad=ctx.createLinearGradient(0,0,0,h);
  for(const [s,c] of [[0,'#494b4b'],[.035,'#777a79'],[.17,'#838683'],[.51,'#777b7c'],[.94,'#646769'],[1,'#3a3e40']])grad.addColorStop(s,c);
  ctx.fillStyle=grad;ctx.fillRect(0,0,w,h);
  for(let i=0;i<4900;i++){
   ctx.fillStyle=i%2?'#d1d5d018':'#23282a20';
   ctx.fillRect(rand()*w,rand()*h,3+rand()*35,.6+rand()*1.1);
  }
 });
 doorSurface.colorSpace=T.SRGBColorSpace;
 // Owner: the big sectional door opens and closes - it rolls up behind the header (anything above it is not drawn).
 const door=new T.Group();door.name='Hangar 3 sectional door';door.userData.zKeepShown=true;shell.add(door);
 const doorBatches=new Map();
 const dput=(w,h,d,x,y,z,material)=>{const geometry=new T.BoxGeometry(w,h,d).toNonIndexed();geometry.translate(x,y,z);if(!doorBatches.has(material))doorBatches.set(material,[]);doorBatches.get(material).push(geometry)};
 const rollUp=m=>{const prev=m.onBeforeCompile;m.onBeforeCompile=(sh,r)=>{prev&&prev(sh,r);
  sh.vertexShader=sh.vertexShader.replace('#include <common>','#include <common>\nvarying float zDoorY;').replace('#include <project_vertex>','zDoorY=(modelMatrix*vec4(transformed,1.0)).y;\n#include <project_vertex>');
  sh.fragmentShader=sh.fragmentShader.replace('#include <common>','#include <common>\nvarying float zDoorY;').replace('#include <clipping_planes_fragment>','#include <clipping_planes_fragment>\nif(zDoorY>9.0)discard;')};
  m.customProgramCacheKey=()=>'hangar-door-roll';return m};
 const doorFrame=rollUp(frame.clone()),doorZinc=rollUp(zinc.clone());
 const shutter=steel('#ebede9',.34,.39);
 shutter.map=doorSurface;shutter.bumpMap=doorSurface;shutter.bumpScale=.015;
 const glazing=new T.MeshPhysicalMaterial({color:'#abcdde',metalness:.05,roughness:.14,transparent:true,opacity:.24,depthWrite:false});
 rollUp(shutter);rollUp(glazing);
 for(const [start,end] of [[.12,3.37],[4.14,8.91]]){
  const count=end>8?5:4;
  for(let row=0;row<count;row++){
   const height=(end-start)/count;
   dput(32.58,height-.026,.22,0,start+(row+.5)*height,-18.31,shutter);
   dput(32.60,.041,.075,0,start+row*height,-18.162,doorFrame);
  }
 }
 for(const y of [3.36,4.145,8.94])dput(32.66,.103,.235,0,y,-18.30,doorFrame);
 for(let i=0;i<=12;i++){
  const x=-16.28+i*(32.56/12);
  dput(.083,8.8,.092,x,4.53,-18.155,doorFrame);
  for(const y of [.68,2.14,3.20,4.42,6.06,7.85,8.63])dput(.031,.038,.016,x,y,-18.103,doorZinc);
 }
 for(let i=0;i<12;i++)dput(2.63,.70,.028,-14.9233+i*(32.56/12),3.76,-18.30,glazing);
 // Door control on the dark wall left of the door: OPEN (green) and CLOSE (red) push buttons.
 {const panel=new T.Group();panel.name='Hangar door control';panel.position.set(-17.55,1.36,-17.92);shell.add(panel);
  const face=texture(256,384,(ctx,w,h)=>{ctx.fillStyle='#c9a227';ctx.fillRect(0,0,w,h);ctx.fillStyle='#1d1f20';ctx.fillRect(14,14,w-28,h-28);
   ctx.fillStyle='#e9e4d6';ctx.font='700 30px Arial';ctx.textAlign='center';ctx.fillText('HANGAR',w/2,58);ctx.fillText('DOOR',w/2,92);
   ctx.font='700 26px Arial';ctx.fillStyle='#7ee08f';ctx.fillText('\u25B2 OPEN',w/2,250);ctx.fillStyle='#ff7a6e';ctx.fillText('\u25BC CLOSE',w/2,352)});
  face.colorSpace=T.SRGBColorSpace;
  const body=new T.Mesh(new T.BoxGeometry(.24,.36,.07),steel('#3b4246',.4,.55));body.position.z=.035;panel.add(body);
  const front=new T.Mesh(new T.PlaneGeometry(.22,.33),new T.MeshStandardMaterial({map:face,roughness:.5}));front.position.z=.0705;panel.add(front);
  for(const [y,color] of [[.0,'#27c24a'],[-.105,'#d0302a']]){
   const ring=new T.Mesh(new T.CylinderGeometry(.034,.034,.012,24),steel('#9aa0a3',.7,.35));ring.rotation.x=Math.PI/2;ring.position.set(0,y,.077);panel.add(ring);
   const cap=new T.Mesh(new T.CylinderGeometry(.026,.026,.02,24),new T.MeshStandardMaterial({color,roughness:.35,emissive:color,emissiveIntensity:.25}));cap.rotation.x=Math.PI/2;cap.position.set(0,y,.087);panel.add(cap);
  }
  const conduit=new T.Mesh(new T.CylinderGeometry(.012,.012,7.4,10),steel('#5a6266',.5,.5));conduit.position.set(.09,.18+3.7,.02);panel.add(conduit);
  shell.userData.hangarDoor={group:door,panelLocal:new T.Vector3(-17.55,1.36,-17.84),travel:8.9};}
 for(const x of [-16.47,16.47])put(.28,9.18,.31,x,4.64,-18.14,frame);
 put(32.82,.29,.32,0,9.105,-18.12,frame);

 const opacityMap=texture(128,128,(ctx,w,h)=>{
  const g=ctx.createRadialGradient(w/2,h/2,4,w/2,h/2,62);
  g.addColorStop(0,'#ffffff');g.addColorStop(.35,'#b6b6b6');g.addColorStop(1,'#000000');
  ctx.fillStyle=g;ctx.fillRect(0,0,w,h);
 });
 const contact=new T.MeshBasicMaterial({color:'#151414',alphaMap:opacityMap,transparent:true,opacity:.53,depthWrite:false});
 const sheen=new T.MeshBasicMaterial({color:'#fce9c3',alphaMap:opacityMap,transparent:true,opacity:.20,depthWrite:false,blending:T.AdditiveBlending});
 function decal(material,w,d,x,z,y){
  const mesh=new T.Mesh(new T.PlaneGeometry(w,d),material);
  mesh.rotation.x=-Math.PI/2;mesh.position.set(x,y,z);shell.add(mesh);
 }
 /* owner: one continuous hangar floor (no polished pads or sheen patches) */for(const center of [-8.7,8.7]){
  /* wheel chocks are placed against the real tyres by the runtime once the jets load */
 }
 for(const [material,parts] of doorBatches){
  const mesh=new T.Mesh(mergeGeometries(parts),material);
  mesh.receiveShadow=!material.isMeshBasicMaterial;mesh.userData.zKeepShown=true;
  door.add(mesh);
  parts.forEach(geometry=>geometry.dispose());
 }
 for(const [material,parts] of batches){
  const mesh=new T.Mesh(mergeGeometries(parts),material);
  mesh.receiveShadow=!material.isMeshBasicMaterial;
  shell.add(mesh);
  parts.forEach(geometry=>geometry.dispose());
 }
 return shell;
}
