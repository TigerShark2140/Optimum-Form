// Procedural, rig-attached male outer shell. Visual contour pass: increased joint overlap and chest/abdominal relief. Geometry is split at articulation
// boundaries so future animation can move each region with its matching pivot.
export function buildMaleSkin({THREE,named,spine,neck,groups,root}){
 const skinMaterial=new THREE.MeshPhysicalMaterial({
  color:0xc9957c,roughness:.72,metalness:0,clearcoat:.08,clearcoatRoughness:.8,
  side:THREE.DoubleSide
 });
 const created=[];
 // Subtle muscle-volume shaping is kept in each pivot's local geometry. It
 // follows the limb when posed and avoids separate floating muscle decals.
 const limbShape=(region)=>((x,y,z)=>{
  const belly=Math.exp(-Math.pow((y-.02)/.38,2));
  const upper=Math.exp(-Math.pow((y-.48)/.28,2));
  const lower=Math.exp(-Math.pow((y+.42)/.30,2));
  let width=1,depth=1,front=0;
  if(region==="upperArm"){
   width+=.075*belly+.045*upper;
   depth+=.055*belly;
   front=Math.max(0,z)*.035*belly;
  }else if(region==="forearm"){
   width+=.035*lower;
   depth+=.045*belly;
   front=Math.max(0,z)*.018*belly;
  }else if(region==="thigh"){
   width+=.065*belly;
   depth+=.045*belly;
   front=Math.max(0,z)*.025*belly;
  }else if(region==="calf"){
   width+=.04*upper;
   depth+=.075*belly;
   front=Math.max(0,z)*.015*belly;
  }
  return{width,depth,front};
 });
 const boxFor=(name)=>{
  const items=named.get(name);if(!items?.length)return null;
  const box=new THREE.Box3();items.forEach(item=>box.union(item.bounds));return box;
 };
 const union=(names)=>{
  const box=new THREE.Box3();let found=false;
  for(const name of names){const b=boxFor(name);if(b){box.union(b);found=true;}}
  return found?box:null;
 };
 const attachEllipsoid=(name,box,parent,pad=[1.18,1.16,1.18],deform=null)=>{
  if(!box||!parent)return null;
  const center=box.getCenter(new THREE.Vector3()),size=box.getSize(new THREE.Vector3());
  const geo=new THREE.SphereGeometry(1,64,48);
  const p=geo.getAttribute("position");
  for(let i=0;i<p.count;i++){
   let x=p.getX(i),y=p.getY(i),z=p.getZ(i);
   if(deform){
    const shaped=deform(x,y,z);
    x*=shaped.width;
    z*=shaped.depth;
    z+=shaped.front;
   }
   p.setXYZ(i,x,y,z);
  }
  geo.computeVertexNormals();
  geo.computeBoundingSphere();
  const mesh=new THREE.Mesh(geo,skinMaterial);
  mesh.name="Male skin · "+name;
  mesh.scale.set(size.x*.5*pad[0],size.y*.5*pad[1],size.z*.5*pad[2]);
  parent.updateMatrixWorld(true);
  mesh.position.copy(parent.worldToLocal(center.clone()));
  mesh.castShadow=true;mesh.receiveShadow=true;mesh.visible=false;mesh.userData.skinLayer=true;
  parent.add(mesh);created.push(mesh);return mesh;
 };
 // Main trunk shell: a continuous smooth silhouette with sculpted chest and
 // segmented abdominal relief built into the surface, not separate stickers.
 const ribNames=[...named.keys()].filter(name=>/^ribs_/i.test(name));
 const trunk=union(["spine_lumbar",...ribNames,"sternum"]);
 const trunkMesh=attachEllipsoid("torso and abdominal shell",trunk,spine,[1.42,1.34,1.40],(x,y,z)=>{
  // Broad clavicle/pectoral frame, a tapered waist and a restrained abdominal
  // contour. The relief is part of one continuous surface rather than decals.
  const upperChest=Math.exp(-Math.pow((y-.38)/.38,2));
  const waist=Math.exp(-Math.pow((y+.20)/.34,2));
  const lowerTorso=Math.exp(-Math.pow((y+.66)/.26,2));
  const width=1+.12*upperChest-.13*waist-.035*lowerTorso;
  const depth=1+.055*upperChest-.075*waist;
  const front=Math.max(0,z);
  const pec=Math.exp(-Math.pow((y-.34)/.30,2))*
   (Math.exp(-Math.pow((x-.39)/.30,2))+Math.exp(-Math.pow((x+.39)/.30,2)));
  const absEnvelope=Math.exp(-Math.pow((y+.34)/.34,4))*Math.exp(-Math.pow(x/.66,6));
  const absPads=[-.13,-.39,-.65].reduce((sum,row)=>sum+
   Math.exp(-Math.pow((y-row)/.105,2))*
   (Math.exp(-Math.pow((x-.245)/.19,2))+Math.exp(-Math.pow((x+.245)/.19,2))),0);
  const linea=Math.exp(-Math.pow(x/.035,2))*absEnvelope;
  const transverse=[-.26,-.52].reduce((sum,row)=>sum+Math.exp(-Math.pow((y-row)/.025,2))*Math.exp(-Math.pow(x/.57,4)),0);
  return {width,depth,front:front*(.285*pec+.155*absPads*absEnvelope-.042*linea-.024*transverse)};
 });
 if(trunkMesh)trunkMesh.material=skinMaterial;
 // Smooth neutral pelvic shell: fully closed, no genital anatomy or openings.
 attachEllipsoid("neutral closed pelvis",boxFor("pelvis"),root,[1.38,1.52,1.42]);
 // Head and neck remain separate for neck articulation.
 attachEllipsoid("head",boxFor("skull"),neck,[1.18,1.20,1.18]);
 attachEllipsoid("neck",boxFor("spine_cervical"),neck,[1.48,1.45,1.46]);
 for(const side of ["l","r"]){
  const g=groups.get(side);
  attachEllipsoid("upper arm "+side,boxFor("humerus_"+side),g.shoulders,[2.05,1.42,1.62],limbShape("upperArm"));
  attachEllipsoid("forearm "+side,boxFor("forearm_"+side),g.elbows,[2.00,1.42,1.62],limbShape("forearm"));
  attachEllipsoid("hand "+side,boxFor("hand_"+side),g.wrists,[1.42,1.35,1.40]);
  attachEllipsoid("thigh "+side,boxFor("femur_"+side),g.hips,[1.48,2.05,1.62],limbShape("thigh"));
  attachEllipsoid("lower leg "+side,boxFor("lower_leg_"+side),g.knees,[1.48,1.95,1.62],limbShape("calf"));
  attachEllipsoid("foot "+side,boxFor("foot_"+side),g.ankles,[1.55,1.55,1.60]);
 }
 root.updateMatrixWorld(true);
 return {meshes:created,count:created.length,material:skinMaterial};
}
