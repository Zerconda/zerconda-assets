// The terminal's west wall and the entrance lane define the ends of this row.
export const terminalParkingEnd=-60.59;
const entranceLaneEdge=-84;
const driveWestEdge=-108;

function row(start,z,stallCount,stopSide,accessibleBay){
 return {x:(start+terminalParkingEnd)/2,z,width:terminalParkingEnd-start,length:5.55,stallCount,stopSide,accessibleBay};
}
export const airfieldParkingRows=[
 row(driveWestEdge,-350.5,18,-1),
 row(entranceLaneEdge,-337.85,9,1,0),
 // owner: one line of spaces across the plaza, right at the front edge by the entrance lane
 {x:entranceLaneEdge+2.775,z:-325.65,width:18.9,length:5.55,stallCount:7,stopSide:1,turned:true},
];

export function addAirfieldParking(THREE,parent,{asphalt,paving,merge,placePost=null}){
 const root=new THREE.Group();
 root.name='North Airfield visitor parking';
 parent.add(root);
 const chalk=new THREE.MeshStandardMaterial({color:'#eee9d9',roughness:.83,polygonOffset:true,polygonOffsetFactor:-10,polygonOffsetUnits:-60});chalk.userData.stallLines=true;// owner: stall lines must always show
 const blue=new THREE.MeshStandardMaterial({color:'#32639b',roughness:.82});
 const concrete=new THREE.MeshStandardMaterial({color:'#77746b',roughness:.94});
 const amber=new THREE.MeshStandardMaterial({color:'#c79647',roughness:.69});
 const batches=new Map(),bays=[],stops=[];
 function batch(geometry,material){
  const parts=batches.get(material)??[];
  parts.push(geometry);batches.set(material,parts);
 }
 const wheelStop=new THREE.BoxGeometry(.28,.065,1.79);
 const vertices=wheelStop.attributes.position;
 for(let i=0;i<vertices.count;i++){
  if(vertices.getY(i)>0)vertices.setXYZ(i,vertices.getX(i)*.52,vertices.getY(i),vertices.getZ(i)*.92);
 }
 wheelStop.computeVertexNormals();
 function surface(width,length,x,y,z,material){
  const geometry=new THREE.PlaneGeometry(width,length).rotateX(-Math.PI/2).translate(x,y,z);
  batch(geometry,material);
 }
 for(const {x,z,width,length,stallCount,stopSide,accessibleBay,turned=false,bare=false} of airfieldParkingRows){
  const across=turned?z:x, along=turned?x:z;
  const rowSurface=(w,d,u,y,v,material)=>{
   if(turned)surface(d,w,v,y,u,material);
   else surface(w,d,u,y,v,material);
  };
  if(bare)continue; // owner: entrance lane rows removed entirely (no grey patch, no markings)
  rowSurface(width,length,across,.024,along,asphalt);
  const accessibleWidth=3;
  const regularWidth=(width-.30-(accessibleBay===undefined?0:accessibleWidth))/(accessibleBay===undefined?stallCount:stallCount-1);
  let stallEdge=across-width/2+.15;
  for(let i=0;i<stallCount;i++){
   const accessible=i===accessibleBay;
   const stallWidth=accessible?accessibleWidth:regularWidth;
   const spot=stallEdge+stallWidth/2;
   if(accessible)rowSurface(stallWidth-.17,length-.30,spot,.026,along,blue);
   rowSurface(.11,length-.16,stallEdge,.048,along,chalk);
   stallEdge+=stallWidth;
   if(i===stallCount-1)rowSurface(.11,length-.16,stallEdge,.048,along,chalk);
   const stop=along+stopSide*2.12;
   const stopX=turned?stop:spot,stopZ=turned?spot:stop;
   const curb=wheelStop.clone();
   if(!turned)curb.rotateY(Math.PI/2);
   batch(curb.translate(stopX,.0545,stopZ),concrete);
   for(const offset of [-.63,.63])rowSurface(.16,.133,spot+offset,.088,stop,amber);
   stops.push({x:stopX,z:stopZ,turned});
   bays.push({x:turned?along:spot,z:turned?spot:along,accessible,
    heading:turned?stopSide*Math.PI/2:stopSide<0?Math.PI:0});
  }
 }
 surface(22,1.64,-72.1,.025,-313.4,paving);
 surface(1.62,4.75,-62.6,.025,-311.32,paving);
 wheelStop.dispose();
 for(const [material,parts] of batches){
  const geometry=merge(parts);
  parts.forEach(part=>part.dispose());
  const mesh=new THREE.Mesh(geometry,material);
  if(material===concrete)mesh.name="Individual concrete parking wheel stops";if(material===chalk){mesh.name="Painted parking stall lines";mesh.renderOrder=3;}
  mesh.receiveShadow=true;root.add(mesh);
 }
 // owner: evenly spaced posts along the plaza edge so cars can't drive onto the terminal paving
 const posts=[];for(let i=0;i<=12;i++){const z=-353.3+i*(18.2/12);posts.push({x:-60.05,z});placePost?.(-60.05,z);}
 // owner: the same posts, evenly spaced, along the ends of the parking spaces (off the asphalt like the others: same gap from the edge)
 {const x0=-60.05,x1=driveWestEdge+.25,n=Math.round((x0-x1)/1.52);for(let i=1;i<=n;i++){const x=x0-(x0-x1)*i/n;posts.push({x,z:-353.82});placePost?.(x,-353.82);}}
 root.userData.edgePosts=posts;
 root.userData.parkingBays=bays;
 root.userData.wheelStops=stops;
 return {root,blocks(x,z){
  return stops.some(stop=>Math.abs(x-stop.x)<(stop.turned?.23:1.01)&&Math.abs(z-stop.z)<(stop.turned?1.01:.23))||posts.some(q=>Math.hypot(x-q.x,z-q.z)<.34);
 }};
}
