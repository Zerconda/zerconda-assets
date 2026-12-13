import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

const smooth=(low,high,value)=>T.MathUtils.smoothstep(value,low,high);

function idleMesh(source,transform){
 const geometry=source.geometry.clone().applyMatrix4(transform);
 const mesh=new T.Mesh(geometry,source.material);
 mesh.receiveShadow=true;
 mesh.frustumCulled=false;
 const positions=geometry.attributes.position;
 const normals=geometry.attributes.normal;
 const rest=positions.array.slice();
 const restNormals=normals.array.slice();
 positions.setUsage(T.DynamicDrawUsage);
 normals.setUsage(T.DynamicDrawUsage);
 const bodyWeights=new Float32Array(positions.count);
 const chestWeights=new Float32Array(positions.count);
 const headWeights=new Float32Array(positions.count);
 for(let i=0;i<positions.count;i++){
  const y=rest[i*3+1];
  bodyWeights[i]=smooth(.19,1.25,y);
  chestWeights[i]=smooth(.86,1.26,y)*(1-smooth(1.32,1.48,y));
  headWeights[i]=smooth(1.30,1.48,y);
 }
 return {mesh,update(shift,breath,glance){
  for(let i=0;i<positions.count;i++){
   const offset=i*3;
   const x=rest[offset],y=rest[offset+1],z=rest[offset+2];
   if(bodyWeights[i]===0)continue;
   const angle=glance*headWeights[i];
   const cos=Math.cos(angle),sin=Math.sin(angle);
   positions.setXYZ(i,x*cos+z*sin+shift*bodyWeights[i],y+breath*.35*chestWeights[i],z*cos-x*sin+breath*chestWeights[i]);
   const nx=restNormals[offset],ny=restNormals[offset+1],nz=restNormals[offset+2];
   normals.setXYZ(i,nx*cos+nz*sin,ny,nz*cos-nx*sin);
  }
  positions.needsUpdate=true;
  normals.needsUpdate=true;
 }};
}

export function addOrchardProduceVisitor(farm){
 const visitor=new T.Group();
 visitor.name='Orchard produce stand visitor';
 visitor.position.set(-4.61,.004,11.52);
 visitor.rotation.y=-.22;
 visitor.userData.dynamicScenery=true;
 farm.add(visitor);
 const meshes=[];
 let elapsed=0,accumulator=0;
 visitor.userData.updateIdle=(dt,player)=>{
  if(!meshes.length||Math.hypot(player.x-farm.position.x-visitor.position.x,player.z-farm.position.z-visitor.position.z)>22)return;
  elapsed+=dt;
  accumulator+=dt;
  if(accumulator<1/24)return;
  accumulator=0;
  const shift=.026*Math.sin(elapsed*.87)+.009*Math.sin(elapsed*.43);
  const breath=.012*Math.sin(elapsed*1.73);
  const cycle=elapsed%12.6;
  const glance=.27*(smooth(1.0,2.1,cycle)-smooth(3.0,4.15,cycle))-.23*(smooth(7.0,8.1,cycle)-smooth(9.25,10.55,cycle));
  for(const part of meshes)part.update(shift,breath,glance);
 };
 visitor.userData.ready=new GLTFLoader().loadAsync(new URL('./orchard-produce-visitor-v675.glb',import.meta.url).href).then(({scene})=>{
  const bounds=new T.Box3().setFromObject(scene),center=bounds.getCenter(new T.Vector3());
  const height=bounds.max.y-bounds.min.y;
  if(!Number.isFinite(height)||height<.1)throw Error('Invalid visitor dimensions');
  const scale=1.69/height;
  const model=new T.Group();
  model.scale.setScalar(scale);
  model.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
  model.add(scene);

  model.updateMatrixWorld(true);
  scene.traverse(mesh=>{
   if(!mesh.isMesh)return;
   for(const texture of Object.values(mesh.material)){
    if(!texture?.isTexture)continue;
    texture.anisotropy=8;
    texture.userData.preserveAuthoredAtlas=true;
   }
   meshes.push(idleMesh(mesh,mesh.matrixWorld));
  });
  for(const part of meshes)visitor.add(part.mesh);
  return true;
 }).catch(error=>{console.warn('Orchard visitor:',error);return false;});
 return visitor;
}
