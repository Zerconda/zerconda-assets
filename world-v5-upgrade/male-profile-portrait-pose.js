import {Matrix4, Quaternion, Vector3} from "three";
import {poseMaleProfileArms} from "./male-profile-standing-arms.js?v=20261208-v254";
import {alignMaleProfileFootwear, poseMaleProfileStance} from "./male-profile-standing-pose.js?v=20261205-profile-starter-shoes";

export {alignMaleProfileFootwear};

const referenceStance={
 ankleSpacing:.180, toeOut:[0,0], stagger:0, forwardBias:.010,
 balanceKnees:true, levelSoleRoll:true, alignSoleYaw:true,
};

// The scan meshes have baked facial asymmetry in their original bind pose.
// The actual eye line corrects yaw and roll without reshaping the face.
const faceAcross=new Map([
 ["profile-scan-gangster",[.075,.002,-.002]],
 ["profile-scan-beige-tee",[.0684,0,.0021]],
 ["profile-scan-beige-knit",[.068,0,-.010]],
 ["profile-scan-casual-confidence",[.0774,.004,-.0108]],
]);

function applyWorldRotation(bone, rotation) {
 const inverse=bone.parent.getWorldQuaternion(new Quaternion()).invert();
 bone.quaternion.copy(inverse.multiply(rotation));
 bone.updateWorldMatrix(false,true);
}

function facePose(root, modelId) {
 let head,bindRotation;
 root.traverseVisible(mesh=>{
  if(head||!mesh.isSkinnedMesh)return;
  const index=mesh.skeleton.bones.findIndex(bone=>/(?:[ _]head|^head)$/i.test(bone.name));
  if(index<0)return;
  head=mesh.skeleton.bones[index];
  const bind=mesh.skeleton.boneInverses[index].clone().invert();
  bindRotation=new Quaternion().setFromRotationMatrix(new Matrix4().extractRotation(bind));
 });
 if(!head?.parent||!bindRotation)return;
 if(modelId==='reference-hero-v180'||modelId==='classic'){
  // Their tuned standing idle supplies the straight-ahead face pitch.
  return {head,target:head.getWorldQuaternion(new Quaternion())};
 }
 const facing=root.getWorldQuaternion(new Quaternion());
 const eyes=faceAcross.get(modelId);
 if(eyes){
  const width=new Vector3(...eyes).normalize();
  facing.multiply(new Quaternion().setFromUnitVectors(width,new Vector3(1,0,0)));
 }
 return {head,target:facing.multiply(bindRotation)};
}

function faceForward(pose) {
 if(!pose)return;
 const {head,target}=pose;
 const neck=head.parent;
 const carriesShoulders=neck.children.some(bone=>/clavicle|upperarm/i.test(bone.name));
 if(neck.isBone&&neck.parent&&/[ _]neck$/i.test(neck.name)&&!carriesShoulders){
  const adjustment=target.clone().multiply(head.getWorldQuaternion(new Quaternion()).invert());
  const neckPart=new Quaternion().slerp(adjustment,.34);
  applyWorldRotation(neck,neckPart.multiply(neck.getWorldQuaternion(new Quaternion())));
 }
 applyWorldRotation(head,target);
}

function levelShoulders(root,joinedWrist) {
 const bones=[];
 root.traverse(bone=>{if(bone.isBone)bones.push(bone)});
 // On the Bip01 scans, the lowest spine joint also carries both thighs.
 // The Casual Confidence scan needs the pelvis and torso to turn together.
 const pivot=bones.find(bone=>(joinedWrist?/[ _]pelvis$/i:/(?:[ _]spine1|^spine_01)$/i).test(bone.name));
 const left=bones.find(bone=>/L[ _]UpperArm$/i.test(bone.name));
 const right=bones.find(bone=>/R[ _]UpperArm$/i.test(bone.name));
 const head=bones.find(bone=>/(?:[ _]head|^head)$/i.test(bone.name));
 if(!pivot?.parent||!left||!right)return;

 const leftShoulder=left.getWorldPosition(new Vector3());
 const rightShoulder=right.getWorldPosition(new Vector3());
 const center=leftShoulder.clone().lerp(rightShoulder,.5);
 if(head)center.lerp(head.getWorldPosition(new Vector3()),.65);
 const across=leftShoulder.sub(rightShoulder).normalize();
 const up=center.sub(pivot.getWorldPosition(new Vector3())).projectOnPlane(across).normalize();
 if(up.lengthSq()<.9||across.lengthSq()<.9)return;

 const forward=across.clone().cross(up);
 const torso=new Quaternion().setFromRotationMatrix(new Matrix4().makeBasis(across,up,forward));
 const turn=root.getWorldQuaternion(new Quaternion()).multiply(torso.invert());
 const shoes=joinedWrist?bones.filter(bone=>/[LR][ _]Foot$/i.test(bone.name))
  .map(foot=>[foot,foot.getWorldQuaternion(new Quaternion())]):[];
 const parent=pivot.parent.getWorldQuaternion(new Quaternion());
 pivot.quaternion.premultiply(parent.clone().invert().multiply(turn).multiply(parent));
 pivot.updateWorldMatrix(false,true);
 for(const [foot,rotation] of shoes){
  foot.quaternion.copy(foot.parent.getWorldQuaternion(new Quaternion()).invert().multiply(rotation));
  foot.updateWorldMatrix(false,true);
 }
}

export function poseMaleProfilePortrait(root,{modelId}={}) {
 const joinedWrist=modelId==="profile-scan-casual-confidence";
 root.updateWorldMatrix(true,true);
 const headPose=facePose(root,modelId);
 levelShoulders(root,joinedWrist);
 // Shared-body presets stand feet under the hips with a slight toe-out.
 const shared=/^z[mf]-\d+$/.test(modelId??"");
 const stance=joinedWrist?{...referenceStance,floorLevel:0}:shared?{...referenceStance,ankleSpacing:.112,toeOut:[3,3]}:referenceStance;
 poseMaleProfileStance({root},stance);
 faceForward(headPose);
 poseMaleProfileArms(root,{modelId});
}
