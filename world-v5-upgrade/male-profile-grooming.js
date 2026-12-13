import {optionThreeGrooming} from "./male-option-three-grooming.js";
import {optionThreeSkinColor,optionThreeSkinNormal,optionThreeJawLight} from "./male-option-three-surface.js";
import {
 starterGroomingStyle, starterGroomingDeclarationsFor, starterGroomingSkin, setStarterGroomingCoat,
} from "./starter-grooming.js";
import {maleProfileEyeDeclarations,maleProfileEyeColor} from "./male-profile-eyes.js";
import {maleHairMaskGLSL,maleHairTintGLSL,applyMaleModularBrows} from "./male-profile-hair.js";
import {optionTwoGrooming,optionTwoFaceColor,optionTwoFaceNormal} from "./male-option-two-grooming.js?v=20261204-option-four-profile";
import {makeOptionFourSourceFace} from "./male-option-four-source-face.js?v=20261205-option-four-eye-neck";
import {optionFourGrooming} from "./male-option-four-grooming.js?v=20261204-option-four-profile";
import {optionFourFaceColor,optionFourFaceNormal,optionFourEyeColor} from "./male-option-four-face.js";
import {optionFiveGrooming} from "./male-option-five-grooming.js";
import {optionFiveScanSurface,optionFiveScanNormal,optionFiveIris,optionFiveJawLight} from "./male-option-five-face.js";
import {makeOptionFiveHeadReference} from "./male-option-five-reconstructed-face.js";
import {avatarBaseModel} from "./avatar-presets.js?v=20261208-v111";

// Mouth center and measured scale from each avatar's unposed face.
// Map the cheeks, mouth and chin into the coordinates used by the groom.
const faces = {
 "classic": {
  material:"m025_head", center:[0,1.610,.133], scale:[1.02,.89,.88], skin:"#cd9d7e",
  grooming:optionTwoGrooming, color:optionTwoFaceColor, normal:optionTwoFaceNormal,
 },
 "resident-10": {material:"Skin", center:[.001,1.547,.162], scale:[1.10,1.14,1.10], grooming:optionThreeGrooming, color:optionThreeSkinColor, normal:optionThreeSkinNormal, jawLight:optionThreeJawLight},
 "profile-4": {
  material:"Fitted Scan Face", center:[.0014,1.5395,.1591], scale:[1.03,1.08,.93], skin:"#784a32",
  centerline:[[1.4922,.0031],[1.5040,.0026],[1.5221,.0020],[1.5295,.0022],[1.5412,.0014],[1.5517,.0007],[1.5600,.0027]],
  grooming:optionFourGrooming, color:optionFourFaceColor, normal:optionFourFaceNormal,
  eye:optionFourEyeColor, eyeRoughness:.34,
 },
 "profile-5": {
  material:"Fitted Scan Face", center:[.0128,1.5597,.1530], scale:[1.02,.88,1.14], skin:"#b88363",
  centerline:[[1.4990,.0153],[1.5125,.0145],[1.5283,.0123],[1.5430,.0110],[1.5597,.0128],[1.5775,.0145]],
  mouthTilt:.024,
  grooming:optionFiveGrooming, color:optionFiveScanSurface, normal:optionFiveScanNormal,
  iris:optionFiveIris, jawLight:optionFiveJawLight,
 },
};
const optionFourSource=makeOptionFourSourceFace(faces["profile-4"]);
const optionFiveHead=makeOptionFiveHeadReference(faces["profile-5"]);

const faceStates=new WeakMap();
const handStates=new WeakMap();

// The scanned chin and philtrum can have different horizontal centers.
function groomingCenterX(reference, y) {
 const line=reference.centerline;
 if(!line)return reference.center[0];
 if(y<=line[0][0])return line[0][1];
 for(let i=1;i<line.length;i++){
  const [endY,endX]=line[i];
  if(y<=endY){
   const [startY,startX]=line[i-1];
   return startX+(endX-startX)*(y-startY)/(endY-startY);
  }
 }
 return line.at(-1)[1];
}

function faceFrame(mesh, reference) {
 const original=mesh.geometry.attributes.profileRestFace;
 if(!original)return null;
 const raw=mesh.geometry.attributes.position;
 const bounds=new Float32Array(original.count*3);
 const xRange=[Infinity,-Infinity], rawXRange=[Infinity,-Infinity];
 for(let i=0;i<original.count;i++){
  const x=original.getX(i), y=original.getY(i);
  const centeredX=x-groomingCenterX(reference,y);
  bounds[3*i]=centeredX*reference.scale[0];
  bounds[3*i+1]=1.601+(y-reference.center[1]-centeredX*(reference.mouthTilt||0))*reference.scale[1];
  bounds[3*i+2]=.113+(original.getZ(i)-reference.center[2])*reference.scale[2];
  xRange[0]=Math.min(x,xRange[0]); xRange[1]=Math.max(x,xRange[1]);
  rawXRange[0]=Math.min(raw.getX(i),rawXRange[0]); rawXRange[1]=Math.max(raw.getX(i),rawXRange[1]);
 }
 const position=new original.constructor(bounds,3);
 mesh.geometry.setAttribute("maleGroomPosition",position);
 const lengthScale=(rawXRange[1]-rawXRange[0])/Math.max(.001,xRange[1]-xRange[0]);
 return {position,lengthScale};
}

export function prepareClassicProfileFace(root, Attribute) {
 root.updateMatrixWorld(true);
 const point=root.position.clone();
 root.traverse(mesh=>{
  if(!mesh.isSkinnedMesh||mesh.material?.name!=="m025_head"
   ||mesh.geometry.hasAttribute("profileRestFace"))return;
  const geometry=mesh.geometry;
  const raw=geometry.attributes.position;
  const positions=new Float32Array(raw.count*3);
  mesh.skeleton.update();
  for(let i=0;i<raw.count;i++)mesh.getVertexPosition(i,point).applyMatrix4(mesh.matrixWorld).toArray(positions,i*3);
  geometry.setAttribute("profileRestFace",new Attribute(positions,3));
 });
}

function attachFaceShader(mesh,state,model,reference) {
 const source=state.source;
 const material=source.clone();
 const scan=model==="profile-4"||model==="profile-5";
 if(scan)material.normalScale.multiplyScalar(reference.normalStrength??.42);
 material.onBeforeCompile=(shader,renderer)=>{
  source.onBeforeCompile(shader,renderer);
  shader.uniforms.fittedSkin=state.skin;
  shader.uniforms.starterBeard=state.style;
  shader.uniforms.starterHair=state.hair;
  shader.uniforms.starterHairActive=state.hairActive;
  shader.uniforms.fittedScalp=state.hair;
  shader.uniforms.fittedHairActive=state.hairActive;
  shader.uniforms.fittedIris=state.iris;
  shader.uniforms.fittedIrisActive=state.irisActive;
  shader.uniforms.keepSourceMustache=state.keepSourceMustache;
  shader.vertexShader=shader.vertexShader
   .replace("#include <common>",`#include <common>
attribute vec3 profileRestFace;
attribute vec3 maleGroomPosition;
varying vec3 fittedPosition;
varying vec3 starterPosition;
`)
   .replace("#include <begin_vertex>",`#include <begin_vertex>
fittedPosition=profileRestFace;
starterPosition=maleGroomPosition;
`);
  shader.fragmentShader=shader.fragmentShader
   .replace("#include <common>",`#include <common>
varying vec3 fittedPosition;
varying vec3 starterPosition;
uniform vec3 fittedSkin;
uniform float starterBeard;
uniform vec3 starterHair;
uniform float starterHairActive;
uniform vec3 fittedScalp;
uniform float fittedHairActive;
uniform vec3 fittedIris;
uniform float fittedIrisActive;
uniform float keepSourceMustache;
${starterGroomingDeclarationsFor(reference.grooming)}
${maleProfileEyeDeclarations(model,reference.eyes)}
`)
   .replace("#include <color_fragment>",`#include <color_fragment>
#ifdef USE_MAP
vec3 faceBase=diffuseColor.rgb;
${reference.color??"vec3 bare=faceBase;"}
${reference.hairMask??maleHairMaskGLSL(model)}
vec3 tonedSkin=${reference.skin?
 "mix(bare*fittedSkin/(1.+max(fittedSkin-1.,vec3(0.))*bare*.52),faceBase,maleHairMask)" : "bare"};
diffuseColor.rgb=tonedSkin;
${reference.eye??maleProfileEyeColor(model)}
${reference.iris??""}
${reference.hairTint??maleHairTintGLSL(model)}
${reference.grooming?.skin??starterGroomingSkin}
#endif
`);
  if(reference.eyeRoughness)shader.fragmentShader=shader.fragmentShader.replace("#include <roughnessmap_fragment>",`#include <roughnessmap_fragment>
#ifdef USE_MAP
roughnessFactor=mix(roughnessFactor,${reference.eyeRoughness},maleEyeMask);
#endif
`);
  if(reference.normal)shader.fragmentShader=shader.fragmentShader.replace("#include <normal_fragment_maps>",`#include <normal_fragment_maps>
#ifdef USE_MAP
${reference.normal}
#endif
`);
  if(reference.jawLight)shader.fragmentShader=shader.fragmentShader.replace("#include <emissivemap_fragment>",`#include <emissivemap_fragment>
#ifdef USE_MAP
${reference.jawLight}
#endif
`);
 };
 material.customProgramCacheKey=()=>source.customProgramCacheKey()+"-male-groom-"+model+"-"+(reference.grooming?.id??"");
 mesh.material=material;
 state.material=material;
}

function maleProfileColor(color,reference) {
 const baseline=color.clone().set(reference);
 color.setRGB(color.r/baseline.r,color.g/baseline.g,color.b/baseline.b);
}

function setClassicHandSkin(mesh,skin) {
 const current=mesh.material;
 let state=handStates.get(mesh);
 if(state?.source===current){
  mesh.material=state.material;
 }else if(!state||state.material!==current){
  state?.material.dispose();
  state={source:current,material:current.clone(),color:{value:current.color.clone()}};
  const color=state.color;
  state.material.onBeforeCompile=(shader,renderer)=>{
   current.onBeforeCompile(shader,renderer);
   shader.uniforms.classicHandSkin=color;
   shader.fragmentShader=shader.fragmentShader
    .replace("#include <common>","#include <common>\nuniform vec3 classicHandSkin;")
    .replace("#include <color_fragment>",`#include <color_fragment>
#ifdef USE_MAP
float warmth=diffuseColor.r-diffuseColor.b;
float corner=1.-smoothstep(.234,.282,min(vMapUv.x,1.-vMapUv.x));
float skinMask=smoothstep(.823,.855,vMapUv.y)*corner*smoothstep(.018,.085,warmth);
diffuseColor.rgb*=mix(vec3(1.),classicHandSkin,skinMask);
#endif
`);
  };
  state.material.customProgramCacheKey=()=>current.customProgramCacheKey()+"-classic-hand-skin";
  mesh.material=state.material;
  handStates.set(mesh,state);
 }
 maleProfileColor(state.color.value.set(skin||"#cd9d7e"),"#cd9d7e");
}

export function setOtherMaleProfileFace(root,{skin,eyes,facialHair},model,hair) {
 model=avatarBaseModel(model);
 const base=faces[model];
 if(!base)return;
 if(model==="resident-10")applyMaleModularBrows(root,hair);
 root.traverse(mesh=>{
  if(!mesh.isSkinnedMesh)return;
  const current=mesh.material;
  let reference=base;
  if(model==="profile-4"&&(current?.userData?.optionFourExactHead||current?.userData?.optionFourExactNeck)){
   reference=optionFourSource;
  }else if(model==="profile-5"&&current?.userData?.optionFiveReplacement)reference=optionFiveHead;
  if(model==="classic"&&current?.name==="m025_body"){
   setClassicHandSkin(mesh,skin);
   return;
  }
  if(current?.name!==reference.material||!mesh.geometry.attributes.profileRestFace)return;
  let state=faceStates.get(mesh);
  if(!state){
   const frame=faceFrame(mesh,reference);
   if(!frame)return;
   const makeColor=()=>({value:current.color.clone()});
   state={source:current,frame,skin:makeColor(),hair:makeColor(),iris:makeColor(),
    style:{value:0},hairActive:{value:0},irisActive:{value:0},keepSourceMustache:{value:0}};
   faceStates.set(mesh,state);
   attachFaceShader(mesh,state,model,reference);
  }else if(current===state.source){
   mesh.material=state.material;
  }else if(current!==state.material){
   state.material.dispose();
   state.source=current;
   attachFaceShader(mesh,state,model,reference);
  }
  if(reference.skin)maleProfileColor(state.skin.value.set(skin||reference.skin),reference.skin);
  state.hair.value.set(hair?.color||"#151515");
  state.hairActive.value=Number(Boolean(hair?.color&&hair.color!=="#151515"));
  state.iris.value.set(eyes||"#58402e");
  state.irisActive.value=Number(Boolean(eyes));
  const style=starterGroomingStyle(facialHair);
  const keepSourceMustache=reference.sourceMustache&&style===3&&!state.hairActive.value;
  state.keepSourceMustache.value=Number(keepSourceMustache);
  state.style.value=keepSourceMustache?0:style;
  setStarterGroomingCoat(mesh,state,state.frame.position,state.frame.lengthScale,reference.grooming);
 });
}
