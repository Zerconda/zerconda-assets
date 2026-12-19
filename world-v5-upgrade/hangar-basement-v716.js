import * as T from 'three';

const shaft={west:-269.35,east:-264.83,north:-317.03,south:-314.55};
const lowerLanding={west:-272.08,east:-270.05,north:shaft.north,south:shaft.south};
const room={west:lowerLanding.west,east:-238.1,north:shaft.south,south:-301.0};
const stairRun={...shaft,west:lowerLanding.east};
const chamberHeight=3.96;
const top=.16,bottom=-4.25,partition=-264.62,stepCount=24;
const installed=new WeakSet();
const inside=(box,x,z,pad=0)=>x>box.west-pad&&x<box.east+pad&&z>box.north-pad&&z<box.south+pad;

// Keep the floor opening and clear lawn from the full stairwell footprint.
export function cutHangarStairOpening(material,{terrain=false}={}){
 if(!material||installed.has(material))return;
 installed.add(material);
 const previous=material.onBeforeCompile;
 const key=material.customProgramCacheKey();
 material.onBeforeCompile=function(shader,renderer){
  previous.call(this,shader,renderer);
  const bounds=terrain?{...stairRun,west:shaft.west}:{...shaft,west:shaft.west-.6};/* the sealed ledge behind the far end wall has no floor to peek through *//* owner: outside hangar 3 the lawn and pavement stay whole over the buried end of the stairs */
  shader.vertexShader=shader.vertexShader
   .replace('#include <common>','#include <common>\nvarying vec3 hangarStairWorld;')
   .replace('#include <project_vertex>', `vec4 stairLocal=vec4(transformed,1.0);
#ifdef USE_BATCHING
 stairLocal=batchingMatrix*stairLocal;
#endif
#ifdef USE_INSTANCING
 stairLocal=instanceMatrix*stairLocal;
#endif
hangarStairWorld=(modelMatrix*stairLocal).xyz;
#include <project_vertex>`);
  shader.fragmentShader=shader.fragmentShader
   .replace('#include <common>','#include <common>\nvarying vec3 hangarStairWorld;')
   .replace('#include <clipping_planes_fragment>',`#include <clipping_planes_fragment>
   if (hangarStairWorld.x > ${bounds.west} && hangarStairWorld.x < ${bounds.east}
    && hangarStairWorld.z > ${bounds.north} && hangarStairWorld.z < ${bounds.south}
    && hangarStairWorld.y > ${terrain?"-5.0":"-0.6"} && hangarStairWorld.y < ${terrain?.4:.19}) discard;`);
 };
 material.customProgramCacheKey=()=>key+(terrain?'|hangar-stair-terrain':'|hangar-stair-opening');
 material.needsUpdate=true;
}

export function buildHangarBasement(scene,{getPlayer,getCamera,getCanvas,register}){
 const root=new T.Group();
 root.name='Hangar hidden bookshelf and stairwell';
 root.userData.customInterior=true;
 scene.add(root);
 const neutral=new T.MeshStandardMaterial({color:'#565750',roughness:.92});
 const frame=new T.MeshStandardMaterial({color:'#262522',roughness:.83});
 let seed=72419;
 const random=()=>((seed=(Math.imul(seed,1664525)+1013904223)>>>0)/4294967296);
 const grain=document.createElement('canvas');grain.width=512;grain.height=384;
 const g=grain.getContext('2d');
 const base=g.createLinearGradient(0,0,0,384);
 base.addColorStop(0,'#70472f');base.addColorStop(.38,'#916044');base.addColorStop(.76,'#50341f');base.addColorStop(1,'#765137');
 g.fillStyle=base;g.fillRect(0,0,512,384);
 for(let i=0;i<2100;i++){
  const y=random()*384,x=random()*512;
  g.strokeStyle=i%3?'rgba(37,18,9,.13)':'rgba(224,175,124,.16)';
  g.lineWidth=.25+random()*1.05;g.beginPath();g.moveTo(x,y);
  g.bezierCurveTo(x+28,y+5*Math.sin(y*.035),x+72,y+5*Math.cos(y*.04),x+110+random()*190,y+random()*2.8);
  g.stroke();
 }
 const map=new T.CanvasTexture(grain);map.colorSpace=T.SRGBColorSpace;map.anisotropy=8;
 const wood=new T.MeshStandardMaterial({map,bumpMap:map,bumpScale:.012,roughness:.56});
 const walnutDark=wood.clone();walnutDark.color.set('#755749');
 const paper=new T.MeshStandardMaterial({color:'#bbaa87',roughness:.91});
 const leather=['#52462f','#5d3025','#343c38','#383140','#705841'].map(color=>new T.MeshStandardMaterial({color,roughness:.83}));
 const brass=new T.MeshStandardMaterial({color:'#a78550',metalness:.36,roughness:.64});
 const stone=new T.MeshStandardMaterial({color:'#555958',roughness:.93});
 const edge=new T.MeshStandardMaterial({color:'#9b8a69',roughness:.92});
 const warm=new T.MeshBasicMaterial({color:'#ffdfa4'});
 const black=new T.MeshStandardMaterial({color:'#1c2122',roughness:.84});
 function box(parent,name,w,h,d,x,y,z,material){
  const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),material);
  mesh.name=name;mesh.position.set(x,y,z);mesh.receiveShadow=true;parent.add(mesh);
  return mesh;
 }
 const centerZ=(shaft.north+shaft.south)/2;
 const shelf=new T.Group();
 shelf.name='Sliding bookshelf';
 shelf.position.set(partition,top,centerZ);
 root.add(shelf);
 const fixedShelf=new T.Group();
 fixedShelf.name='Fixed wall bookcase bays';
 root.add(fixedShelf);
 const northEdge=-318.78,southEdge=-310.19;
 const sections=[
  {start:northEdge,end:shaft.north,count:2,node:fixedShelf},
  {start:shaft.north,end:shaft.south,count:3,node:shelf},
  {start:shaft.south,end:southEdge,count:4,node:fixedShelf}
 ];
 const lens=new T.MeshBasicMaterial({color:'#ffce8b'});
 const deskArt=new T.TextureLoader().load(new URL('./assets/home-sunset-v464.jpg',import.meta.url).href);
 deskArt.colorSpace=T.SRGBColorSpace;
 let releaseBook;
 for(const section of sections){
  const moving=section.node===shelf,segment=new T.Group();
  segment.position.set(moving?0:partition,moving?0:top,(section.start+section.end)/2-(moving?centerZ:0));
  section.node.add(segment);
  const count=section.count;
  const shelfWidth=section.end-section.start-.025;
  const widthRatio=shelfWidth/(.94*count);
  segment.scale.z=widthRatio;
 box(segment,'Paneled walnut back',.17,3.11,count*.94,-.112,1.555,0,walnutDark);
 for(const [y,d,h] of [[.06,count*.94,.12],[.15,count*.94,.065],[3.07,count*.94,.074],[3.15,count*.94,.10],[3.22,count*.94,.07]])
  box(segment,'Stepped walnut moulding',.60,h,d,.045,y,0,wood);
 for(let edgeIndex=0;edgeIndex<=count;edgeIndex++){
  const z=(edgeIndex-count/2)*.94;
  box(segment,'Walnut pilaster',.42,2.95,.115,.046,1.59,z,wood);
  for(const flute of [-.034,0,.034])box(segment,'Pilaster bead',.026,2.76,.013,.268,1.60,z+flute,walnutDark);
  for(const y of [.25,2.98])box(segment,'Pilaster cap',.48,.057,.155,.06,y,z,wood);
 }
 for(let bay=0;bay<count;bay++){
  const middle=(bay-(count-1)/2)*.94;
  for(const y of [.70,1.27,1.84,2.41,2.99]){
   box(segment,'Walnut shelf board',.42,.053,.83,.04,y,middle,wood);
   if(y>.71){
    box(segment,'Recessed shelf light',.060,.012,.21,.12,y-.031,middle,lens);
    if(bay%2===0){
     const glow=new T.PointLight(0xffb96c,1.6,1.35,2);
     glow.position.set(.17,y-.117,middle);segment.add(glow);
    }
   }
  }
  for(const hand of [-1,1]){
   const z=middle+hand*.213;
   box(segment,'Lower cabinet door rail',.064,.52,.405,.262,.391,z,wood);
   box(segment,'Inset lower cabinet panel',.041,.412,.302,.303,.391,z,walnutDark);
   box(segment,'Cabinet pull',.055,.16,.027,.359,.42,z-hand*.13,brass);
  }
  for(let row=0;row<4;row++){
   const y=.735+row*.57;
   if((bay===2&&row===3)||(bay===count-1&&row===2))continue;
   let z=middle-.36+(bay%2===0?.035:0);
   for(let i=0;i<8;i++){
    const isRelease=moving&&bay===1&&row===1&&i===5;
    if(!isRelease&&(i+bay*2+row)%8===0){z+=.072;continue;}
    const width=.068+random()*.025,h=isRelease?.338:.20+random()*.18;
    const x=isRelease?.152:.12+random()*.018;
    const book=box(segment,isRelease?'Burgundy release book':'Leather-bound volume',.225,h,width,x,y+h/2,z,leather[isRelease?1:(i+bay+row)%leather.length]);
    box(segment,'Gilt page block',.188,.011,width-.011,x-.005,y+h+.002,z,paper);
    for(const line of [.19,.26,.78,.85])box(segment,'Gilt spine rule',.008,.008,width*.77,x+.116,y+h*line,z,brass);
    if(isRelease){
     releaseBook=book;
     box(segment,'Release book spine medallion',.009,.061,width*.73,x+.118,y+h*.57,z,brass);
    }
    z+=width+.007;
   }
  }
 }
 if(count>=3){
  const artZ=(2-(count-1)/2)*.94,globeZ=(count-1)*.47;
  box(segment,'Brass picture frame',.064,.375,.68,.043,2.69,artZ,brass);
  const artwork=new T.Mesh(new T.PlaneGeometry(.608,.307),new T.MeshStandardMaterial({map:deskArt,roughness:.7}));
  artwork.position.set(.078,2.69,artZ);artwork.rotation.y=Math.PI/2;segment.add(artwork);
  const globe=new T.Mesh(new T.SphereGeometry(.15,24,16),brass);
  globe.position.set(.09,2.05,globeZ);segment.add(globe);
  const ring=new T.Mesh(new T.TorusGeometry(.179,.008,8,36),brass);
  ring.position.copy(globe.position);ring.rotation.y=Math.PI/2;segment.add(ring);
  box(segment,'Globe pedestal',.14,.064,.14,.09,1.897,globeZ,walnutDark);
 }
 }
 // The continuous upper cabinets conceal the track over the moving bay.
 box(fixedShelf,'Continuous upper walnut cabinet wall',.49,2.42,southEdge-northEdge,partition+.014,4.48,(northEdge+southEdge)/2,wood);
 for(let i=0;i<9;i++){
  const width=(southEdge-northEdge)/9;
  const z=northEdge+(i+.5)*width;
  box(fixedShelf,'Inset upper walnut panel',.044,2.11,width-.11,partition+.268,4.44,z,walnutDark);
  box(fixedShelf,'Upper panel lower rail',.031,.065,width-.09,partition+.296,3.40,z,wood);
 }
 for(const y of [3.27,3.34,5.61,5.72,5.78])box(fixedShelf,'Continuous built-in trim',.59,.075,southEdge-northEdge,partition+.025,y,(northEdge+southEdge)/2,wood);
 for(const [from,to] of [[northEdge,shaft.north],[shaft.south,southEdge]]){
  box(root,'Recessed bookshelf pocket back',.19,5.7,to-from,partition-.91,2.85+top,(from+to)/2,neutral);
 }
 box(root,'Bookshelf opening header',.21,2.43,shaft.south-shaft.north,partition-.77,4.43,centerZ,neutral);
 for(const z of [shaft.north,shaft.south])box(root,'Opening jamb',.17,2.92,.09,partition-.84,1.62,z,frame);
 const closeSwitch=box(root,'Hidden shelf close switch',.07,.16,.11,partition+.108,1.33,shaft.north+.11,brass);
 closeSwitch.visible=false;
 const run=shaft.east-lowerLanding.east;
 for(let i=0;i<stepCount;i++){
  const east=shaft.east-i*run/stepCount;
  const y=top-(i+1)*(top-bottom)/stepCount;
  const width=run/stepCount;
  const thickness=y-bottom+.22;
  box(root,'Solid concrete stair and riser',width+.002,thickness,shaft.south-shaft.north,east-width/2,y-thickness/2,centerZ,stone);
  box(root,'Stair tread nosing',.047,.025,shaft.south-shaft.north-.10,east-.027,y+.008,centerZ,edge).receiveShadow=false;
 }
 // Continuous retaining walls and a full-width landing complete the turn.
 const stairWidth=shaft.south-shaft.north;
 const retainHeight=top-bottom+.06;
 const retainY=(top+bottom)/2;
 const northLength=shaft.east-lowerLanding.west;
 // Outside hangar 3's west wall the walls stop under the sidewalk, so nothing shows above ground.
 const hangarWallX=-270.1,buriedTop=-.06,buriedHeight=buriedTop-bottom+.06,buriedY=(buriedTop+bottom)/2;
 const northWest=lowerLanding.west-.19;
 box(root,'Continuous stair north wall',shaft.east-hangarWallX,retainHeight,.18,
  (shaft.east+hangarWallX)/2,retainY,shaft.north-.09,neutral);
 box(root,'Buried stair north wall',hangarWallX-northWest,buriedHeight,.18,
  (hangarWallX+northWest)/2,buriedY,shaft.north-.09,neutral);
 box(root,'Recessed landing end wall',.18,buriedHeight,stairWidth+.18,
  lowerLanding.west-.09,buriedY,centerZ,neutral);
 box(root,'Stair south wall',run,retainHeight,.18,
  (shaft.east+lowerLanding.east)/2,retainY,shaft.south+.09,neutral);
 // Owner: close the gap at the top of the flight so nothing below the hangar floor shows (solid top riser and nosing).
 box(root,'Top riser closing the floor edge',.24,.26,shaft.south-shaft.north,shaft.east+.07,top-.13,centerZ,stone);
 box(root,'Top step nosing',.06,.03,shaft.south-shaft.north-.06,shaft.east-.03,top-.005,centerZ,stone);
 // Owner: the stairwell is enclosed - walls rise from both sides of the flight to the bookshelf wall's height, with a ceiling.
 {const x0=-269.93,x1=partition-.82,H=5.7;
  for(const z of [shaft.north-.09,shaft.south+.09])box(root,'Stairwell enclosure wall',x1-x0,H-.03,.18,(x0+x1)/2,top+.03+(H-.03)/2,z,neutral);
  box(root,'Stairwell enclosure ceiling',x1-x0,.16,shaft.south-shaft.north+.36,(x0+x1)/2,top+H+.08,centerZ,neutral);}
 // Owner: from the stairs you never see outside - a solid ceiling closes the buried end under the sidewalk, and a riser closes the hangar floor edge at the far end of the opening.
 {const w0=northWest,w1=shaft.west,yT=-.025,yB=-.34;
  box(root,'Buried stair ceiling',w1-w0,yT-yB,stairWidth+.36,(w0+w1)/2,(yT+yB)/2,centerZ,neutral);
  const yC=top+5.7+.08;box(root,'Stairwell far end wall',.18,yC-yB,stairWidth+.36,shaft.west-.085,(yC+yB)/2,centerZ,neutral);}
 box(root,'Solid concrete turning landing',lowerLanding.east-lowerLanding.west,.23,stairWidth+.18,
  (lowerLanding.east+lowerLanding.west)/2,bottom-.115,centerZ+.09,stone);
 {const rail=box(root,'Stair handrail',Math.hypot(run,top-bottom),.055,.05,
  (shaft.east+lowerLanding.east)/2,retainY+.93,shaft.north+.14,brass);rail.rotation.z=Math.atan2(top-bottom,run);rail.receiveShadow=false;}
 const stairLights=new T.Group();
 stairLights.visible=false;root.add(stairLights);
 for(const [x,y] of [[-270.95,-2.7],[-268.7,-2.1],[-266.8,-1.45],[-265.12,-.35]]){
  const lamp=new T.PointLight(0xffcb82,7,4,2);lamp.position.set(x,y,shaft.north+.29);stairLights.add(lamp);
 }
 const basement=new T.Group();
 basement.name='Hangar underground room';
 const cx=(room.west+room.east)/2,cz=(room.north+room.south)/2;
 basement.position.set(cx,bottom,cz);root.add(basement);
 const width=room.east-room.west,depth=room.south-room.north;
 box(basement,'Basement floor',width,.22,depth,0,-.11,0,stone);
 box(basement,'Basement ceiling',width,.17,depth,0,chamberHeight,0,frame);
 box(basement,'Basement south wall',width,chamberHeight,.18,0,chamberHeight/2,depth/2,neutral);
 const openingWidth=lowerLanding.east-room.west;
 box(basement,'Basement north wall',width-openingWidth,chamberHeight,.18,openingWidth/2,chamberHeight/2,-depth/2,neutral);
 for(const x of [-width/2,width/2])box(basement,'Basement end wall',.18,chamberHeight,depth,x,chamberHeight/2,0,neutral);
 box(basement,'Landing threshold',openingWidth,.18,.38,-width/2+openingWidth/2,-.09,-depth/2-.10,stone);
 const basementLights=new T.Group();
 basementLights.visible=false;basement.add(basementLights);
 for(const x of [-12,-6,0,6,12])for(const z of [-3.5,3.5]){
  box(basement,'Recessed utility light',1.41,.055,.40,x,chamberHeight-.10,z,warm);
  // Recessed downlights shine down only, so the ceiling around each fixture doesn't flare.
  const lamp=new T.SpotLight(0xffe3b3,33,9,1.2,.65,2);lamp.position.set(x,chamberHeight-.12,z);lamp.target.position.set(x,0,z);basementLights.add(lamp,lamp.target);
 }
 for(const x of [-9,0,9]){
  box(basement,'Basement storage worktop',2.8,.10,.78,x,.94,depth/2-.55,wood);
  for(const dx of [-1.24,1.24])box(basement,'Worktop end support',.11,.91,.71,x+dx,.46,depth/2-.55,black);
 }
 const stairReleaseX=shaft.east-2.25;
 const stairDoorwayX=partition-1.17;
 const officeClearX=partition+.75;
 let open=false,slide=0,below=false,stairTrip=false;
 const ray=new T.Raycaster();
 const bookPosition=releaseBook.getWorldPosition(new T.Vector3());
 function canReach(target){
  const player=getPlayer();
  return !below&&player.x>=partition+.15&&Math.hypot(player.x-target.x,player.z-target.z)<=2.45;
 }
 const canPushBook=()=>!stairTrip&&!open&&slide===0&&canReach(bookPosition);
 function pushBook(){
  if(!canPushBook())return false;
  open=true;
  return true;
 }
 const bookButton=document.createElement('button');
 bookButton.type='button';
 bookButton.textContent='Push on book';
 bookButton.onclick=pushBook;
 document.body.append(bookButton);
 register(bookButton,{id:'hangar-3-bookshelf-book',label:'Push on book',when:canPushBook,priority:129,target:()=>bookPosition});
 function press(clientX,clientY){
  const camera=getCamera(),canvas=getCanvas();
  if(stairTrip)return false;
  if(open?!canReach(closeSwitch.getWorldPosition(new T.Vector3())):!canPushBook())return false;
  const rect=canvas.getBoundingClientRect();
  if(!rect.width||!rect.height)return false;
  ray.setFromCamera(new T.Vector2((clientX-rect.left)/rect.width*2-1,1-(clientY-rect.top)/rect.height*2),camera);
  if(open){
   if(!closeSwitch.visible||!ray.intersectObject(closeSwitch,false).length)return false;
  }else{
   const movingHit=ray.intersectObject(shelf,true)[0];
   const fixedHit=ray.intersectObject(fixedShelf,true)[0];
   if(!movingHit||fixedHit&&fixedHit.distance<movingHit.distance)return false;
  }
  if(!open)return pushBook();
  open=false;
  return true;
 }
 const stepHeight=x=>top-Math.min(stepCount,Math.max(1,Math.floor((shaft.east-x)/run*stepCount)+1))*(top-bottom)/stepCount;
 const inStairs=(x,z)=>inside(stairRun,x,z,.035);
 const inLanding=(x,z)=>inside(lowerLanding,x,z,.24);
 const onFloor=(x,z)=>inside(room,x,z,-.25);
 const throughLanding=(x,z)=>x>lowerLanding.west+.20&&x<lowerLanding.east-.20&&Math.abs(z-shaft.south)<.39;
 function update(dt){
  const p=getPlayer();
  const onStairFlight=inStairs(p.x,p.z);
  // Only someone who came down the stairs reaches the landing (it lies under the sidewalk outside the hangar).
  if((inLanding(p.x,p.z)||throughLanding(p.x,p.z))&&(stairTrip||onStairFlight||below))below=true;
  if(below&&p.x>shaft.east+.12&&Math.abs(p.z-centerZ)<1)below=false;
  if(below&&!inside(room,p.x,p.z,.4)&&!inside(stairRun,p.x,p.z,.4)&&!inLanding(p.x,p.z))below=false;
  basementLights.visible=below;
  stairLights.visible=below||onStairFlight||open&&Math.hypot(p.x-partition,p.z-centerZ)<2.7;
  if(below||onStairFlight&&p.x<=stairReleaseX-.25)stairTrip=true;
  if(stairTrip){
   if(p.x>=officeClearX&&!below){
    stairTrip=false;
    open=false;
   }else if(onStairFlight&&p.x>=stairReleaseX){
    open=true;
   }else if(p.x<=stairReleaseX-.25||below&&p.z>=shaft.south){
    open=false;
   }
  }
  const target=open?1:0;
  slide+=Math.sign(target-slide)*Math.min(Math.abs(target-slide),Math.min(.12,dt)*1.55);
  const recess=Math.min(1,slide/.23);
  const traverse=Math.max(0,(slide-.23)/.77);
  shelf.position.x=partition-.78*recess;
  shelf.position.z=centerZ+2.67*traverse;
  closeSwitch.visible=!stairTrip&&slide>.98;
 }
 function canWalk(x,z){
  const p=getPlayer();
  const inDoor=z>shaft.north+.24&&z<shaft.south-.24;
  if(stairTrip&&inDoor&&x>stairDoorwayX&&x<officeClearX&&slide<.97)return false;
  if(below){
   if(onFloor(x,z))return !(z>room.south-1.12&&[-9,0,9].some(dx=>Math.abs(x-cx-dx)<1.62));
   if(throughLanding(x,z))return true;
   if(inside(lowerLanding,x,z,-.20))return true;
   return inDoor&&x>=lowerLanding.east-.20&&x<partition+.55;
  }
  if(inStairs(p.x,p.z)&&(inside(lowerLanding,x,z,-.20)||inDoor&&x>=lowerLanding.east-.14&&x<partition+.28))return true;
  if(x<=partition+(inDoor?.27:.56)&&x>shaft.west-.45&&z>-319.0&&z<-310.12){
   if(!inDoor)return false;
   return slide>.97||inStairs(p.x,p.z);
  }
  return null;
 }
 return {root,update,canWalk,press,
  underground(x,z){return below||inStairs(x,z)&&x<shaft.east-.14;},
  heightAt(x,z){
   if(inLanding(x,z)&&(below||stairTrip||inStairs(getPlayer().x,getPlayer().z))||below&&z>=shaft.south-.08)return bottom;
   return inStairs(x,z)?stepHeight(x):null;
  },
  clampCamera(camera,p){
   if(inLanding(p.x,p.z)&&p.z<room.north+.22){
    camera.x=T.MathUtils.clamp(camera.x,lowerLanding.west+.24,lowerLanding.east-.11);
    camera.z=T.MathUtils.clamp(camera.z,shaft.north+.22,shaft.south-.10);
    camera.y=bottom+1.72;
   }else if(inStairs(p.x,p.z)){
    camera.x=T.MathUtils.clamp(camera.x,Math.max(stairRun.west+.18,p.x-.80),Math.min(shaft.east-.10,p.x+.80));
    camera.z=T.MathUtils.clamp(camera.z,shaft.north+.23,shaft.south-.23);
    camera.y=stepHeight(p.x)+1.76;
   }else if(below){
    camera.x=T.MathUtils.clamp(camera.x,room.west+.32,room.east-.32);
    camera.z=T.MathUtils.clamp(camera.z,room.north+.30,room.south-.30);
    camera.y=T.MathUtils.clamp(camera.y,bottom+1.15,bottom+chamberHeight-.30);
   }
  }
 };
}
