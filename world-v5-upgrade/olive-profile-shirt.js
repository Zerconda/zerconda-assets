import {BufferAttribute, MathUtils, Matrix3, Matrix4, SkinnedMesh, Vector3} from "three";
import {fitProfileDenimHems} from "./profile-denim-fit.js?v=20261205-wardrobe-tailoring";
import {clipStarterSurface} from "./starter-profile-head.js?v=20261206-fitted-clothing";
import {poseMaleProfileArms} from "./male-profile-standing-arms.js?v=20261208-v271";
import {setStarterArmOutfit} from "./starter-profile-hands.js?v=20261205-anatomy-arm";
import {avatarBaseModel} from "./avatar-presets.js?v=20261208-v271";

export const profileOliveShirtAsset="./assets/olive-profile-long-sleeve.glb";
export const profileLongSleeveShirtAsset="./assets/profile-long-sleeve-jersey-matte.glb";
export const profileDenimPantsAsset="./assets/profile-straight-leg-denim.glb";

const fittedByRoot=new WeakMap();
const physicalSleeves=new WeakMap();
const component=["getX","getY","getZ","getW"];
const names={shirt:"Fitted Olive Long-sleeve Shirt",pants:"Fitted Uploaded Denim Pants"};
const oldShirts=/^(?:option742_top_(?:tee|long)|Uploaded Wardrobe (?:tee|long|arms))$/;
const oldPants=/^(?:option742_bottom_(?:jeans|shorts)|Uploaded Wardrobe (?:pants|shorts|legs))$/;
// These avatars have cuffs baked into their original body meshes.
const nativeCuffOverlap={classic:.022,"resident-1":.024,"resident-3":.021,"resident-6":.040,"resident-8":.024};
const roleAliases={pelvis:"pelvis",spine01:"spine",spine02:"spine1",spine03:"spine2",neck01:"neck"};

function role(name) {
 const clean=name.toLowerCase().replace(/[ _]/g,"").replace(/^bip0?1/,"");
 return roleAliases[clean]||clean;
}

function findBody(root) {
 let body,priority=-1;
 root.traverse(mesh=>{
  if(!mesh.isSkinnedMesh||mesh.userData.profileScanClothing||/profile head|FittedScanHead|starter head|fitted starter hand|Uploaded Wardrobe|option742_|Hair|Eyes/i.test(mesh.name))return;
  if([mesh.material].flat().some(material=>material?.name==="Fitted Scan Face"))return;
  if(!mesh.geometry.index||!mesh.geometry.attributes.skinWeight)return;
  if(!mesh.skeleton.bones.some(bone=>role(bone.name)==="lupperarm"))return;
  const candidate=/^(?:Body|Profile[_ ]Scan|Reference_main_character_v181)$/i.test(mesh.name)?1:0;
  if(candidate>priority || candidate===priority&&mesh.geometry.attributes.position.count>body.geometry.attributes.position.count){
   body=mesh;priority=candidate;
  }
 });
 return body;
}

function restRig(mesh) {
 const points=new Map();
 const indices=new Map();
 const inverseBind=mesh.bindMatrix.clone().invert();
 const boneRoles=mesh.skeleton.bones.map((bone,index)=>{
  const key=role(bone.name);
  const bind=mesh.skeleton.boneInverses[index].clone().invert();
  const point=new Vector3().setFromMatrixPosition(bind).applyMatrix4(inverseBind);
  points.set(key,point);
  indices.set(key,index);
  return key;
 });
 const pelvis=points.get("pelvis");
 const neck=points.get("neck")??points.get("spine2");
 const left=points.get("lupperarm")??points.get("lthigh");
 const right=points.get("rupperarm")??points.get("rthigh");
 if(!pelvis||!left||!right)return;
 const width=left.clone().sub(right);
 const pantsHeight=points.get("lcalf") ? left.distanceTo(points.get("lcalf"))*1.46 : 0;
 const up=neck ? neck.clone().sub(pelvis) : new Vector3(0,pantsHeight,0);
 if(up.length()<.20||width.length()<.10)return;
 const height=up.length();
 up.normalize();
 width.addScaledVector(up,-width.dot(up)).normalize();
 const forward=width.clone().cross(up).normalize();
 return {points,indices,boneRoles,origin:pelvis,up,width,forward,height};
}

function framePoint(frame,point,output) {
 output.copy(point).sub(frame.origin);
 const x=output.dot(frame.width),y=output.dot(frame.up),z=output.dot(frame.forward);
 return output.set(x,y,z);
}

function clipGarmentSurface(geometry,distances,minimumRemoved) {
 const separated=Object.entries(geometry.attributes).filter(([,attribute])=>attribute.isInterleavedBufferAttribute||attribute.normalized);
 const source=separated.length ? geometry.clone() : geometry;
 for(const [name,attribute] of separated){
  const Type=name==="skinIndex" ? Uint16Array : Float32Array;
  const array=new Type(attribute.count*attribute.itemSize);
  for(let vertex=0;vertex<attribute.count;vertex++)for(let slot=0;slot<attribute.itemSize;slot++){
   array[vertex*attribute.itemSize+slot]=attribute[component[slot]](vertex);
  }
  source.setAttribute(name,new BufferAttribute(array,attribute.itemSize));
 }
 const clipped=clipStarterSurface(source,distances,{},minimumRemoved,true);
 if(source!==geometry)source.dispose();
 return clipped;
}

function percentile(values,p) {
 if(!values.length)return 0;
 values.sort((a,b)=>a-b);
 return values[Math.floor((values.length-1)*p)];
}

function widthOfTorso(mesh,rig,pants) {
 const {position,skinIndex,skinWeight}=mesh.geometry.attributes;
 const sample=new Vector3(), local=new Vector3();
 const width=[],front=[],back=[];
 for(let i=0;i<position.count;i++){
  let torso=0;
  for(const channel of component){
   if(/^(?:pelvis|spine[12]?)$/.test(rig.boneRoles[skinIndex[channel](i)]))torso+=skinWeight[channel](i);
  }
  if(torso<.55)continue;
  framePoint(rig,sample.fromBufferAttribute(position,i),local);
  if(local.y<(pants ? -.16 : .025)*rig.height || local.y>(pants ? .15 : .83)*rig.height)continue;
  width.push(Math.abs(local.x));
  front.push(Math.max(0,local.z));back.push(Math.max(0,-local.z));
 }
 return [percentile(width,.99),percentile(front,.981),percentile(back,.981)];
}

function boneSegments(rig,slot) {
 const segments=new Map();
 const keys=slot==="shirt" ? ["upperarm","forearm","hand"] : ["thigh","calf","foot"];
 for(const side of ["l","r"]){
  for(let i=0;i<keys.length-1;i++){
   const first=rig.points.get(side+keys[i]),last=rig.points.get(side+keys[i+1]);
   if(!first||!last)continue;
   const axis=last.clone().sub(first);
   const length=axis.length();
   if(length<.04)continue;
   axis.divideScalar(length);
   const front=rig.forward.clone().addScaledVector(axis,-rig.forward.dot(axis)).normalize();
   const other=axis.clone().cross(front).normalize();
   const segment={first,axis,length,front,other};
   segments.set(side+keys[i],segment);
   if(i===keys.length-2)segments.set(side+keys.at(-1),segment);
  }
 }
 return segments;
}

function segmentWidths(mesh,rig,segments) {
 const samples=new Map([...segments.values()].map(segment=>[segment,{depth:[],width:[]}]));
 const {position,skinIndex,skinWeight}=mesh.geometry.attributes;
 const point=new Vector3(), relative=new Vector3();
 for(let vertex=0;vertex<position.count;vertex++){
  for(const channel of component){
   if(skinWeight[channel](vertex)<.50)continue;
   const segment=segments.get(rig.boneRoles[skinIndex[channel](vertex)]);
   if(!segment)continue;
   relative.copy(point.fromBufferAttribute(position,vertex)).sub(segment.first);
   const t=relative.dot(segment.axis)/segment.length;
   if(t<.13||t>.87)continue;
   const result=samples.get(segment);
   result.depth.push(Math.abs(relative.dot(segment.front)));
   result.width.push(Math.abs(relative.dot(segment.other)));
  }
 }
 return new Map([...samples].map(([segment,value])=>[segment,[percentile(value.depth,.96),percentile(value.width,.96)]]));
}

function fittedGarment(root,body,asset,slot,target,modelId) {
 let donor;
 asset?.scene?.traverse(mesh=>{if(!donor&&mesh.isSkinnedMesh&&mesh.geometry.index)donor=mesh});
 if(!donor)return;
 const suppliedShirt=slot==="shirt"&&(donor.userData.sourceShirt==="eliascoptere-long-sleeve"||donor.name==="Source_Long_Sleeve_Shirt");
 const source=restRig(donor);
 if(!source)return;
 const sourceSegments=boneSegments(source,slot),targetSegments=boneSegments(target,slot);
 if(!sourceSegments.size||sourceSegments.size!==targetSegments.size)return;
 const sourceWidths=segmentWidths(donor,source,sourceSegments),targetWidths=segmentWidths(body,target,targetSegments);
 const {position,skinIndex,skinWeight}=donor.geometry.attributes;
 const torsoA=widthOfTorso(donor,source,slot==="pants"),torsoB=widthOfTorso(body,target,slot==="pants");
 const ratio=(wanted,actual,clearance,fallback)=>actual>.025 && wanted>.025 ? MathUtils.clamp((wanted+clearance)/actual,.67,1.68) : fallback;
 const heightRatio=target.height/source.height;
 const torso=torsoA.map((size,i)=>ratio(torsoB[i],size,.016,heightRatio));
 const shoulders=rig=>rig.points.get("lupperarm").distanceTo(rig.points.get("rupperarm"));
 const shoulderRatio=slot==="shirt" ? ratio(shoulders(target),shoulders(source),.012,heightRatio) : 1;
 const segmentFit=new Map([...sourceSegments].map(([key,from])=>{
  const to=targetSegments.get(key);
  const fromWidth=sourceWidths.get(from),toWidth=targetWidths.get(to);
  return [key,{from,to,depth:ratio(toWidth[0],fromWidth[0],.011,heightRatio),width:ratio(toWidth[1],fromWidth[1],.011,heightRatio)}];
 }));
 const vertices=new Float32Array(position.count*3),indices=new Uint16Array(position.count*4),weights=new Float32Array(position.count*4);
 const point=new Vector3(), sum=new Vector3(), mapped=new Vector3(), torsoPoint=new Vector3(), local=new Vector3(), relative=new Vector3();
 const fallback=target.indices.get("spine2")??target.indices.get("pelvis");
 let hem=Infinity,waist=-Infinity;
 for(let vertex=0;vertex<position.count;vertex++){
  point.fromBufferAttribute(position,vertex);
  framePoint(source,point,local);
  const torsoWidth=slot==="shirt" ? MathUtils.lerp(torso[0],shoulderRatio,MathUtils.smoothstep(local.y/source.height,.54,.84)) : torso[0];
  torsoPoint.copy(target.origin).addScaledVector(target.width,local.x*torsoWidth)
   .addScaledVector(target.up,local.y*heightRatio)
   .addScaledVector(target.forward,local.z*(local.z>0?torso[1]:torso[2]));
  sum.set(0,0,0);
  let total=0, bodyBlend=0;
  for(const [slotIndex,channel] of component.entries()){
   const key=source.boneRoles[skinIndex[channel](vertex)];
   const amount=skinWeight[channel](vertex);
   if(!amount)continue;
   const fit=segmentFit.get(key);
   if(fit){
    const {from,to}=fit;
    relative.copy(point).sub(from.first);
    const axial=relative.dot(from.axis)/from.length;
    mapped.copy(to.first).addScaledVector(to.axis,axial*to.length)
     .addScaledVector(to.front,relative.dot(from.front)*fit.depth)
     .addScaledVector(to.other,relative.dot(from.other)*fit.width);
    if(key.endsWith("upperarm"))mapped.lerp(torsoPoint,1-MathUtils.smoothstep(axial,-.06,.26));
    if(key.endsWith("thigh"))mapped.lerp(torsoPoint,1-MathUtils.smoothstep(axial,-.07,.21));
   }else{
    mapped.copy(torsoPoint);
    bodyBlend+=amount;
   }
   sum.addScaledVector(mapped,amount);
   indices[vertex*4+slotIndex]=target.indices.get(key)??fallback;
   weights[vertex*4+slotIndex]=amount;
   total+=amount;
  }
  if(total<.001)return;
  sum.divideScalar(total).toArray(vertices,vertex*3);
  for(let channel=0;channel<4;channel++)weights[vertex*4+channel]/=total;
  const y=framePoint(target,sum,local).y;
  if(bodyBlend>.64){hem=Math.min(hem,y);waist=Math.max(waist,y);}
 }
 if(slot==="shirt"&&modelId==="profile-4"&&!suppliedShirt)fitOptionFourOliveCollar(vertices,target);
 if(slot==="pants")waist=fitProfileDenimHems({body,target,vertices,indices,weights,targetSegments,modelId})??waist;
 const starterShirt=suppliedShirt&&body.name==="Reference_main_character_v181";
 if(suppliedShirt){
  if(modelId==="resident-10")fitOptionThreeCrewOpening(root,body,donor,vertices,target);
  if(starterShirt||["resident-10","profile-4","profile-5"].includes(modelId))fitLongSleeveUpperArms(body,vertices,indices,weights,target,targetSegments);
  if(starterShirt)fitStarterShirtTorso(body,vertices,indices,weights,target);
  if(starterShirt||modelId==="resident-10")fitContinuousShirtSleeves(root,body,vertices,indices,weights,target);
  if(starterShirt)relaxHeroSleeveJunction(root,body,donor.geometry,vertices,indices,weights);
  hem=fitSuppliedShirtHem(body,target,vertices,indices,weights,hem,modelId);
 }
 const cuffs=slot==="shirt" ? alignCuffs(body,vertices,indices,weights,target,targetSegments,suppliedShirt,modelId,starterShirt) : null;
 // Settle the shell last so cuff alignment cannot push the sleeve back out.
 const restBody=fittedByRoot.get(root)?.original??body.geometry;
 // A body modelled with its own clothes (Option 1's cargo pants) would press
 // its pockets through the denim; the mask already removes that layer.
 const clothedBody=[body.material].flat().some(material=>/clothing/i.test(material?.name??""));
 if(restBody.index&&donor.geometry.index&&!(clothedBody&&slot==="pants"))conformGarmentToBody(restBody,donor.geometry,vertices,indices,weights,target,slot,hem,slot==="shirt" ? fittedArmSurfaces(root,body,target) : null)();
 const geometry=donor.geometry.clone();
 geometry.setAttribute("position",new BufferAttribute(vertices,3));
 geometry.setAttribute("skinIndex",new BufferAttribute(indices,4));
 geometry.setAttribute("skinWeight",new BufferAttribute(weights,4));
 geometry.computeVertexNormals();
 geometry.computeBoundingSphere();
 const material=donor.material.clone();

 material.userData.uploadedWardrobeSharedTextures=true;
 const mesh=new SkinnedMesh(geometry,material);
 mesh.name=names[slot];
 mesh.userData.profileScanClothing=slot==="pants" ? "denim" : suppliedShirt ? "long-sleeve" : "olive";
 if(suppliedShirt)mesh.userData.profileScanClothingSource="eliascoptere-long-sleeve";
 mesh.userData.uploadedWardrobeSharedTextures=true;
 mesh.castShadow=true;mesh.receiveShadow=true;mesh.frustumCulled=false;
 mesh.position.copy(body.position);mesh.quaternion.copy(body.quaternion);mesh.scale.copy(body.scale);
 body.parent.add(mesh);
 mesh.bind(body.skeleton,body.bindMatrix);
 return {mesh,asset,hem,waist,geometry,cuffs,suppliedShirt};
}

// Conform a retargeted garment to the destination body's real surface.
// Earlier width ratios only scale the donor; this pass measures the skin
// beneath every garment vertex so loose shells settle onto the shoulders,
// chest and limbs while anything sinking into the body is lifted clear.
const garmentGroups=["torso","larm","rarm","lleg","rleg","hand","foot","head"];
function garmentGroup(key) {
 if(/^(?:thumb|index|middle|ring|pinky)\d*[lr]$|^[lr](?:hand|finger|thumb|index|middle|ring|pinky)/.test(key))return 5;
 if(/^[lr](?:foot|toe|ball)|^ball[lr]$/.test(key))return 6;
 if(/^(?:head|neck|jaw|eye)/.test(key))return 7;
 if(/^l(?:upperarm|forearm)/.test(key))return 1;
 if(/^r(?:upperarm|forearm)/.test(key))return 2;
 if(/^l(?:thigh|calf)/.test(key))return 3;
 if(/^r(?:thigh|calf)/.test(key))return 4;
 return 0;
}
function dominantGroup(rig,joints,amounts,offset,get) {
 const totals=new Float32Array(garmentGroups.length);
 for(let slot=0;slot<4;slot++){
  const amount=get?amounts[get[slot]](offset):amounts[offset*4+slot];
  if(!amount)continue;
  const joint=get?joints[get[slot]](offset):joints[offset*4+slot];
  totals[garmentGroup(rig.boneRoles[joint]??"")]+=amount;
 }
 let best=0;
 for(let g=1;g<totals.length;g++)if(totals[g]>totals[best])best=g;
 return best;
}
const scratchPoint=new Vector3();
const cellKey=(x,y,z)=>((x+512)*1024+(y+512))*1024+(z+512);
function surfaceGrids(geometry,rig,cell,armSurfaces=null) {
 const {position,skinIndex,skinWeight}=geometry.attributes;
 let normal=geometry.attributes.normal;
 if(!normal){const copy=geometry.clone();copy.computeVertexNormals();normal=copy.attributes.normal;}
 const grids=garmentGroups.map(()=>new Map());
 // Wardrobe masks only shrink the index, so every vertex still describes the
 // body; modular bodies keep their complete index aside as well.
 const full=geometry.userData.optionThreeBodyIndex;
 const used=full ? new Set(full) : null;
 for(let vertex=0;vertex<position.count;vertex++){
  if(used&&!used.has(vertex))continue;
  let group=dominantGroup(rig,skinIndex,skinWeight,vertex,component);
  const x=position.getX(vertex),y=position.getY(vertex),z=position.getZ(vertex);
  if(group===5){
   // Keep the wrist itself in the arm surface so cuffs close around it.
   const key=rig.boneRoles[skinIndex.getX(vertex)]??"";
   const side=/^l|l$/.test(key) ? "l" : /^r|r$/.test(key) ? "r" : "";
   const hand=side&&rig.points.get(side+"hand");
   if(!hand||hand.distanceToSquared(scratchPoint.set(x,y,z))>.055*.055)continue;
   group=side==="l" ? 1 : 2;
  }
  if(group>4||armSurfaces&&(group===1||group===2))continue;
  const key=cellKey(Math.floor(x/cell),Math.floor(y/cell),Math.floor(z/cell));
  let bucket=grids[group].get(key);
  if(!bucket)grids[group].set(key,bucket=[]);
  // Dense scans carry hundreds of points per cell; a dozen describe the
  // surface well enough and keep the fit fast on every device.
  if(bucket.length>=12*7)continue;
  bucket.push(x,y,z,normal.getX(vertex),normal.getY(vertex),normal.getZ(vertex),vertex);
 }
 // Separately fitted arms (Option 1) replace the body's own sleeve surface.
 for(const {group,points,normals} of armSurfaces??[]){
  for(let i=0;i<points.length;i+=3){
   const x=points[i],y=points[i+1],z=points[i+2];
   const key=cellKey(Math.floor(x/cell),Math.floor(y/cell),Math.floor(z/cell));
   let bucket=grids[group].get(key);
   if(!bucket)grids[group].set(key,bucket=[]);
   bucket.push(x,y,z,normals[i],normals[i+1],normals[i+2],-1);
  }
 }
 return grids;
}
function fittedArmSurfaces(root,body,rig) {
 const surfaces=[];
 for(const side of ["l","r"]){
  const arm=root.getObjectByName("Fitted starter hand "+side.toUpperCase());
  if(arm?.userData.armSource!=="anatomy-male-arm.glb")continue;
  const hand=rig.points.get(side+"hand");
  const intoBody=body.matrixWorld.clone().invert().multiply(arm.matrixWorld);
  const normalMatrix=new Matrix3().getNormalMatrix(intoBody);
  const {position,normal}=arm.geometry.attributes;
  const points=[],normals=[],p=new Vector3(),n=new Vector3();
  for(let vertex=0;vertex<position.count;vertex++){
   p.fromBufferAttribute(position,vertex).applyMatrix4(intoBody);
   // Stop at the wrist so cuffs never wrap the palm or fingers.
   if(hand&&p.distanceTo(hand)<.06&&p.clone().sub(hand).dot(hand.clone().sub(rig.points.get(side+"forearm")??hand))>0)continue;
   n.fromBufferAttribute(normal,vertex).applyMatrix3(normalMatrix).normalize();
   points.push(p.x,p.y,p.z);normals.push(n.x,n.y,n.z);
  }
  if(points.length>300)surfaces.push({group:side==="l"?1:2,points,normals});
 }
 return surfaces.length===2 ? surfaces : null;
}
function nearestSurface(grid,cell,p,out,normalOut,samples=6,found=null) {
 const cx=Math.floor(p.x/cell),cy=Math.floor(p.y/cell),cz=Math.floor(p.z/cell);
 // Keep only the closest few candidates (insertion into a short list).
 const dist=[],at=[],from=[];
 if(!grid.size)return false;
 let searched=0;
 for(let r=1;r<=5;r++){
  for(let i=-r;i<=r;i++)for(let j=-r;j<=r;j++)for(let k=-r;k<=r;k++){
   if(Math.max(Math.abs(i),Math.abs(j),Math.abs(k))<=searched)continue;
   const bucket=grid.get(cellKey(cx+i,cy+j,cz+k));
   if(!bucket)continue;
   for(let n=0;n<bucket.length;n+=7){
    const dx=bucket[n]-p.x,dy=bucket[n+1]-p.y,dz=bucket[n+2]-p.z;
    const d=dx*dx+dy*dy+dz*dz;
    if(dist.length===samples&&d>=dist[samples-1])continue;
    let slot=dist.length===samples ? samples-1 : dist.length;
    while(slot>0&&dist[slot-1]>d){dist[slot]=dist[slot-1];at[slot]=at[slot-1];from[slot]=from[slot-1];slot--;}
    dist[slot]=d;at[slot]=n;from[slot]=bucket;
   }
  }
  searched=r;
  // Anything beyond this ring is farther than (r)*cell; stop once the list is
  // full and its farthest entry lies inside the searched cube.
  if(dist.length===samples&&Math.sqrt(dist[samples-1])<=r*cell)break;
  if(dist.length&&r>=2&&Math.sqrt(dist[0])<=r*cell&&dist.length>=Math.min(samples,3))break;
 }
 if(!dist.length)return false;
 if(found){found.length=0;for(let i=0;i<Math.min(4,dist.length);i++)found.push(from[i][at[i]+6],dist[i]);}
 out.set(0,0,0);normalOut.set(0,0,0);
 let total=0;
 for(let i=0;i<dist.length;i++){
  const bucket=from[i],n=at[i];
  // Favour the closest skin so averaging around a thin limb cannot cancel
  // its normals or drag the surface point inside the arm.
  const w=1/(dist[i]+1e-9);
  out.x+=bucket[n]*w;out.y+=bucket[n+1]*w;out.z+=bucket[n+2]*w;
  normalOut.x+=bucket[n+3]*w;normalOut.y+=bucket[n+4]*w;normalOut.z+=bucket[n+5]*w;
  total+=w;
 }
 out.divideScalar(total);
 if(normalOut.lengthSq()<1e-10)return false;
 normalOut.normalize();
 return Math.sqrt(dist[0]);
}
function weldedNeighbours(geometry) {
 const position=geometry.attributes.position;
 const ids=new Int32Array(position.count),keys=new Map();
 for(let vertex=0;vertex<position.count;vertex++){
  const key=`${Math.round(position.getX(vertex)*2e4)},${Math.round(position.getY(vertex)*2e4)},${Math.round(position.getZ(vertex)*2e4)}`;
  let id=keys.get(key);
  if(id===undefined)keys.set(key,id=keys.size);
  ids[vertex]=id;
 }
 const links=Array.from({length:keys.size},()=>new Set());
 const index=geometry.index.array;
 for(let i=0;i<index.length;i+=3){
  const a=ids[index[i]],b=ids[index[i+1]],c=ids[index[i+2]];
  links[a].add(b);links[a].add(c);links[b].add(a);links[b].add(c);links[c].add(a);links[c].add(b);
 }
 return {ids,links:links.map(set=>Int32Array.from(set))};
}
function conformGarmentToBody(bodyGeometry,donorGeometry,vertices,indices,weights,rig,slot,hem,armSurfaces=null) {
 const cell=.025;
 const grids=surfaceGrids(bodyGeometry,rig,cell,armSurfaces);
 const {ids,links}=weldedNeighbours(donorGeometry);
 const count=links.length;
 const shift=new Float32Array(count*3),normals=new Float32Array(count*3),minimum=new Float32Array(count),hits=new Uint16Array(count);
 const point=new Vector3(),surface=new Vector3(),normal=new Vector3(),local=new Vector3();
 const pinned=new Uint8Array(count);
 const neck=rig.points.get("neck")??rig.points.get("spine2");
 const collar=neck&&framePoint(rig,neck,new Vector3());
 const shoulderY=["lupperarm","rupperarm"].map(key=>rig.points.get(key)).filter(Boolean).reduce((y,p)=>Math.max(y,framePoint(rig,p,local).y),-Infinity);
 for(let vertex=0;vertex<vertices.length/3;vertex++){
  const group=dominantGroup(rig,indices,weights,vertex);
  point.fromArray(vertices,vertex*3);
  framePoint(rig,point,local);
  // Leave the authored crew neck and anything over the hands or feet alone.
  if(group>4){pinned[ids[vertex]]=1;continue;}
  let freedom=1;
  if(slot==="shirt"&&collar){
   const neckZone=(1-MathUtils.smoothstep(Math.hypot(local.x-collar.x,local.z-collar.z),.10,.19))*MathUtils.smoothstep(local.y,shoulderY-.10,shoulderY-.025);
   freedom=1-neckZone;
  }
  if(slot==="shirt"&&group>2||slot==="pants"&&(group===1||group===2))continue;
  const distance=nearestSurface(grids[group],cell,point,surface,normal,group===0||slot==="pants" ? 6 : 3);
  if(distance===false||distance>.19)continue;
  const gap=point.clone().sub(surface).dot(normal);
  let low=.0045,high,keep;
  if(slot==="shirt"){
   if(group===0){
    // Close over the shoulders and chest, a little easier around the waist.
    const waist=Number.isFinite(hem) ? MathUtils.smoothstep(local.y,hem+.20,hem+.02) : 0;
    high=MathUtils.lerp(.012,.026,waist);keep=MathUtils.lerp(.12,.28,waist);low=.006;
   }else{high=.011;keep=.12;low=.0055;}
  }else{
   // Denim keeps its own drape; only lift it clear of the body and take in
   // very loose panels so the legs read as straight-leg jeans.
   low=.006;high=group===0 ? .022 : .034;keep=.55;
  }
  let target=gap;
  if(gap<low)target=low;
  else if(gap>high)target=high+(gap-high)*keep;
  const id=ids[vertex];
  const delta=(target-gap)*(target>gap ? 1 : freedom);
  shift[id*3]+=normal.x*delta;shift[id*3+1]+=normal.y*delta;shift[id*3+2]+=normal.z*delta;
  normals[id*3]+=normal.x;normals[id*3+1]+=normal.y;normals[id*3+2]+=normal.z;
  minimum[id]+=low-gap;
  hits[id]++;
 }
 for(let id=0;id<count;id++)if(hits[id]){
  for(let c=0;c<3;c++){shift[id*3+c]/=hits[id];normals[id*3+c]/=hits[id];}
  minimum[id]/=hits[id];
 }
 // Spread the correction across the cloth so folds and seams stay intact.
 const next=new Float32Array(count*3);
 for(let pass=0;pass<10;pass++){
  for(let id=0;id<count;id++){
   const around=links[id];
   let x=0,y=0,z=0,n=0;
   for(const other of around){x+=shift[other*3];y+=shift[other*3+1];z+=shift[other*3+2];n++;}
   if(pinned[id]){next[id*3]=next[id*3+1]=next[id*3+2]=0;continue;}
   const own=hits[id] ? .45 : 0;
   if(!n){next[id*3]=shift[id*3];next[id*3+1]=shift[id*3+1];next[id*3+2]=shift[id*3+2];continue;}
   next[id*3]=shift[id*3]*own+x/n*(1-own);
   next[id*3+1]=shift[id*3+1]*own+y/n*(1-own);
   next[id*3+2]=shift[id*3+2]*own+z/n*(1-own);
  }
  shift.set(next);
 }
 for(let id=0;id<count;id++){
  if(!hits[id])continue;
  // Never leave the smoothed shell below the skin.
  normal.fromArray(normals,id*3);
  const length=normal.length();
  if(length<1e-5)continue;
  normal.divideScalar(length);
  const along=shift[id*3]*normal.x+shift[id*3+1]*normal.y+shift[id*3+2]*normal.z;
  if(along<minimum[id]){
   const lift=minimum[id]-along;
   shift[id*3]+=normal.x*lift;shift[id*3+1]+=normal.y*lift;shift[id*3+2]+=normal.z*lift;
  }
 }
 for(let vertex=0;vertex<vertices.length/3;vertex++){
  const id=ids[vertex];
  vertices[vertex*3]+=shift[id*3];vertices[vertex*3+1]+=shift[id*3+1];vertices[vertex*3+2]+=shift[id*3+2];
 }
 return ()=>transferBodyWeights(bodyGeometry,grids,cell,vertices,indices,weights,rig,ids,pinned);
}
// Borrow skin weights from the body directly under each garment vertex so
// sleeves and legs bend with the arm and knee instead of lagging behind.
function transferBodyWeights(bodyGeometry,grids,cell,vertices,indices,weights,rig,ids,pinned) {
 const {skinIndex,skinWeight}=bodyGeometry.attributes;
 const point=new Vector3(),surface=new Vector3(),normal=new Vector3(),found=[];
 const welded=new Map();
 for(let vertex=0;vertex<vertices.length/3;vertex++){
  const id=ids[vertex];
  if(pinned[id])continue;
  let blended=welded.get(id);
  if(!blended){
   const group=dominantGroup(rig,indices,weights,vertex);
   if(group>4)continue;
   point.fromArray(vertices,vertex*3);
   const distance=nearestSurface(grids[group],cell,point,surface,normal,4,found);
   if(distance===false||distance>.09)continue;
   const totals=new Map();
   if(found.some((source,i)=>i%2===0&&source<0))continue;
   for(let i=0;i<found.length;i+=2){
    const source=found[i],w=1/(found[i+1]+1e-6);
    for(let slot=0;slot<4;slot++){
     const amount=skinWeight[component[slot]](source);
     if(!amount)continue;
     const joint=skinIndex[component[slot]](source);
     totals.set(joint,(totals.get(joint)??0)+amount*w);
    }
   }
   blended=[...totals].sort((a,b)=>b[1]-a[1]).slice(0,4);
   const norm=blended.reduce((t,[,v])=>t+v,0);
   if(norm<1e-6)continue;
   blended=blended.map(([joint,v])=>[joint,v/norm]);
   welded.set(id,blended);
  }
  for(let slot=0;slot<4;slot++){
   indices[vertex*4+slot]=blended[slot]?.[0]??0;
   weights[vertex*4+slot]=blended[slot]?.[1]??0;
  }
 }
}

function fitLongSleeveUpperArms(body,vertices,indices,weights,rig,segments) {
 const point=new Vector3(),relative=new Vector3(),local=new Vector3();
 const {position,skinIndex,skinWeight}=body.geometry.attributes;
 for(const side of ["l","r"]){
  const upper=rig.indices.get(side+"upperarm"),lower=rig.indices.get(side+"forearm");
  const arm=segments.get(side+"upperarm");
  const sign=side==="l"?1:-1;
  const shoulder=framePoint(rig,arm.first,new Vector3());
  const outward=arm.other.clone();
  if(outward.dot(rig.width)*(side==="l" ? 1 : -1)<0)outward.negate();
  const nativeOut=[],nativeDepth=[],fittedOut=[],fittedDepth=[];
  for(let vertex=0;vertex<position.count;vertex++){
   let influence=0;
   for(const channel of component)if(skinIndex[channel](vertex)===upper)influence+=skinWeight[channel](vertex);
   if(influence<.57)continue;
   relative.fromBufferAttribute(position,vertex).sub(arm.first);
   const u=relative.dot(arm.axis)/arm.length;
   if(u<.14||u>.55)continue;
   nativeOut.push(relative.dot(outward));nativeDepth.push(relative.dot(arm.front));
  }
  const upperArm=[];
  for(let vertex=0;vertex<vertices.length/3;vertex++){
   let influence=0;
   for(let slot=0;slot<4;slot++)if(indices[vertex*4+slot]===upper)influence+=weights[vertex*4+slot];
   let forearm=0;
   for(let slot=0;slot<4;slot++)if(indices[vertex*4+slot]===lower)forearm+=weights[vertex*4+slot];
   point.fromArray(vertices,vertex*3);
   framePoint(rig,point,local);
   relative.copy(point).sub(arm.first);
   const u=relative.dot(arm.axis)/arm.length;
   const shoulderCloth=MathUtils.smoothstep(sign*(local.x-shoulder.x),-.105,-.026)*MathUtils.smoothstep(local.y-shoulder.y,-.105,-.018);
   if(u<-.45||u>1.22||Math.max(influence,forearm*.61,shoulderCloth)<.07)continue;
   const width=relative.dot(outward),depth=relative.dot(arm.front);
   upperArm.push({vertex,u,width,depth,influence:Math.max(influence,forearm*.53,shoulderCloth),shoulderCloth});
   if(u<.14||u>.55||influence<.57)continue;
   fittedOut.push(width);fittedDepth.push(depth);
  }
  const measure=values=>[percentile(values,.06),percentile(values,.94)];
  const native=[measure(nativeOut),measure(nativeDepth)],fitted=[measure(fittedOut),measure(fittedDepth)];
  if(nativeOut.length<12||fittedOut.length<12)continue;
  // The rig pivots are offset from the visible arm. Center the sleeve on
  // the measured arm surface before tapering its outer upper-arm contour.
  const spans=native.map(([lo,hi],i)=>{
   const [first,last]=fitted[i];
   const scale=MathUtils.clamp((hi-lo+.022)/Math.max(last-first,.03),i===0?.66:.72,1);
   const center=(lo+hi)*.5;
   const estimate=(first+last)*.5;
   return {scale,center,estimate,outer:hi};
  });
  for(const {vertex,u,width,depth,influence,shoulderCloth} of upperArm){
   const cover=MathUtils.smoothstep(u,-.42,-.073)*(1-MathUtils.smoothstep(u,.63,1.22))*MathUtils.smoothstep(influence,.045,.60);
   if(cover<.001)continue;
   const [across,fore]=spans;
   const widthDelta=MathUtils.clamp(across.center+(width-across.estimate)*across.scale-width,-.058,.011)*cover;
   const upperArm=MathUtils.smoothstep(u,.04,.23)*(1-MathUtils.smoothstep(u,.57,.84))*MathUtils.smoothstep(influence,.20,.71);
   const excess=MathUtils.clamp(width+widthDelta-across.outer-.014,0,.044);
   const radiusDelta=widthDelta-excess*.60*upperArm;
   const shoulderDrop=shoulderCloth*.014*(1-MathUtils.smoothstep(u,.1,.45));
   const depthDelta=fore.center+(depth-fore.estimate)*fore.scale-depth;
   point.fromArray(vertices,vertex*3)
    .addScaledVector(outward,radiusDelta)
    .addScaledVector(arm.front,MathUtils.clamp(depthDelta,-.032,.040)*cover)
    .addScaledVector(rig.up,-shoulderDrop*cover)
    .toArray(vertices,vertex*3);
  }
 }
}

const starterTorsoStations=[.13,.27,.42,.58,.72,.86];
const sleeveStations=[.19,.31,.43,.55,.67,.79,.90];

function nearbyStations(stations,value,callback) {
 for(const [index,station] of stations.entries())if(Math.abs(value-station)<.115)callback(index);
}

function visitProfile(stations,profile,station,key) {
 const end=stations.findIndex(t=>t>station);
 if(end===-1)return profile.at(-1)[key];
 if(!end)return profile[0][key];
 const blend=MathUtils.smoothstep(station,stations[end-1],stations[end]);
 return MathUtils.lerp(profile[end-1][key],profile[end][key],blend);
}

function fitStarterShirtTorso(body,vertices,indices,weights,rig) {
 const stacks=()=>starterTorsoStations.map(()=>[[],[],[]]);
 const actual=stacks(),cloth=stacks(),fitted=[];
 const {position,skinIndex,skinWeight}=body.geometry.attributes;
 const point=new Vector3(),local=new Vector3();
 for(let vertex=0;vertex<position.count;vertex++){
  let torso=0;
  for(const channel of component)if(waistRole(rig.boneRoles[skinIndex[channel](vertex)]))torso+=skinWeight[channel](vertex);
  if(torso<.66)continue;
  framePoint(rig,point.fromBufferAttribute(position,vertex),local);
  nearbyStations(starterTorsoStations,local.y/rig.height,index=>{
   actual[index][0].push(Math.abs(local.x));
   actual[index][local.z>0 ? 1 : 2].push(Math.abs(local.z));
  });
 }
 for(let vertex=0;vertex<vertices.length/3;vertex++){
  let torso=0;
  for(let slot=0;slot<4;slot++)if(waistRole(rig.boneRoles[indices[vertex*4+slot]]))torso+=weights[vertex*4+slot];
  if(torso<.51)continue;
  framePoint(rig,point.fromArray(vertices,vertex*3),local);
  const height=local.y/rig.height;
  const strength=MathUtils.smoothstep(torso,.51,.94)*MathUtils.smoothstep(height,.025,.21)*(1-MathUtils.smoothstep(height,.81,.96));
  const depth=local.z>0 ? 1 : 2;
  if(strength>.001)fitted.push({vertex,height,strength,x:local.x,z:local.z,depth});
  if(torso<.73)continue;
  nearbyStations(starterTorsoStations,height,index=>{
   cloth[index][0].push(Math.abs(local.x));
   cloth[index][depth].push(Math.abs(local.z));
  });
 }
 const profile=actual.map((section,i)=>section.map((samples,j)=>{
  if(samples.length<8||cloth[i][j].length<8)return 1;
  const native=percentile(samples,.97), shirt=percentile(cloth[i][j],.97);
  const ease=(j===2?.006:.013);
  const shape=j===2 ? .91 : j===0&&i<4 ? .96 : 1;
  return MathUtils.clamp((native*shape+ease)/Math.max(shirt,.04),j===0?.81:.71,1);
 }));
 for(const {vertex,height,strength,x,z,depth} of fitted){
  const width=visitProfile(starterTorsoStations,profile,height,0)-1;
  const back=visitProfile(starterTorsoStations,profile,height,depth)-1;
  point.fromArray(vertices,vertex*3).addScaledVector(rig.width,x*width*strength)
   .addScaledVector(rig.forward,z*back*strength).toArray(vertices,vertex*3);
 }
}

function fitContinuousShirtSleeves(root,body,vertices,indices,weights,rig) {
 const offset=new Vector3(),point=new Vector3();
 for(const side of ["l","r"]){
  const shoulder=rig.points.get(side+"upperarm"),wrist=rig.points.get(side+"hand");
  if(!shoulder||!wrist)continue;
  const axis=wrist.clone().sub(shoulder);
  const length=axis.length();
  axis.divideScalar(length);
  const front=rig.forward.clone().addScaledVector(axis,-rig.forward.dot(axis)).normalize();
  const across=axis.clone().cross(front).normalize();
  const mesh=root.getObjectByName("Fitted starter hand "+side.toUpperCase());
  const arm=mesh?.userData.armSource==="anatomy-male-arm.glb" ? mesh : null;
  const intoBody=arm ? body.matrixWorld.clone().invert().multiply(arm.matrixWorld) : null;
  const stack=()=>sleeveStations.map(()=>[[],[]]);
  const native=stack(),cloth=stack(),fitted=[];
  const upper=rig.indices.get(side+"upperarm"),lower=rig.indices.get(side+"forearm");
  const sampleArm=(low=0,high=1)=>{
   const height=offset.dot(axis)/length;
   if(height<low||height>high)return;
   nearbyStations(sleeveStations,height,index=>{
    native[index][0].push(offset.dot(front));native[index][1].push(offset.dot(across));
   });
  };
  if(arm){
   const positions=arm.geometry.attributes.position;
   for(let vertex=0;vertex<positions.count;vertex++){
    offset.fromBufferAttribute(positions,vertex).applyMatrix4(intoBody).sub(shoulder);
    sampleArm();
   }
  }
  if(!arm||!native.some(section=>section[0].length>=16)){
   const {position,skinIndex,skinWeight}=body.geometry.attributes;
   for(let vertex=0;vertex<position.count;vertex++){
    let influence=0;
    for(const channel of component){
     const joint=skinIndex[channel](vertex);
     if(joint===upper||joint===lower)influence+=skinWeight[channel](vertex);
    }
    if(influence<.64)continue;
    offset.fromBufferAttribute(position,vertex).sub(shoulder);
    sampleArm();
   }
  }
  for(let vertex=0;vertex<vertices.length/3;vertex++){
   let influence=0;
   for(let slot=0;slot<4;slot++){
    const joint=indices[vertex*4+slot];
    if(joint===upper||joint===lower)influence+=weights[vertex*4+slot];
   }
   if(influence<.31)continue;
   offset.fromArray(vertices,vertex*3).sub(shoulder);
   const height=offset.dot(axis)/length;
   if(height<.025||height>1)continue;
   const depth=offset.dot(front),width=offset.dot(across);
   fitted.push({vertex,height,influence,depth,width});
   if(influence<.69)continue;
   nearbyStations(sleeveStations,height,index=>{cloth[index][0].push(depth);cloth[index][1].push(width);});
  }
  const profile=native.map((section,i)=>section.flatMap((samples,j)=>{
   const fit=cloth[i][j];
   if(samples.length<12||fit.length<12)return [0,1];
   const low=percentile(samples,.045),high=percentile(samples,.95);
   const start=percentile(fit,.053),end=percentile(fit,.947);
   const ease=MathUtils.lerp(.022,.014,sleeveStations[i]);
   const scale=MathUtils.clamp((high-low+ease)/Math.max(end-start,.04),.58,1);
   const center=MathUtils.clamp((high+low-(end+start)*scale)*.5,-.050,.050);
   return [center,scale];
  }));
  // Average neighboring changes rather than fitting the elbow as independent tubes.
  const continuous=profile.map((values,i)=>values.map((value,j)=>value*.60+(profile[Math.max(0,i-1)][j]+profile[Math.min(i+1,profile.length-1)][j])*.20));
  for(const {vertex,height,influence,depth,width} of fitted){
   const strength=MathUtils.smoothstep(height,.21,.44)*(1-MathUtils.smoothstep(height,.91,1.0))*MathUtils.smoothstep(influence,.30,.83);
   const dd=visitProfile(sleeveStations,continuous,height,0)+depth*(visitProfile(sleeveStations,continuous,height,1)-1);
   const dw=visitProfile(sleeveStations,continuous,height,2)+width*(visitProfile(sleeveStations,continuous,height,3)-1);
   point.fromArray(vertices,vertex*3).addScaledVector(front,dd*strength).addScaledVector(across,dw*strength).toArray(vertices,vertex*3);
  }
 }
}

function relaxHeroSleeveJunction(root,body,donor,vertices,joints,weights) {
 const source=donor.attributes.position,index=donor.index;
 const groups=[],ids=new Uint16Array(source.count),keys=new Map();
 for(let vertex=0;vertex<source.count;vertex++){
  const x=source.getX(vertex),y=source.getY(vertex),z=source.getZ(vertex);
  const key=[x,y,z].map(value=>Math.round(value*5000)).join(",");
  let id=keys.get(key);
  if(id===undefined){
   id=groups.length;keys.set(key,id);
   const side=MathUtils.smoothstep(Math.abs(x),.119,.219)*(1-MathUtils.smoothstep(Math.abs(x),.316,.411));
   const height=MathUtils.smoothstep(y,1.343,1.419)*(1-MathUtils.smoothstep(y,1.517,1.585));
   const rear=1-MathUtils.smoothstep(z,-.069,-.017);
   // Keep the torso-side cloth just under the sleeve edge where the
   // two silhouettes meet when the arm hangs.
   const underarm=MathUtils.smoothstep(Math.abs(x),.111,.142)*(1-MathUtils.smoothstep(Math.abs(x),.155,.204))
    *MathUtils.smoothstep(y,1.288,1.333)*(1-MathUtils.smoothstep(y,1.365,1.413));
   groups.push({neighbors:new Set(),point:new Vector3(),start:new Vector3(),count:0,strength:side*height*rear,overlap:Math.sign(x)*.0115*underarm});
  }
  ids[vertex]=id;
 }
 for(let triangle=0;triangle<index.count;triangle+=3){
  const a=ids[index.getX(triangle)],b=ids[index.getX(triangle+1)],c=ids[index.getX(triangle+2)];
  if(a!==b){groups[a].neighbors.add(b);groups[b].neighbors.add(a);}
  if(a!==c){groups[a].neighbors.add(c);groups[c].neighbors.add(a);}
  if(b!==c){groups[b].neighbors.add(c);groups[c].neighbors.add(b);}
 }
 const bones=[];
 root.traverse(node=>{if(node.isBone)bones.push([node,node.position.clone(),node.quaternion.clone(),node.scale.clone()]);});
 try{
  body.skeleton.pose();
  if(!poseMaleProfileArms(root,{modelId:"reference-hero-v180"}))return;
  root.updateWorldMatrix(true,true);
  body.skeleton.update();
  const matrix=new Matrix4(),joint=new Matrix4(),point=new Vector3(),offset=new Vector3();
  const next=groups.map(()=>new Vector3());
  function skin(vertex){
   matrix.elements.fill(0);
   for(let slot=0;slot<4;slot++){
    const weight=weights[vertex*4+slot];
    if(!weight)continue;
    joint.fromArray(body.skeleton.boneMatrices,joints[vertex*4+slot]*16);
    for(let component=0;component<16;component++)matrix.elements[component]+=joint.elements[component]*weight;
   }
   return matrix.premultiply(body.bindMatrixInverse).multiply(body.bindMatrix);
  }
  for(let vertex=0;vertex<source.count;vertex++){
   const group=groups[ids[vertex]];
   group.point.add(point.fromArray(vertices,vertex*3).applyMatrix4(skin(vertex)));
   group.count++;
  }
  for(const group of groups)group.start.copy(group.point.divideScalar(group.count));
  // Relax the posterior seam in the neutral worn pose, then return the
  // correction to the binding space so the original rig still animates it.
  for(let step=0;step<13;step++){
   for(const [id,group] of groups.entries()){
    const goal=next[id].copy(group.point);
    if(group.strength<.001||!group.neighbors.size)continue;
    point.set(0,0,0);let total=0;
    for(const peer of group.neighbors){
     const neighbor=groups[peer];
     const weight=1/Math.max(.009,group.start.distanceTo(neighbor.start));
     point.addScaledVector(neighbor.point,weight);total+=weight;
    }
    goal.lerp(point.divideScalar(total),.55*group.strength);
    offset.copy(goal).sub(group.start).clampLength(0,.053);
    goal.copy(group.start).add(offset);
   }
   for(const [id,group] of groups.entries())group.point.copy(next[id]);
  }
  for(let vertex=0;vertex<source.count;vertex++){
   const group=groups[ids[vertex]];
   if(group.strength<.001&&Math.abs(group.overlap)<.0001)continue;
   offset.copy(group.point).sub(group.start);
   offset.x+=group.overlap;
   point.fromArray(vertices,vertex*3).applyMatrix4(skin(vertex)).add(offset)
    .applyMatrix4(matrix.invert()).toArray(vertices,vertex*3);
  }
 }finally{
  for(const [bone,position,rotation,scale] of bones){bone.position.copy(position);bone.quaternion.copy(rotation);bone.scale.copy(scale);}
  root.updateWorldMatrix(true,true);
  body.skeleton.update();
 }
}

function waistRole(role) {
 return role==="pelvis"||role==="spine"||role==="spine1"||role==="spine2";
}

function fitSuppliedShirtHem(body,rig,vertices,indices,weights,hem,modelId) {
 if(!Number.isFinite(hem))return hem;
 const point=new Vector3(),local=new Vector3();
 // Bring the starter jersey in toward the waistband through the lower torso.
 const widthEase=modelId==="reference-hero-v180" ? -.065 : modelId==="profile-4" ? .217 : .090;
 let drop=modelId==="profile-4" ? .026 : 0;
 if(modelId?.startsWith("profile-scan-")){
  const {position,skinIndex,skinWeight}=body.geometry.attributes;
  const waistband=[];
  for(const vertex of new Set(body.geometry.index.array)){
   framePoint(rig,point.fromBufferAttribute(position,vertex),local);
   if(local.y<-.42||local.y>.125||Math.abs(local.x)>.186)continue;
   let support=0;
   for(const channel of component)if(waistRole(rig.boneRoles[skinIndex[channel](vertex)]))support+=skinWeight[channel](vertex);
   if(support>.19)waistband.push(local.y);
  }
  const edge=percentile(waistband,.96);
  if(waistband.length>15)drop=MathUtils.clamp(hem-edge+.032,0,.145);
  // This scan's original pants slope down at the front under the folded hem.
  if(modelId==="profile-scan-gangster")drop=Math.max(drop,.079);
 }
 for(let vertex=0;vertex<vertices.length/3;vertex++){
  let pelvis=0;
  for(let slot=0;slot<4;slot++)if(waistRole(rig.boneRoles[indices[vertex*4+slot]]))pelvis+=weights[vertex*4+slot];
  if(pelvis<.50)continue;
  point.fromArray(vertices,vertex*3);
  framePoint(rig,point,local);
  const ease=(1-MathUtils.smoothstep(local.y,hem+.014,hem+(modelId==="profile-4"?.239:.157)))*MathUtils.smoothstep(pelvis,.50,.90);
  if(ease<.001)continue;
  point.addScaledVector(rig.up,-drop*ease)
   .addScaledVector(rig.width,local.x*widthEase*ease)
   .addScaledVector(rig.forward,local.z*(modelId==="profile-4"?.126:.071)*ease);
  point.toArray(vertices,vertex*3);
 }
 return hem-drop;
}

function neckOpening(index,positions,rig,toBody) {
 const joint=rig.points.get("neck");
 if(!joint)return;
 const neck=framePoint(rig,joint,new Vector3());
 const points=[],ids=[],welded=new Map(),point=new Vector3(),local=new Vector3();
 for(let vertex=0;vertex<positions.count;vertex++){
  point.fromBufferAttribute(positions,vertex);
  if(toBody)point.applyMatrix4(toBody);
  framePoint(rig,point,local);
  const key=local.toArray().map(value=>Math.round(value*5000)).join(",");
  if(!welded.has(key)){welded.set(key,points.length);points.push(local.clone());}
  ids[vertex]=welded.get(key);
 }
 const edges=new Map();
 for(let corner=0;corner<index.count;corner+=3){
  const a=ids[index.getX(corner)],b=ids[index.getX(corner+1)],c=ids[index.getX(corner+2)];
  for(const [from,to] of [[a,b],[b,c],[c,a]]){
   if(from===to)continue;
   const key=Math.min(from,to)*points.length+Math.max(from,to);
   edges.set(key,(edges.get(key)??0)+1);
  }
 }
 const boundary=new Map();
 for(const [key,count] of edges){
  if(count!==1)continue;
  const a=Math.floor(key/points.length),b=key%points.length;
  if(!boundary.has(a))boundary.set(a,[]);
  if(!boundary.has(b))boundary.set(b,[]);
  boundary.get(a).push(b);boundary.get(b).push(a);
 }
 const visited=new Set();
 let rim, highest=neck.y-.10;
 for(const start of boundary.keys()){
  if(visited.has(start))continue;
  const loop=[start];
  visited.add(start);
  for(const vertex of loop)for(const next of boundary.get(vertex)){
   if(!visited.has(next)){visited.add(next);loop.push(next);}
  }
  if(loop.length<12)continue;
  const samples=loop.map(vertex=>points[vertex]);
  const center=samples.reduce((point,sample)=>point.add(sample),new Vector3()).divideScalar(samples.length);
  if(Math.abs(center.x-neck.x)>.06||center.y<=highest||samples.some(sample=>Math.abs(sample.x-neck.x)>.141))continue;
  highest=center.y;
  rim={center, samples:samples.map(sample=>({point:sample,angle:Math.atan2(sample.z-center.z,sample.x-center.x)})).sort((a,b)=>a.angle-b.angle)};
 }
 return rim;
}

function sampleNeckOpening(opening,angle,result) {
 const {samples}=opening;
 const after=samples.findIndex(sample=>sample.angle>angle);
 const left=after<=0?samples.at(-1):samples[after-1];
 const right=after<0?samples[0]:samples[after];
 const end=after<=0?right.angle+2*Math.PI:right.angle;
 const value=after===0?angle+2*Math.PI:angle;
 return result.copy(left.point).lerp(right.point,(value-left.angle)/(end-left.angle));
}

function stockShoulderSurface(stock,rig,toBody,neckHeight) {
 const position=stock.geometry.attributes.position,index=stock.geometry.index;
 const point=new Vector3();
 const vertices=Array.from({length:position.count},(_,vertex)=>{
  point.fromBufferAttribute(position,vertex).applyMatrix4(toBody);
  return framePoint(rig,point,new Vector3());
 });
 const surface=[];
 for(let corner=0;corner<index.count;corner+=3){
  const [a,b,c]=[0,1,2].map(i=>vertices[index.getX(corner+i)]);
  if(Math.max(a.y,b.y,c.y)<neckHeight-.108)continue;
  const abx=b.x-a.x,abz=b.z-a.z,acx=c.x-a.x,acz=c.z-a.z;
  const determinant=abx*acz-abz*acx;
  if(Math.abs(determinant)<.000001)continue;
  surface.push({a,b,c,abx,abz,acx,acz,determinant});
 }
 return surface;
}

function stockShoulderHeight(surface,point) {
 let height=-Infinity;
 for(const {a,b,c,abx,abz,acx,acz,determinant} of surface){
  const dx=point.x-a.x,dz=point.z-a.z;
  const u=(dx*acz-dz*acx)/determinant,v=(abx*dz-abz*dx)/determinant;
  if(u<-.001||v<-.001||u+v>1.001)continue;
  height=Math.max(height,a.y+(b.y-a.y)*u+(c.y-a.y)*v);
 }
 return height;
}

function fitOptionThreeCrewOpening(root,body,donor,vertices,rig) {
 const stock=root.getObjectByName("option742_top_tee");
 if(!stock?.geometry.index)return;
 const toBody=body.matrixWorld.clone().invert().multiply(stock.matrixWorld);
 const reference=neckOpening(stock.geometry.index,stock.geometry.attributes.position,rig,toBody);
 const opening=neckOpening(donor.geometry.index,new BufferAttribute(vertices,3),rig);
 if(!reference||!opening)return;
 const shoulder=stockShoulderSurface(stock,rig,toBody,reference.center.y);
 const point=new Vector3(),local=new Vector3(),from=new Vector3(),to=new Vector3();
 for(let vertex=0;vertex<vertices.length/3;vertex++){
  point.fromArray(vertices,vertex*3);
  framePoint(rig,point,local);
  const angle=Math.atan2(local.z-opening.center.z,local.x-opening.center.x);
  sampleNeckOpening(opening,angle,from);
  const distance=local.distanceTo(from);
  const influence=1-MathUtils.smoothstep(distance,.003,.178);
  if(influence<.001)continue;
  sampleNeckOpening(reference,angle,to).sub(from).multiplyScalar(influence);
  local.add(to);
  const wrap=(1-MathUtils.smoothstep(distance,.093,.192))*MathUtils.smoothstep(local.y,reference.center.y-.192,reference.center.y-.090);
  const guideHeight=stockShoulderHeight(shoulder,local);
  const lift=wrap*MathUtils.clamp(guideHeight+.005-local.y,0,.083);
  point.addScaledVector(rig.width,to.x)
   .addScaledVector(rig.up,to.y+lift)
   .addScaledVector(rig.forward,to.z).toArray(vertices,vertex*3);
 }
}

function fitOptionFourOliveCollar(vertices,rig) {
 const joint=rig.points.get("neck");
 if(!joint)return;
 const neck=framePoint(rig,joint,new Vector3());
 const point=new Vector3(), local=new Vector3();
 for(let vertex=0;vertex<vertices.length/3;vertex++){
  point.fromArray(vertices,vertex*3);
  framePoint(rig,point,local);
  const x=local.x-neck.x,z=local.z-neck.z;
  const radius=Math.hypot(x,z);
  if(radius>.218)continue;
  const front=MathUtils.smoothstep(z/Math.max(radius,.001),-.10,.98);
  const edge=neck.y+.029-.084*front;
  const width=.080+.048*front;
  const blend=MathUtils.smoothstep(local.y,edge-.110,edge-.003)*(1-MathUtils.smoothstep(radius,width,width+.069));
  if(blend<.001)continue;
  point.addScaledVector(rig.up,(.009+.039*front)*blend)
   .addScaledVector(rig.forward,.014*front*blend)
   .addScaledVector(rig.width,-x*.087*blend);
  point.toArray(vertices,vertex*3);
 }
}

function wristSection(body,rig,segment,side) {
 const {position,skinIndex,skinWeight}=body.geometry.attributes;
 const wrist=segment.first.clone().addScaledVector(segment.axis,segment.length);
 const point=new Vector3();
 const front=[],across=[];
 for(let vertex=0;vertex<position.count;vertex++){
  let arm=0;
  for(const channel of component){
   const name=rig.boneRoles[skinIndex[channel](vertex)];
   if(name===side+"forearm"||name===side+"hand")arm+=skinWeight[channel](vertex);
  }
  if(arm<.68)continue;
  point.fromBufferAttribute(position,vertex).sub(wrist);
  if(point.length()>.105||Math.abs(point.dot(segment.axis))>.041)continue;
  front.push(point.dot(segment.front));across.push(point.dot(segment.other));
 }
 const center=wrist.addScaledVector(segment.front,sectionCenter(front)).addScaledVector(segment.other,sectionCenter(across));
 const opening=ring=>ring.length>8?MathUtils.clamp((percentile(ring,.91)-percentile(ring,.09))*.5+.011,.027,.071):.042;
 return {center,depth:opening(front),width:opening(across)};
}

function sectionCenter(values) {
 return (percentile(values,.09)+percentile(values,.91))*.5;
}

function alignCuffs(body,vertices,indices,weights,rig,segments,tailored,modelId,starterShirt) {
 const cuffs={};
 const relative=new Vector3();
 const overlap=nativeCuffOverlap[modelId]??0;
 for(const side of ["l","r"]){
  const segment=segments.get(side+"forearm");
  const forearm=rig.indices.get(side+"forearm"),hand=rig.indices.get(side+"hand");
  const ends=new Float32Array(16).fill(-Infinity);
  const sleeve=[];
  for(let vertex=0;vertex<vertices.length/3;vertex++){
   let lowerArm=0;
   for(let slot=0;slot<4;slot++){
    const offset=vertex*4+slot;
    if(indices[offset]===forearm||indices[offset]===hand)lowerArm+=weights[offset];
   }
   if(lowerArm<.36)continue;
   relative.fromArray(vertices,vertex*3).sub(segment.first);
   const depth=relative.dot(segment.axis);
   if(depth<segment.length*.12||depth>segment.length+.063)continue;
   const radial=relative.addScaledVector(segment.axis,-depth);
   if(radial.length()>.135)continue;
   const angle=Math.atan2(radial.dot(segment.other),radial.dot(segment.front));
   const bin=Math.min(15,Math.floor((angle+Math.PI)/(2*Math.PI)*16));
   ends[bin]=Math.max(ends[bin],depth-segment.length);
   sleeve.push({vertex,depth});
  }
  const tips=Array.from(ends).filter(Number.isFinite);
  if(!tips.length){cuffs[side]=-.060;continue;}
  // Preserve the donor's folds, but fit its two original sleeve lengths to
  // the destination wrists, including their offset from the rig pivots.
  const terminal=percentile(tips,.65);
  const shift=MathUtils.clamp((tailored&&modelId==="resident-10" ? -.020 : starterShirt ? -.010 : tailored ? .006+overlap : .016)-terminal,-.026,.210);
  const measuredEnd=segment.length+terminal;
  const front=[],across=[];
  for(const {vertex,depth} of sleeve){
   if(Math.abs(depth-measuredEnd)>.036)continue;
   relative.fromArray(vertices,vertex*3).sub(segment.first);
   front.push(relative.dot(segment.front));across.push(relative.dot(segment.other));
  }
  const wrist=wristSection(body,rig,segment,side);
  const centerDepth=sectionCenter(front),centerWidth=sectionCenter(across);
  const offset=wrist.center.sub(segment.first)
   .addScaledVector(segment.axis,-segment.length)
   .addScaledVector(segment.front,-centerDepth)
   .addScaledVector(segment.other,-centerWidth)
   .clampLength(0,.072).addScaledVector(segment.axis,shift);
  for(const {vertex,depth} of sleeve){
   const amount=MathUtils.smoothstep(depth,Math.max(segment.length*.13,measuredEnd-.145),measuredEnd-.011);
   relative.fromArray(vertices,vertex*3).sub(segment.first);
   if(tailored){
    const depthRadius=relative.dot(segment.front)-centerDepth;
    const widthRadius=relative.dot(segment.other)-centerWidth;
    const allowance=overlap ? .008 : 0;
    const opening=Math.hypot(depthRadius/(wrist.depth+allowance),widthRadius/(wrist.width+allowance));
    const ease=MathUtils.smoothstep(depth,measuredEnd-.078,measuredEnd-.006);
    const reduction=opening>1 ? ((starterShirt||modelId==="resident-10") ? .89 : .77)*ease*(1-1/opening) : 0;
    relative.addScaledVector(segment.front,-depthRadius*reduction).addScaledVector(segment.other,-widthRadius*reduction);
   }
   relative.add(segment.first).addScaledVector(offset,amount).toArray(vertices,vertex*3);
  }
  cuffs[side]=MathUtils.clamp(percentile(tips,.15)+shift-.048,-.120,-.043);
 }
 return cuffs;
}

function nativeTopHem(root,state,modelId) {
 if(modelId!=="profile-scan-beige-knit"&&modelId!=="profile-scan-beige-tee")return;
 if(root.getObjectByName("Uploaded Wardrobe tee")?.visible||root.getObjectByName("Uploaded Wardrobe long")?.visible)return;
 // Conceal the denim waistband beneath the lower seam of the scanned tee.
 if(modelId==="profile-scan-beige-tee")return framePoint(state.rig,new Vector3(0,.888,.014),new Vector3()).y;
 const {body,rig}=state;
 const {position,skinIndex,skinWeight}=body.geometry.attributes;
 const point=new Vector3(),local=new Vector3();
 const heights=[];
 for(const vertex of new Set(body.geometry.index.array)){
  framePoint(rig,point.fromBufferAttribute(position,vertex),local);
  if(local.y<-.075||local.y>.14||Math.abs(local.x)>.155)continue;
  let torso=0;
  for(const channel of component){
   if(/^(?:pelvis|spine[12]?)$/.test(rig.boneRoles[skinIndex[channel](vertex)]))torso+=skinWeight[channel](vertex);
  }
  if(torso>.69)heights.push(local.y);
 }
 if(heights.length>12)return percentile(heights,.06);
}

// Keep the shirt's lower edge outside whatever bottoms are worn (fitted
// denim, the modular shorts/jeans or an uploaded scan's legs). The fitted
// shirt hugs the body now, so without this the waistband shows through it.
const bottomLayer=/^(?:option742_bottom_(?:jeans|shorts)|Uploaded Wardrobe (?:pants|shorts|legs))$/;
function layerShirtOverBottoms(root,state,shirt,pants) {
 if(!shirt)return;
 const geometry=shirt.geometry;
 const positions=geometry.attributes.position;
 shirt.restPositions??=positions.array.slice();
 positions.array.set(shirt.restPositions);
 positions.needsUpdate=true;
 const sources=[];
 if(pants)sources.push(pants.mesh);
 else root.traverse(mesh=>{if(mesh.isSkinnedMesh&&mesh.visible&&bottomLayer.test(mesh.name))sources.push(mesh);});
 if(!sources.length){geometry.computeVertexNormals();return;}
 // Layers can be authored in different rest poses, so compare them as they
 // are actually drawn and carry each correction back into the shirt's rest.
 root.updateMatrixWorld(true);
 const cell=.02,grid=new Map(),p=new Vector3(),n=new Vector3();
 const corners=[0,0,0].map(()=>new Vector3());
 const weights=[[1,0,0],[0,1,0],[0,0,1],[1/3,1/3,1/3],[.5,.5,0],[0,.5,.5],[.5,0,.5],[2/3,1/6,1/6],[1/6,2/3,1/6],[1/6,1/6,2/3]];
 for(const mesh of sources){
  mesh.skeleton?.update();
  const position=mesh.geometry.attributes.position,index=mesh.geometry.index;
  const posed=new Float32Array(position.count*3);
  for(let v=0;v<position.count;v++){mesh.getVertexPosition(v,p).applyMatrix4(mesh.matrixWorld).toArray(posed,v*3);}
  const triangles=index ? index.count/3 : position.count/3;
  for(let t=0;t<triangles;t++){
   for(let c=0;c<3;c++)corners[c].fromArray(posed,(index ? index.getX(t*3+c) : t*3+c)*3);
   n.subVectors(corners[1],corners[0]).cross(p.subVectors(corners[2],corners[0]));
   if(n.lengthSq()<1e-12)continue;
   n.normalize();
   for(const [a,b,c] of weights){
    p.set(0,0,0).addScaledVector(corners[0],a).addScaledVector(corners[1],b).addScaledVector(corners[2],c);
    const key=cellKey(Math.floor(p.x/cell),Math.floor(p.y/cell),Math.floor(p.z/cell));
    let bucket=grid.get(key);
    if(!bucket)grid.set(key,bucket=[]);
    if(bucket.length<16*7)bucket.push(p.x,p.y,p.z,n.x,n.y,n.z,-1);
   }
  }
 }
 const mesh=shirt.mesh;
 mesh.skeleton.update();
 const {skinIndex,skinWeight}=geometry.attributes;
 const local=new Vector3(),surface=new Vector3(),normal=new Vector3(),rest=new Vector3();
 const blend=new Matrix4(),bone=new Matrix4(),toWorld=new Matrix3(),linear=new Matrix3();
 const top=(shirt.hem??0)+.16;
 const clearance=.014;
 for(let vertex=0;vertex<positions.count;vertex++){
  rest.fromBufferAttribute(positions,vertex);
  if(framePoint(state.rig,rest,local).y>top)continue;
  let arm=0;
  for(const channel of component)if(/arm|hand|finger|thumb|index|middle|ring|pinky/.test(state.rig.boneRoles[skinIndex[channel](vertex)]??""))arm+=skinWeight[channel](vertex);
  if(arm>.5)continue;
  mesh.getVertexPosition(vertex,p).applyMatrix4(mesh.matrixWorld);
  const distance=nearestSurface(grid,cell,p,surface,normal,4);
  if(distance===false||distance>.08)continue;
  const gap=p.clone().sub(surface).dot(normal);
  if(gap>=clearance)continue;
  // Blended skinning transform of this vertex (rest -> world), linear part.
  blend.set(0,0,0,0,0,0,0,0,0,0,0,0,0,0,0,0);
  for(const channel of component){
   const w=skinWeight[channel](vertex);
   if(!w)continue;
   const j=skinIndex[channel](vertex);
   bone.fromArray(mesh.skeleton.boneMatrices,j*16);
   for(let e=0;e<16;e++)blend.elements[e]+=bone.elements[e]*w;
  }
  bone.copy(mesh.matrixWorld).multiply(mesh.bindMatrixInverse).multiply(blend).multiply(mesh.bindMatrix);
  linear.setFromMatrix4(bone);
  if(Math.abs(linear.determinant())<1e-8)continue;
  const push=normal.multiplyScalar(clearance-gap).applyMatrix3(linear.invert());
  rest.add(push);
  positions.setXYZ(vertex,rest.x,rest.y,rest.z);
 }
 positions.needsUpdate=true;
 geometry.computeVertexNormals();
 geometry.computeBoundingSphere();
}

function tuckDenim(state,hem,pants) {
 if(!pants)return;
 if(!Number.isFinite(hem)){
  pants.mesh.geometry=pants.geometry;
  return;
 }
 if(pants.tuckHeight!==hem){
  pants.tucked?.dispose();
  const positions=pants.geometry.attributes.position;
  const depths=new Float32Array(positions.count);
  const point=new Vector3(), local=new Vector3();
  for(let i=0;i<positions.count;i++)depths[i]=framePoint(state.rig,point.fromBufferAttribute(positions,i),local).y-hem-.018;
  pants.tucked=clipGarmentSurface(pants.geometry,depths,1);
  pants.tuckHeight=hem;
 }
 pants.mesh.geometry=pants.tucked??pants.geometry;
}

function maskOriginalBody(state,shirt,pants,modelId) {
 const {body,rig}=state;
 resetMask(state);
 if(!shirt&&!pants)return;
 const original=body.geometry;
 const {position,skinIndex,skinWeight,profileRestFace}=original.attributes;
 const separateNeck=shirt&&(modelId==="profile-4"||shirt.suppliedShirt&&modelId==="profile-5")&&profileRestFace;
 const originalCollar=shirt?.suppliedShirt&&modelId==="resident-10"&&profileRestFace;
 const hideNativeCuffs=shirt?.suppliedShirt&&Boolean(nativeCuffOverlap[modelId]);
 const point=new Vector3(), local=new Vector3(), relative=new Vector3();
 const neck=rig.points.get("neck")??rig.points.get("spine2");
 const collar=framePoint(rig,neck,new Vector3());
 const edges=boneSegments(rig,"shirt");
 const cuffs=["l","r"].filter(side=>edges.has(side+"forearm")).map(side=>({side,segment:edges.get(side+"forearm")}));
 const shoulders=["lupperarm","rupperarm"].map(key=>edges.get(key)).filter(Boolean);
 const ankles=["lfoot","rfoot"].map(key=>rig.points.get(key));
 const footHeight=Math.max(...ankles.filter(Boolean).map(point=>framePoint(rig,point,local).y))-.015;
 const distances=new Float32Array(position.count);
 for(let vertex=0;vertex<position.count;vertex++){
  point.fromBufferAttribute(position,vertex);
  framePoint(rig,point,local);
  let arm=0,handWeight=0;
  for(const channel of component){
   const key=rig.boneRoles[skinIndex[channel](vertex)];
   if(/^[lr](?:clavicle|upperarm|forearm|hand|finger)/.test(key)||/^clavicle[lr]$/.test(key))arm+=skinWeight[channel](vertex);
   if(/^[lr](?:hand|finger)/.test(key)||/^(?:thumb|index|middle|ring|pinky)\d+[lr]$/.test(key))handWeight+=skinWeight[channel](vertex);
  }
  let beyondCuff=false,nativeCuffCut=-.10;
  const armCut=cuffs.reduce((cut,{side,segment})=>{
   relative.copy(point).sub(segment.first);
   const depth=relative.dot(segment.axis);
   const radius=relative.addScaledVector(segment.axis,-depth).length();
   if(depth<-.12||radius>.145)return cut;
   if(depth>segment.length-.020 && depth<segment.length+.17)beyondCuff=true;
   if(hideNativeCuffs){
    const underSleeve=Math.min(depth-segment.length*.63,segment.length+.004-depth,.099-radius,(arm-.24)*.10);
    nativeCuffCut=Math.max(nativeCuffCut,underSleeve);
   }
   return Math.max(cut,Math.min(segment.length+(shirt?.cuffs?.[side]??-.024)-depth,(arm-.18)*.09));
  },-.10);
  const upperCut=shoulders.reduce((cut,segment)=>{
   relative.copy(point).sub(segment.first);
   const depth=relative.dot(segment.axis);
   const radius=relative.addScaledVector(segment.axis,-depth).length();
   return Math.max(cut,Math.min(depth+.042,segment.length+.052-depth,.146-radius,(arm-.19)*.12));
  },-.10);
  const neckRadius=Math.hypot(local.x-collar.x,(local.z-collar.z)*.87);
  const fittedNeck=state.fittedNeck;
  const neckClearance=Math.max(collar.y-local.y-(fittedNeck ? .018 : .050),neckRadius-(fittedNeck ? .089 : .129)*rig.height);
  const torsoCut=Math.min(local.y-(shirt?.hem??-.050)+.005,collar.y-local.y+.054,neckClearance,
   .47*rig.height-Math.abs(local.x));
  // The separately fitted scan already supplies the neck. Hide the old body
  // rim exposed by the wider Olive collar and leave all head meshes intact.
  let keepNeck=false;
  const neckline=separateNeck?Math.min(profileRestFace.getY(vertex)-1.373,.142-Math.abs(profileRestFace.getX(vertex))):-.10;
  if(originalCollar){
   const height=profileRestFace.getY(vertex);
   const across=Math.abs(profileRestFace.getX(vertex));
   // Retain the original neck beneath the crew opening and let the usual
   // shirt mask hide the shoulder outside it.
   keepNeck=height>1.365&&across<(height<1.468 ? .084 : .105);
  }
  const hand=handWeight>.28 || beyondCuff&&arm>.40;
  const shirtCut=shirt&&!hand&&!keepNeck?Math.max(armCut,upperCut,torsoCut,neckline):-.10;
  const pantsCut=pants&&!hand&&arm<.48 ? Math.min((pants.waist??.06)-.015-local.y,local.y-footHeight-.018) : -.10;
  distances[vertex]=Math.max(shirtCut,pantsCut,nativeCuffCut);
 }
 const clipped=clipGarmentSurface(original,distances,12);
 if(clipped){
  body.geometry=clipped;state.original=original;state.mask=clipped;
 }
}

function resetMask(state) {
 if(!state.mask)return;
 if(state.body.geometry===state.mask)state.body.geometry=state.original;
 state.mask.dispose();
 state.mask=null;
}

function coverOriginalStarterSleeves(root,shirt) {
 if(shirt)setStarterArmOutfit(root,null);
 root.traverse(mesh=>{
  if(mesh.userData.armSource!=="anatomy-male-arm.glb")return;
  const side=mesh.name.at(-1).toLowerCase();
  for(const material of [mesh.material,mesh.customDepthMaterial]){
   if(!material)continue;
   let uniform=physicalSleeves.get(material);
   if(!uniform){
    if(!shirt)continue;
    uniform={enabled:{value:0},boundary:{value:-.05}};
    physicalSleeves.set(material,uniform);
    const compile=material.onBeforeCompile;
    const key=material.customProgramCacheKey();
    material.onBeforeCompile=function(shader,renderer){
     compile.call(this,shader,renderer);
     shader.uniforms.profilePhysicalSleeve=uniform.enabled;
     shader.uniforms.profilePhysicalSleeveBoundary=uniform.boundary;
     shader.fragmentShader=shader.fragmentShader.replace("#include <common>","#include <common>\nuniform float profilePhysicalSleeve; uniform float profilePhysicalSleeveBoundary;")
      .replace("#include <clipping_planes_fragment>","#include <clipping_planes_fragment>\nif(profilePhysicalSleeve>.5&&sleeveDepth.y<profilePhysicalSleeveBoundary)discard;");
    };
    material.customProgramCacheKey=()=>`${key}|source-clothing-sleeves`;
    material.needsUpdate=true;
   }
   uniform.enabled.value=shirt ? 1 : 0;
   if(shirt)uniform.boundary.value=shirt.cuffs?.[side]??-.055;
  }
 });
}

/** Call after the existing wardrobe selection has applied its usual layers. */
export function setProfileScanClothing(root,{shirt,pants,pantsTint,modelId}={}) {
 modelId=avatarBaseModel(modelId);
 let state=fittedByRoot.get(root);
 if(!state && !shirt && !pants)return {shirt:false,pants:false};
 if(!state){
  const body=findBody(root);
  const rig=body&&restRig(body);
  if(!rig)return {shirt:false,pants:false};
  state={body,rig,pieces:{},fittedNeck:Boolean(root.getObjectByName("Fitted starter profile head"))};
  fittedByRoot.set(root,state);
 }
 for(const [slot,asset] of Object.entries({shirt,pants})){
  if(asset===undefined)continue;
  let piece=state.pieces[slot];
  if(asset && piece?.asset!==asset){
   const next=fittedGarment(root,state.body,asset,slot,state.rig,modelId);
   if(next){
    if(piece){piece.mesh.removeFromParent();piece.geometry.dispose();piece.tucked?.dispose();piece.mesh.material.dispose();}
    state.pieces[slot]=piece=next;
   }
  }
  if(piece)piece.mesh.visible=Boolean(asset && piece.asset===asset);
 }
 const resolvedShirt=state.pieces.shirt?.mesh.visible?state.pieces.shirt:null;
 const resolvedPants=state.pieces.pants?.mesh.visible?state.pieces.pants:null;
 if(resolvedPants)tuckDenim(state,resolvedShirt?.hem??nativeTopHem(root,state,modelId),resolvedPants);
 layerShirtOverBottoms(root,state,resolvedShirt,resolvedPants);
 // Uploaded scans already run the proven wardrobe transition cut, including
 // their fused hands. Native rigs need a mask under the real garment shell.
 if(!modelId?.startsWith("profile-scan-"))maskOriginalBody(state,resolvedShirt,resolvedPants,modelId);
 root.traverse(mesh=>{
  if(resolvedShirt && oldShirts.test(mesh.name) || resolvedPants && oldPants.test(mesh.name))mesh.visible=false;
 });
 coverOriginalStarterSleeves(root,resolvedShirt);
 if(resolvedPants)tintDenim(resolvedPants.mesh.material,pantsTint);
 return {shirt:Boolean(resolvedShirt),pants:Boolean(resolvedPants)};
}

// The supplied denim texture is a very dark wash (about 0.009 linear). The
// white starter colour keeps it as authored; any other colour is reached by
// scaling the albedo so the dark wash reads as that denim tone.
const denimWashLinear=0.0086;
function tintDenim(material,tint){
 if(!material?.color)return;
 if(!/^#[\da-f]{6}$/i.test(tint||"")||/^#f4f4f1$/i.test(tint)){material.color.setRGB(1,1,1);return;}
 material.color.set(tint).multiplyScalar(0.85/denimWashLinear);
}

/** Restore the prior rest geometry before the base wardrobe changes. */
export function restoreProfileScanBody(root) {
 const state=fittedByRoot.get(root);
 if(state)resetMask(state);
}

export function disposeProfileScanClothing(root) {
 const state=fittedByRoot.get(root);
 if(!state)return;
 resetMask(state);
 coverOriginalStarterSleeves(root,null);
 for(const piece of Object.values(state.pieces)){
  piece.mesh.removeFromParent();
  piece.geometry.dispose();
  piece.tucked?.dispose();
  piece.mesh.material.dispose();
 }
 fittedByRoot.delete(root);
}
