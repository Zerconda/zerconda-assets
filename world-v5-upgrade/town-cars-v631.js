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
 // owner: no licence plates on the cars - the plate spot is filled in with the body paint so no black hole is left
 {let paint=null,paintMesh=null;root.traverse(o=>{if(!paint&&o.isMesh&&/^Paint_/.test(o.material?.name||'')){paint=o.material;paintMesh=o;}});
  root.traverse(o=>{if(!o.isMesh)return;const n=o.material?.name||'';if(n==='Plate_Back')o.visible=false;else if(n==='Plate'){if(!paint){o.visible=false;return;}o.material=paint;
   /* stretch each blank plate a little and bring it flush so it covers the dark gap round the plate spot */
   const g=o.geometry;if(!g.userData.zPlateFill){g.userData.zPlateFill=true;const p=g.attributes.position;
    for(const side of[-1,1]){let cx=0,cy=0,k=0;for(let i=0;i<p.count;i++)if(Math.sign(p.getZ(i))===side){cx+=p.getX(i);cy+=p.getY(i);k++}
     if(!k)continue;cx/=k;cy/=k;let cz=0;for(let i=0;i<p.count;i++)if(Math.sign(p.getZ(i))===side){cz+=p.getZ(i);p.setXYZ(i,cx+(p.getX(i)-cx)*1.06,cy+(p.getY(i)-cy)*1.22,p.getZ(i)+side*.004);}cz/=k;
     /* shade the blank like the paint around it, so it does not show as a darker box */
     const pg=paintMesh&&paintMesh.geometry,pp=pg?.attributes.position,pn=pg?.attributes.normal,nm=g.attributes.normal;
     if(pp&&pn&&nm){let nx=0,ny=0,nz=0;for(let i=0;i<pp.count;i++){const dx=pp.getX(i)-cx,dy=pp.getY(i)-cy,dz=pp.getZ(i)-cz;if(Math.abs(dx)<.45&&Math.abs(dy)<.2&&Math.abs(dz)<.12&&pn.getZ(i)*side>.2){nx+=pn.getX(i);ny+=pn.getY(i);nz+=pn.getZ(i);}}
      const L=Math.hypot(nx,ny,nz);if(L>1e-6)for(let i=0;i<p.count;i++)if(Math.sign(p.getZ(i))===side)nm.setXYZ(i,nx/L,ny/L,nz/L);nm.needsUpdate=true;}}
    p.needsUpdate=true;g.computeBoundingSphere();g.computeBoundingBox();}}});}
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
