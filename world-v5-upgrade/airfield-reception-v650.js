import {completeAirfieldAttendant} from './airfield-attendant-fit-v650.js';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';

export function createAirfieldReception(root,{getPlayer,register,startJump,canTalk=()=>true}){
 const dark=new THREE.MeshStandardMaterial({color:'#202830',roughness:.42});
 const keys=new THREE.MeshStandardMaterial({color:'#6d7984',roughness:.49});
 const display=new THREE.MeshBasicMaterial({color:'#44a1cf'});
 const cube=new THREE.BoxGeometry(1,1,1);
 function box(parent,w,h,d,x,y,z,material){
  const mesh=new THREE.Mesh(cube,material);
  mesh.scale.set(w,h,d);mesh.position.set(x,y,z);parent.add(mesh);return mesh;
 }
 for(const x of [-8.68,-5.31]){
  box(root,.32,.075,.25,x,1.25,-3.78,dark);
  box(root,.085,.061,.24,x-.108,1.305,-3.78,dark);
  box(root,.123,.006,.057,x+.051,1.292,-3.852,display);
  for(let row=0;row<3;row++)for(let column=0;column<3;column++)
   box(root,.026,.006,.022,x+.01+column*.038,1.291,-3.80+row*.032,keys);
 }
 const frame=new THREE.MeshStandardMaterial({color:'#a0aab1',metalness:.68,roughness:.34});
 const television=box(root,.16,2.62,6.40,-11.17,2.39,.90,frame);
 television.name='Flight information wall television';
 box(root,.08,2.53,6.30,-11.075,2.39,.90,dark);
 const canvas=document.createElement('canvas');canvas.width=1536;canvas.height=640;
 const ctx=canvas.getContext('2d');
 const background=ctx.createLinearGradient(0,0,0,640);
 background.addColorStop(0,'#061b36');background.addColorStop(1,'#030c19');
 ctx.fillStyle=background;ctx.fillRect(0,0,1536,640);
 const header=ctx.createLinearGradient(0,0,1536,140);
 header.addColorStop(0,'#072442');header.addColorStop(.49,'#10447b');header.addColorStop(1,'#126a9b');
 ctx.fillStyle=header;ctx.fillRect(0,0,1536,153);
 ctx.fillStyle='#6bcaff';ctx.fillRect(0,150,1536,3);
 ctx.fillStyle='#f7fbff';ctx.textBaseline='middle';ctx.font='700 78px system-ui';
 ctx.fillText('NORTH AIRFIELD',175,77);
 function icon(type,x,y){
  ctx.save();ctx.translate(x,y);ctx.strokeStyle='#eaf7ff';ctx.fillStyle='#eaf7ff';ctx.lineWidth=6;
  ctx.lineCap='round';ctx.lineJoin='round';
  ctx.beginPath();
  if(type==='headset'){
   ctx.arc(0,0,25,Math.PI,0);ctx.moveTo(25,0);ctx.lineTo(25,14);
   ctx.quadraticCurveTo(25,28,7,28);ctx.stroke();
   ctx.fillRect(-31,-1,12,22);ctx.fillRect(19,-1,12,18);
  }else if(type==='chute'){
   ctx.arc(0,0,27,Math.PI,0);ctx.lineTo(-27,0);ctx.stroke();
   ctx.beginPath();ctx.moveTo(-23,1);ctx.lineTo(0,27);ctx.lineTo(23,1);
   ctx.moveTo(0,0);ctx.lineTo(0,27);ctx.stroke();
  }else{
   ctx.moveTo(-35,13);ctx.lineTo(-17,6);ctx.lineTo(-31,-8);ctx.lineTo(-24,-11);
   ctx.lineTo(-6,-4);ctx.lineTo(18,-18);ctx.quadraticCurveTo(33,-23,35,-15);
   ctx.lineTo(7,6);ctx.lineTo(2,22);ctx.lineTo(-7,23);ctx.lineTo(-7,12);
   ctx.lineTo(-24,20);ctx.closePath();ctx.fill();
  }
  ctx.restore();
 }
 icon('plane',91,76);
 for(const [index,label,status,tint,edge,kind] of [
  [0,'Operations Desk','OPEN','#0a742e','#35b269','headset'],
  [1,'Scenic Skydive','ASK AT DESK','#155499','#388ed9','chute'],
  [2,'Outbound Flights','UNAVAILABLE','#922d2f','#cb6260','plane'],
 ]){
  const y=179+index*143;
  ctx.beginPath();ctx.roundRect(36,y,1464,122,18);
  ctx.fillStyle=index%2?'#112b48':'#0d2541';ctx.fill();
  ctx.lineWidth=3;ctx.strokeStyle='#276091';ctx.stroke();
  icon(kind,119,y+59);
  ctx.fillStyle='#f4f8fc';ctx.textAlign='left';ctx.font='700 49px system-ui';ctx.fillText(label,196,y+60);
  const chip=ctx.createLinearGradient(0,y+21,0,y+100);chip.addColorStop(0,edge);chip.addColorStop(.35,tint);chip.addColorStop(1,tint);
  ctx.beginPath();ctx.roundRect(1128,y+22,344,78,13);ctx.fillStyle=chip;ctx.fill();
  ctx.fillStyle='#fff';ctx.textAlign='center';ctx.font='700 35px system-ui';ctx.fillText(status,1300,y+62);
 }
 const map=new THREE.CanvasTexture(canvas);map.colorSpace=THREE.SRGBColorSpace;
 map.anisotropy=8;map.userData.preserveDetail=true;map.userData.keepSharp=true;map.userData.sharpLimit=1536;
 const tvScreen=new THREE.Mesh(new THREE.PlaneGeometry(6.24,2.47),new THREE.MeshBasicMaterial({map,toneMapped:false}));
 tvScreen.rotation.y=Math.PI/2;tvScreen.position.set(-11.027,2.39,.90);root.add(tvScreen);
 const station={x:root.position.x-7,z:root.position.z-4.82};
 const talkTarget={x:station.x,z:root.position.z-2.77};
 const button=document.createElement('button');button.textContent='Talk to the flight attendant';button.style.display='none';document.body.append(button);
 const dialog=document.createElement('dialog');
 dialog.className='airfield-reception-dialog';
 dialog.setAttribute('aria-labelledby','airfield-dialog-title');
 dialog.innerHTML='<h2 id="airfield-dialog-title">Flight attendant</h2><p aria-live="polite"></p><div></div>';
 document.body.append(dialog);
 const style=document.createElement('style');
 style.textContent='.airfield-reception-dialog{box-sizing:border-box;width:min(480px,calc(100% - 32px));padding:22px;background:#122535;color:#eef7fb;border:1px solid #80abc2;border-radius:12px;font:500 15px/1.55 system-ui;z-index:30000}.airfield-reception-dialog::backdrop{background:#00121a88}.airfield-reception-dialog h2{margin:0;font-size:19px}.airfield-reception-dialog div{display:flex;flex-wrap:wrap;gap:8px}.airfield-reception-dialog button{padding:9px 13px;border-radius:6px;border:1px solid #86b8d1;background:#214560;color:#fff;font:600 14px system-ui;cursor:pointer}';
 document.head.append(style);
 const copy=dialog.querySelector('p'),choices=dialog.querySelector('div');
 const audio=new Audio();
 function speak(clip){
  audio.pause();
  audio.src=new URL('./airfield-attendant-'+clip+'-v643.mp3',import.meta.url).href;
  audio.play().catch(()=>{});
 }
 function show(line,options,clip){
  copy.textContent=line;choices.replaceChildren();speak(clip);
  for(const [label,action] of options){
   const choice=document.createElement('button');choice.textContent=label;choice.onclick=action;choices.append(choice);
  }
  choices.firstElementChild?.focus();
 }
 dialog.addEventListener('close',()=>audio.pause());
 function close(){dialog.close()}
 function ask(){show('How can I help you?',[
  ['Can you fly me out of Zerconda?',outbound],['I’d like to skydive',options],['Close',close],
 ],'greeting')}
 function outbound(){
  show('She laughs. “No, there’s nowhere safe for us to fly right now. We need to make contact with other parts of the world first. Our military is working on it.”',[
   ['I’d like to skydive',options],['Close',close],
  ],'outbound');
 }
 function options(){
  show('We’ll take you up, and you can make your way down by parachute. It’s a lot of fun. We’ve only had one or two deaths. Would you like to skydive?',[
   ['Yes',()=>{if(startJump())close()}],['No',close],
  ],'skydive2');
 }
 function open(){
  if(button.style.display==='none'||dialog.open||!canTalk())return;
  dialog.showModal();ask();
 }
 button.onclick=open;
 register(button,{id:'airfield-reception',label:button.textContent,target:()=>({...talkTarget,y:1.45}),priority:135});
 const staffFloor=new THREE.Group();
 staffFloor.position.set(-7,.006,-4.82);
 root.add(staffFloor);
 staffFloor.userData.dynamicScenery=true;
 let loading=false,actor;
 return {
  get open(){return dialog.open},
  update(dt){
   const player=getPlayer();
   if(!player)return;
   const distance=Math.hypot(player.x-talkTarget.x,player.z-talkTarget.z);
   const near=distance<3&&canTalk();
   button.style.display=near&&!dialog.open?'block':'none';
   if(dialog.open&&distance>4)dialog.close();
   if(distance<23&&!actor&&!loading){
    loading=true;
    const modelUrl=new URL('./airfield-attendant-v643.glb',import.meta.url);
    new GLTFLoader().loadAsync(modelUrl.href).then(({scene})=>{
     completeAirfieldAttendant(scene);
     const bounds=new THREE.Box3().setFromObject(scene);
     const center=bounds.getCenter(new THREE.Vector3());
     const scale=1.72/(bounds.max.y-bounds.min.y);
     scene.scale.setScalar(scale);
     scene.position.set(-center.x*scale,-bounds.min.y*scale,-center.z*scale);
     scene.name='North Airfield flight attendant';
     scene.userData.cameraPassThrough=true;
     scene.traverse(mesh=>{
      if(!mesh.isMesh)return;
      mesh.castShadow=mesh.receiveShadow=true;
      if(mesh.material.map){
       mesh.material.map.anisotropy=8;
       mesh.material.map.userData.preserveDetail=true;
      }
     });
     staffFloor.add(scene);
     /* owner: she breathes, looks round and turns her head to you */
     try{globalThis.zAutoRig?.(scene)}catch(error){console.warn('Airfield attendant rig:',error)}
     actor=scene;
    }).catch(error=>console.warn('Airfield attendant model:',error));
   }
  },
 };
}
