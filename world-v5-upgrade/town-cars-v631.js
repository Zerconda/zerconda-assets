// Models by vinish.dev. See town-cars-credits-v631.txt for CC BY 4.0 attribution.
export const townCarModels=[
 {assetVersion:629,id:'executive-sedan',name:'Executive Sedan',x:30,z:88,eyeHeight:1.20},
 {assetVersion:629,id:'sport-sedan',name:'Sport Sedan',x:96,z:-56,eyeHeight:1.16},
 {assetVersion:629,id:'luxury-limousine',name:'Luxury Limousine',x:-49,z:-8,eyeHeight:1.25},
 {assetVersion:629,id:'boxy-off-roader',name:'Boxy Off-Roader',x:-100,z:-53,eyeHeight:1.68},
 {assetVersion:629,id:'luxury-suv',name:'Luxury SUV',x:143,z:95,eyeHeight:1.50},
 {assetVersion:629,id:'rear-engine-sports-coupe',name:'Rear-Engine Sports Coupe',x:3,z:-54,eyeHeight:1.02},
 {assetVersion:631,id:'grand-tourer',name:'Grand Tourer',x:48,z:-105,eyeHeight:1.10},
 {assetVersion:631,id:'muscle-coupe',name:'Muscle Coupe',x:-130,z:8,eyeHeight:1.12},
 {assetVersion:631,id:'hot-hatchback',name:'Hot Hatchback',x:-47,z:105,eyeHeight:1.22},
 {assetVersion:631,id:'retro-city-car',name:'Retro City Car',x:-96,z:55,eyeHeight:1.33},
 {assetVersion:631,id:'electric-fastback',name:'Electric Fastback',x:103,z:46,eyeHeight:1.16},
 {assetVersion:631,id:'mid-engine-supercar',name:'Mid-Engine Supercar',x:48,z:6,eyeHeight:.94},
];

export function prepareTownCar(THREE,asset,spec){
 const root=new THREE.Group();
 root.name='Drivable '+spec.name;
 root.userData.vehicleType=spec.id;
 root.userData.vehicleWheelsInstalled=true;
 root.userData.cabinImproved=true;
 root.userData.dynamicScenery=true;
 root.add(asset.clone(true));
 // owner: no licence plates on the cars
 root.traverse(o=>{if(o.isMesh&&/^Plate(_Back)?$/.test(o.material?.name||''))o.visible=false;});
 // owner: the underbody panel ran straight through the wheels and showed as a black bar across the rims - cut it away around each wheel
 {root.updateMatrixWorld(true);
  const centres=['Wheel_FL','Wheel_FR','Wheel_RL','Wheel_RR'].map(n=>root.getObjectByName(n)).filter(Boolean).map(w=>w.getWorldPosition(new THREE.Vector3()));
  root.traverse(o=>{
   if(!o.isMesh||o.material?.name!=='Under'||!o.geometry.index||o.geometry.userData.zWheelCut)return;
   const g=o.geometry,pos=g.attributes.position,idx=g.index,keep=[],v=new THREE.Vector3();
   const inside=i=>{v.fromBufferAttribute(pos,i).applyMatrix4(o.matrixWorld);return centres.some(c=>Math.sign(v.x)===Math.sign(c.x)&&Math.abs(v.x)>Math.abs(c.x)-.3&&Math.hypot(v.y-c.y,v.z-c.z)<c.y+.08)};
   for(let i=0;i<idx.count;i+=3){const a=idx.getX(i),b=idx.getX(i+1),c=idx.getX(i+2);if(!(inside(a)||inside(b)||inside(c)))keep.push(a,b,c)}
   g.setIndex(keep);g.userData.zWheelCut=true;
  });
 }
 for(const wheelName of ['Wheel_FL','Wheel_FR','Wheel_RL','Wheel_RR']){
  const wheel=root.getObjectByName(wheelName);
  const steer=new THREE.Group();
  steer.name=wheelName+' steering pivot';
  steer.position.copy(wheel.position);
  steer.userData.vehicleWheelSteer=true;
  steer.userData.vehicleWheelFront=wheelName.startsWith('Wheel_F');
  const roll=new THREE.Group();
  roll.userData.vehicleWheelRoll=true;
  roll.userData.vehicleWheelRadius=wheel.position.y;
  wheel.parent.add(steer);
  steer.add(roll);
  roll.add(wheel);
  wheel.position.set(0,0,0);
 }
 return root;
}
