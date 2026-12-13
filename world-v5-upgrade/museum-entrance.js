import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';

export function createMuseumEntrance(parent,{doors,colliders}){
 const root=new T.Group();
 root.name='Museum entrance · stone, brass and exhibit banners';
 root.position.z=45.58;
 root.rotation.y=Math.PI;
 parent.add(root);
 const standard=(color,roughness,metalness=0)=>new T.MeshStandardMaterial({color,roughness,metalness});
 const brass=standard('#a77c38',.32,.64),steel=standard('#191e20',.42,.35),planter=standard('#242827',.43,.18);
 const glassGlow=new T.MeshBasicMaterial({color:'#ffe4a5',toneMapped:false});
 function box(w,h,d,x,y,z,material,group=root){
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),material);
  mesh.position.set(x,y,z);group.add(mesh);return mesh;
 }
 function canvas(w,h){
  const image=document.createElement('canvas');image.width=w;image.height=h;
  return [image,image.getContext('2d')];
 }
 function texture(image){
  const map=new T.CanvasTexture(image);map.colorSpace=T.SRGBColorSpace;map.anisotropy=4;
  return map;
 }
 function art(w,h,x,y,z,map){
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),new T.MeshBasicMaterial({map,toneMapped:false,transparent:true,depthWrite:false}));
  mesh.position.set(x,y,z);root.add(mesh);return mesh;
 }
 const [stoneImage,stone]=canvas(512,256);
 let seed=652;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 stone.fillStyle='#252220';stone.fillRect(0,0,512,256);
 for(let row=0;row<8;row++){
  for(let col=-1;col<5;col++){
   const x=col*128+row%2*64,y=row*32,v=Math.floor(55+random()*21);
   const shade=stone.createLinearGradient(0,y,0,y+32);
   shade.addColorStop(0,`rgb(${v+19},${v+16},${v+11})`);
   shade.addColorStop(.19,`rgb(${v+4},${v+1},${v-3})`);
   shade.addColorStop(1,`rgb(${v-11},${v-13},${v-16})`);
   stone.fillStyle=shade;stone.fillRect(x+1,y+1,125,29);
  }
 }
 for(let i=0;i<8500;i++){
  const x=random()*512,y=random()*256;
  stone.fillStyle=i%2?'#d7bc9d18':'#100d0a30';stone.fillRect(x,y,1+random()*4,1+random());
 }
 const stoneMap=texture(stoneImage);stoneMap.wrapS=stoneMap.wrapT=T.RepeatWrapping;
 const wall=new T.MeshStandardMaterial({map:stoneMap,roughness:.89,emissive:'#8c7865',emissiveMap:stoneMap,emissiveIntensity:.45});
 function panel(x,y,w,h,z=0){
  const mesh=new T.Mesh(new T.PlaneGeometry(w,h),wall);
  const uv=mesh.geometry.attributes.uv;
  for(let i=0;i<uv.count;i++)uv.setXY(i,(x+w*(uv.getX(i)-.5))/8,(y+h*(uv.getY(i)-.5))/2.8);
  mesh.position.set(x,y,z);root.add(mesh);
 }
 // Use the original mullion positions and leave the three glazed openings clear.
 for(const side of [-1,1]){
  panel(side*6.35,9.065,5.3,15.25);
  panel(side*16.36,9.065,8.53,15.25);
  panel(side*10.55,2.24,3.1,1.60);
  panel(side*10.55,14.045,3.1,5.29);
  for(const edge of [9,12.1])box(.14,8.42,.13,side*edge,7.22,.06,steel);
  for(const y of [3.04,5.13,7.22,9.31,11.4])box(3.12,.12,.13,side*10.55,y,.06,steel);
  box(.105,8.4,.12,side*10.55,7.22,.06,steel);
  box(.24,10,.24,side*3.72,6.44,.13,steel);
  box(.10,9.82,.08,side*3.56,6.46,.08,brass);
 }
 panel(0,14.19,7.4,5);
 for(const y of [4.76,6.26,8.91,11.39])box(7.45,.17,.19,0,y,.1,steel);
 box(.11,6.5,.14,0,8.07,.08,steel);
 box(40.8,.22,.20,0,16.4,.1,steel);
 for(const {pivot,side} of doors){
  const x=-side*1.16;
  box(.115,.89,.15,x,1.55,-.14,brass,pivot);
  for(const y of [1.15,1.95])box(.12,.12,.19,x,y,-.08,brass,pivot);
 }
 const [crest,c]=canvas(1024,380);
 const gild=c.createLinearGradient(0,30,0,360);
 for(const [p,color] of [[0,'#fff0ad'],[.17,'#dcab54'],[.37,'#9d601e'],[.53,'#ffe3a0'],[.73,'#e4a947'],[.91,'#f8d287'],[1,'#9a5f20']])gild.addColorStop(p,color);
 c.fillStyle=gild;c.strokeStyle='#4c2810';c.lineWidth=4;
 c.shadowColor='#130c06';c.shadowOffsetY=5;c.shadowBlur=8;
 const shape=points=>{c.beginPath();points.forEach(([x,y],i)=>i?c.lineTo(x,y):c.moveTo(x,y));c.closePath();c.stroke();c.fill();};
 shape([[378,83],[512,24],[646,83],[636,94],[388,94]]);
 c.fillRect(390,97,244,10);c.fillRect(385,184,254,9);c.fillRect(371,196,282,9);
 for(let x=405;x<=610;x+=41){c.fillRect(x-6,110,24,8);c.fillRect(x,122,12,55);c.fillRect(x-5,177,22,6);}
 for(const side of [-1,1]){
  c.save();c.translate(512,0);c.scale(side,1);
  c.beginPath();c.moveTo(165,200);c.quadraticCurveTo(250,174,268,53);c.lineWidth=4;c.strokeStyle='#d4a45b';c.stroke();
  for(let i=0;i<8;i++){
   const f=i/7,x=171+96*Math.sin(f*1.42),y=194-f*139;
   for(const turn of [-.88,.68]){c.save();c.translate(x,y);c.rotate(turn-f*.7);c.beginPath();c.ellipse(0,-10,6,15,0,0,Math.PI*2);c.fill();c.restore();}
  }
  c.restore();
 }
 c.textAlign='center';c.textBaseline='middle';c.strokeStyle='#4c2810';
 for(const [label,y,font] of [['ZERCONDA',244,'bold 69px Georgia, serif'],['MUSEUM',326,'bold 111px Georgia, serif']]){
  c.font=font;c.strokeText(label,512,y,930);c.fillText(label,512,y,930);
 }
 box(14.15,4.88,.63,0,13.94,.34,steel);
 panel(0,13.94,14.12,4.85,.657);
 art(13.8,5.12,0,13.82,.67,texture(crest));

 const [halo,gradient]=canvas(128,128);
 const fade=gradient.createRadialGradient(64,64,3,64,64,64);
 fade.addColorStop(0,'rgba(255,178,81,.53)');fade.addColorStop(.42,'rgba(243,154,59,.23)');fade.addColorStop(1,'rgba(243,154,59,0)');
 gradient.fillStyle=fade;gradient.fillRect(0,0,128,128);
 const haloMap=texture(halo);
 function wash(x,y,w,h){
  const mesh=art(w,h,x,y,.017,haloMap);
  mesh.material.blending=T.AdditiveBlending;
 }
 function banner(x,file,labels){
  const [image,ctx]=canvas(512,1024);
  const map=texture(image);
  function paint(picture){
   ctx.fillStyle='#141d23';ctx.fillRect(0,0,512,1024);
   if(picture){
    if(x<0){
     const scale=Math.max(478/picture.width,510/picture.height),w=picture.width*scale,h=picture.height*scale;
     ctx.save();ctx.beginPath();ctx.rect(17,18,478,515);ctx.clip();ctx.drawImage(picture,256-w/2,268-h/2,w,h);ctx.restore();
    }else{
     const moon=ctx.createRadialGradient(268,165,45,268,165,172);
     moon.addColorStop(0,'#f7e9ca');moon.addColorStop(.66,'#b7c4cd');moon.addColorStop(.7,'#394b5b');moon.addColorStop(1,'#141d23');
     ctx.fillStyle=moon;ctx.fillRect(18,18,476,490);
     const scale=Math.min(410/picture.width,445/picture.height),w=picture.width*scale,h=picture.height*scale;
     ctx.drawImage(picture,256-w/2,42,w,h);
    }
   }
   const fade=ctx.createLinearGradient(0,398,0,581);
   fade.addColorStop(0,'#141d2300');fade.addColorStop(1,'#141d23');
   ctx.fillStyle=fade;ctx.fillRect(0,398,512,185);
   ctx.strokeStyle='#c39c54';ctx.lineWidth=5;ctx.strokeRect(13,14,486,996);
   ctx.lineWidth=2;ctx.strokeRect(23,24,466,976);
   ctx.textAlign='center';ctx.fillStyle='#f1d591';ctx.font='bold 57px Georgia, serif';
   labels.forEach((label,i)=>ctx.fillText(label,256,655+i*74,443));
   ctx.fillRect(118,935,276,2);
   map.needsUpdate=true;
  }
  paint();
  const imageURL=new URL(file,import.meta.url).href;
  new T.ImageLoader().load(imageURL,paint);
  art(4.8,9.58,x,8.9,.15,map);
  for(const y of [4.07,13.73]){
   const rod=new T.Mesh(new T.CylinderGeometry(.10,.10,5.17,10),brass);
   rod.rotation.z=Math.PI/2;rod.position.set(x,y,.22);root.add(rod);
   for(const sign of [-1,1]){
    const finial=new T.Mesh(new T.SphereGeometry(.17,10,6),brass);
    finial.position.set(x+sign*2.6,y,.22);root.add(finial);
   }
  }
  wash(x,14.75,6.4,3.3);
 }
 banner(-15.8,'./assets/home-mountain-lake-v464.jpg',['HISTORY','PEOPLE','SURVIVAL']);
 banner(15.8,'./assets/varus-specimen.webp',['THE VIRUS','OUTBREAK','2036']);

 const leaves=Array.from({length:3},(_,i)=>new T.MeshStandardMaterial({color:['#496837','#729447','#9ba951'][i],roughness:.72,side:T.DoubleSide}));
 for(const side of [-1,1]){
  const x=side*6.25;
  wash(x,6.4,4.9,6.4);
  box(.83,2.65,.20,x,6.38,.23,steel);
  box(.53,2.11,.20,x,6.38,.38,glassGlow);
  for(const edge of [-1,1]){
   box(.12,2.30,.14,x+edge*.31,6.38,.49,brass);
   box(.81,.18,.33,x,6.38+edge*1.16,.35,brass);
  }
  const pot=new T.Mesh(new T.CylinderGeometry(.87,.57,1.55,16),planter);
  pot.position.set(x,2.215,1.12);root.add(pot);
  const rim=new T.Mesh(new T.TorusGeometry(.81,.065,7,18),brass);
  rim.rotation.x=Math.PI/2;rim.position.set(x,2.98,1.12);root.add(rim);
  for(let i=0;i<13;i++){
   const angle=i*2.399,h=1+random()*.85,swing=.65+random()*.7;
   const geometry=new T.BufferGeometry(),positions=[],indices=[];
   for(let step=0;step<=8;step++){
    const t=step/8,w=.22*Math.sin(Math.PI*t),y=2.9+h*Math.sin(t*1.88),d=swing*t;
    for(const edge of [-1,1])positions.push(edge*w,y,d);
    if(step){const j=step*2;indices.push(j-2,j-1,j,j-1,j+1,j);}
   }
   geometry.setAttribute('position',new T.Float32BufferAttribute(positions,3));geometry.setIndex(indices);geometry.computeVertexNormals();
   const leaf=new T.Mesh(geometry,leaves[i%leaves.length]);leaf.rotation.y=angle;leaf.position.set(x,0,1.12);root.add(leaf);
  }
  colliders.push({x:-x,z:44.46,w:1.65,d:1.65});
 }
 for(const x of [-2.65,0,2.65]){
  wash(x,11.28,3.4,1.45);
  const downlight=new T.Mesh(new T.CylinderGeometry(.135,.135,.045,12),glassGlow);
  downlight.position.set(x,11.49,.43);root.add(downlight);
 }

 // Batch stationary opaque pieces only; the door pulls follow their existing hinges.
 const batches=new Map();
 for(const mesh of root.children){
  if(mesh.material.transparent)continue;
  const batch=batches.get(mesh.material)||[];
  batch.push(mesh);batches.set(mesh.material,batch);
 }
 for(const [material,batch] of batches){
  if(batch.length<2)continue;
  const pieces=batch.map(mesh=>{mesh.updateMatrix();return mesh.geometry.clone().applyMatrix4(mesh.matrix);});
  const geometry=mergeGeometries(pieces);
  pieces.forEach(piece=>piece.dispose());
  if(!geometry)continue;
  for(const mesh of batch){root.remove(mesh);mesh.geometry.dispose();}
  root.add(new T.Mesh(geometry,material));
 }
 return root;
}
