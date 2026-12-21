import { MarchingCubes } from "../assets/vendor/three/examples/jsm/objects/MarchingCubes.js";

// Continuous, pose-following female skin surface.
// Built from the female rig's own bone bounds; no male skin asset is reused.
export function buildFemaleSkin(THREE,root){
 const skinRoot=new THREE.Group();skinRoot.name="Female articulated skin layer controls";skinRoot.visible=true;skinRoot.userData.femaleSkinLayer=true;root.add(skinRoot);
 const textureSize=512,textureCanvas=document.createElement("canvas"),roughCanvas=document.createElement("canvas"),bumpCanvas=document.createElement("canvas");
 for(const canvas of [textureCanvas,roughCanvas,bumpCanvas]){canvas.width=textureSize;canvas.height=textureSize;}
 const ctx=textureCanvas.getContext("2d"),roughCtx=roughCanvas.getContext("2d"),bumpCtx=bumpCanvas.getContext("2d");
 const image=ctx.createImageData(textureSize,textureSize),roughImage=roughCtx.createImageData(textureSize,textureSize),bumpImage=bumpCtx.createImageData(textureSize,textureSize);
 let seed=9173;const random=()=>{seed=(seed*48271)%2147483647;return seed/2147483647;};
 for(let i=0;i<textureSize*textureSize;i++){
  const grain=(random()-.5)*8,mottle=(random()-.5)*4;
  image.data[i*4]=Math.max(0,Math.min(255,224+grain+mottle));
  image.data[i*4+1]=Math.max(0,Math.min(255,181+grain*.8+mottle*.7));
  image.data[i*4+2]=Math.max(0,Math.min(255,158+grain*.7+mottle*.6));image.data[i*4+3]=255;
  const rough=182+(random()-.5)*22;roughImage.data[i*4]=roughImage.data[i*4+1]=roughImage.data[i*4+2]=rough;roughImage.data[i*4+3]=255;
  const pore=random()<.035?-22:random()<.045?11:0,bump=128+pore+(random()-.5)*8;
  bumpImage.data[i*4]=bumpImage.data[i*4+1]=bumpImage.data[i*4+2]=bump;bumpImage.data[i*4+3]=255;
 }
 ctx.putImageData(image,0,0);roughCtx.putImageData(roughImage,0,0);bumpCtx.putImageData(bumpImage,0,0);
 for(let i=0;i<6500;i++){const x=random()*textureSize,y=random()*textureSize,r=.25+random()*.75;bumpCtx.fillStyle=random()>.5?"rgba(255,255,255,.18)":"rgba(0,0,0,.14)";bumpCtx.beginPath();bumpCtx.arc(x,y,r,0,Math.PI*2);bumpCtx.fill();}
 const map=new THREE.CanvasTexture(textureCanvas),roughnessMap=new THREE.CanvasTexture(roughCanvas),bumpMap=new THREE.CanvasTexture(bumpCanvas);
 map.colorSpace=THREE.SRGBColorSpace;
 for(const texture of [map,roughnessMap,bumpMap]){texture.wrapS=texture.wrapT=THREE.RepeatWrapping;texture.anisotropy=4;}
 const skin=new THREE.MeshPhysicalMaterial({color:0xffffff,map,roughness:.74,roughnessMap,bumpMap,bumpScale:.00032,clearcoat:.055,clearcoatRoughness:.88,side:THREE.DoubleSide});
 const detail=new THREE.MeshPhysicalMaterial({color:0xb97870,roughness:.68,clearcoat:.05,side:THREE.DoubleSide});
 const nipple=new THREE.MeshPhysicalMaterial({color:0x9e625c,roughness:.66,side:THREE.DoubleSide});
 const makeSphere=(name,parent,center,size,material=skin,segments=32)=>{
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,segments,24),material);mesh.name=name;
  parent.updateWorldMatrix(true,false);mesh.position.copy(parent.worldToLocal(center.clone()));
  mesh.scale.set(Math.max(.008,size.x*.5),Math.max(.008,size.y*.5),Math.max(.008,size.z*.5));
  mesh.castShadow=true;mesh.receiveShadow=false;mesh.userData.femaleSkinLayer=true;parent.add(mesh);limbMeshes.push(mesh);return mesh;
 };
 const limbMeshes=[],limbDiagnostics=[],bodyEndPoints={};
 const makeSegment=(name,parent,startWorld,endWorld,radius)=>{
  root.updateMatrixWorld(true);parent.updateWorldMatrix(true,false);
  const start=parent.worldToLocal(startWorld.clone()),end=parent.worldToLocal(endWorld.clone()),axis=end.clone().sub(start),length=axis.length();
  if(length<.025){limbDiagnostics.push({name,length,parent:parent.name,start:start.toArray(),end:end.toArray()});return null;}
  const profile=name.includes("upper arm")?[new THREE.Vector2(.52,-.5),new THREE.Vector2(.70,-.47),new THREE.Vector2(.88,-.25),new THREE.Vector2(.96,-.04),new THREE.Vector2(.82,.22),new THREE.Vector2(.62,.44),new THREE.Vector2(.46,.5)]:name.includes("forearm")?[new THREE.Vector2(.42,-.5),new THREE.Vector2(.72,-.47),new THREE.Vector2(.82,-.22),new THREE.Vector2(.70,.04),new THREE.Vector2(.56,.28),new THREE.Vector2(.44,.46),new THREE.Vector2(.34,.5)]:name.includes("thigh")?[new THREE.Vector2(.60,-.5),new THREE.Vector2(.82,-.48),new THREE.Vector2(1,-.24),new THREE.Vector2(.96,-.02),new THREE.Vector2(.82,.22),new THREE.Vector2(.68,.43),new THREE.Vector2(.54,.5)]:name.includes("lower leg")?[new THREE.Vector2(.42,-.5),new THREE.Vector2(.66,-.48),new THREE.Vector2(.82,-.22),new THREE.Vector2(.76,.02),new THREE.Vector2(.58,.27),new THREE.Vector2(.46,.46),new THREE.Vector2(.34,.5)]:name.includes("hand")?[new THREE.Vector2(.42,-.5),new THREE.Vector2(.55,-.46),new THREE.Vector2(.88,-.18),new THREE.Vector2(1,.08),new THREE.Vector2(.76,.32),new THREE.Vector2(.55,.47),new THREE.Vector2(.40,.5)]:[new THREE.Vector2(.40,-.5),new THREE.Vector2(.60,-.46),new THREE.Vector2(.84,-.18),new THREE.Vector2(1,.12),new THREE.Vector2(.82,.35),new THREE.Vector2(.58,.47),new THREE.Vector2(.38,.5)];
  const mesh=new THREE.Mesh(new THREE.LatheGeometry(profile,40),skin);mesh.name=name;mesh.position.copy(start.add(end).multiplyScalar(.5));mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());mesh.scale.set(radius,length*1.45,radius*.98);mesh.castShadow=true;mesh.receiveShadow=false;mesh.userData.femaleSkinLayer=true;parent.add(mesh);limbMeshes.push(mesh);limbDiagnostics.push({name,length,parent:parent.name,start:start.toArray(),end:end.toArray()});return mesh;
 };
 const jointPoint=name=>{const joint=pivot(name);joint.updateWorldMatrix(true,false);return joint.getWorldPosition(new THREE.Vector3());};
 const worldBounds=name=>{const mesh=root.getObjectByName(name);if(!mesh)return null;root.updateMatrixWorld(true);return new THREE.Box3().setFromObject(mesh);};
 const pivot=name=>root.getObjectByName(name)||root;
 const boundsFor=(names)=>{const box=new THREE.Box3();for(const name of names){const b=worldBounds(name);if(b)box.union(b);}return box.isEmpty()?null:box;};
 const mid=(box)=>box.getCenter(new THREE.Vector3()),size=(box)=>box.getSize(new THREE.Vector3());
 const torso=boundsFor(["spine_lumbar","spine_cervical","ribs_l","ribs_r","sternum"]);
 const pelvis=worldBounds("pelvis"),skull=worldBounds("skull");
 if(!torso||!pelvis||!skull)throw new Error("Female skin build could not resolve torso, pelvis and skull bounds.");
 const ts=size(torso),tc=mid(torso),ps=size(pelvis),pc=mid(pelvis),hs=size(skull),hc=mid(skull);
 const torsoWidth=Math.max(ts.x*1.18,ps.x*.92),torsoDepth=Math.max(ts.z*1.22,ps.z*1.2),torsoHeight=ts.y*1.08;
 // Axial skin follows the spine and pelvis pivots as separate overlapping sections.
 const torsoProfile=[new THREE.Vector2(0,-.5),new THREE.Vector2(.22,-.49),new THREE.Vector2(.36,-.44),new THREE.Vector2(.45,-.32),new THREE.Vector2(.40,-.22),new THREE.Vector2(.30,-.12),new THREE.Vector2(.23,-.02),new THREE.Vector2(.24,.08),new THREE.Vector2(.29,.18),new THREE.Vector2(.37,.28),new THREE.Vector2(.44,.36),new THREE.Vector2(.42,.42),new THREE.Vector2(.36,.47),new THREE.Vector2(.25,.5),new THREE.Vector2(0,.5)];
 const torsoMesh=new THREE.Mesh(new THREE.LatheGeometry(torsoProfile,64),skin);torsoMesh.name="Female skin · contoured torso";torsoMesh.position.copy(pivot("Female spine").worldToLocal(tc.clone()));torsoMesh.scale.set(torsoWidth,torsoHeight,torsoDepth);torsoMesh.castShadow=true;torsoMesh.receiveShadow=false;torsoMesh.userData.femaleSkinLayer=true;pivot("Female spine").add(torsoMesh);
 const pelvisProfile=[new THREE.Vector2(0,-.5),new THREE.Vector2(.30,-.48),new THREE.Vector2(.43,-.32),new THREE.Vector2(.50,-.08),new THREE.Vector2(.47,.14),new THREE.Vector2(.36,.34),new THREE.Vector2(.22,.48),new THREE.Vector2(0,.5)];
 const pelvisMesh=new THREE.Mesh(new THREE.LatheGeometry(pelvisProfile,56),skin);pelvisMesh.name="Female skin · contoured pelvis";pelvisMesh.position.copy(pivot("Female spine").worldToLocal(pc.clone()));pelvisMesh.scale.set(ps.x*1.45,ps.y*1.22,ps.z*1.34);pelvisMesh.castShadow=true;pelvisMesh.receiveShadow=false;pelvisMesh.userData.femaleSkinLayer=true;pivot("Female spine").add(pelvisMesh);
 const headWidth=Math.max(hs.x*1.05,hs.y*.75),headHeight=Math.max(hs.y*1.35,hs.x*.95),headDepth=Math.max(hs.z*1.65,hs.x*.62);
 const headMesh=makeSphere("Female skin · head",pivot("Female neck"),hc,new THREE.Vector3(headWidth,headHeight,headDepth),skin,48);
 const headGeometry=new THREE.SphereGeometry(1,48,32),headPosition=headGeometry.getAttribute("position");
 for(let vertex=0;vertex<headPosition.count;vertex++){
  const y=headPosition.getY(vertex),jaw=y<-.05?.78+.22*Math.max(0,(y+1)/.95):1;
  headPosition.setX(vertex,headPosition.getX(vertex)*jaw);
  headPosition.setZ(vertex,headPosition.getZ(vertex)*jaw);
 }
 headGeometry.computeVertexNormals();headMesh.geometry.dispose();headMesh.geometry=headGeometry;
 const neckTop=new THREE.Vector3(hc.x,hc.y-headHeight*.42,hc.z),neckBottom=new THREE.Vector3(tc.x,tc.y+torsoHeight*.42,tc.z);
 makeSegment("Female skin · neck",pivot("Female neck"),neckBottom,neckTop,Math.max(.045,torsoWidth*.18));
 // Face landmarks use the enlarged head shell depth, so they sit on the front surface.
 const faceFront=hc.z+headDepth*.46,lipMaterial=new THREE.MeshPhysicalMaterial({color:0x9f6667,roughness:.72,side:THREE.DoubleSide});
 makeSphere("Female skin · nose bridge",pivot("Female neck"),new THREE.Vector3(hc.x,hc.y-headHeight*.015,faceFront),new THREE.Vector3(headWidth*.12,headHeight*.17,headDepth*.13));
 makeSphere("Female skin · nose tip",pivot("Female neck"),new THREE.Vector3(hc.x,hc.y-headHeight*.12,faceFront+headDepth*.08),new THREE.Vector3(headWidth*.11,headHeight*.07,headDepth*.09));
 makeSphere("Female skin · upper lip",pivot("Female neck"),new THREE.Vector3(hc.x,hc.y-headHeight*.245,faceFront+headDepth*.07),new THREE.Vector3(headWidth*.22,headHeight*.055,headDepth*.04),lipMaterial,24);
 makeSphere("Female skin · lower lip",pivot("Female neck"),new THREE.Vector3(hc.x,hc.y-headHeight*.30,faceFront+headDepth*.07),new THREE.Vector3(headWidth*.20,headHeight*.05,headDepth*.04),lipMaterial,24);
 // Ears are independent soft forms attached to the head/neck pivot.
 for(const side of [-1,1])makeSphere("Female skin · ear "+(side<0?"L":"R"),pivot("Female neck"),new THREE.Vector3(hc.x+side*headWidth*.49,hc.y-headHeight*.02,hc.z),new THREE.Vector3(headWidth*.20,headHeight*.29,headDepth*.35));
 for(const side of [-1,1])makeSphere("Female ear inner detail "+(side<0?"L":"R"),pivot("Female neck"),new THREE.Vector3(hc.x+side*headWidth*.51,hc.y-headHeight*.02,hc.z+headDepth*.08),new THREE.Vector3(headWidth*.07,headHeight*.14,headDepth*.12),detail,24);
 // Build complete limb shells from the rig pivots, not guessed bone mesh names.
 // Each segment is parented to the joint that drives it, so the skin follows poses.
 for(const side of ["l","r"]){
  const shoulderName="Female "+side+" glenohumeral socket",elbowName="Female "+side+" elbow",wristName="Female "+side+" wrist";
  const shoulder=jointPoint(shoulderName),elbow=jointPoint(elbowName),wrist=jointPoint(wristName);
  makeSegment("Female skin · upper arm "+side,pivot(shoulderName),shoulder,elbow,Math.max(.048,ps.x*.25));
  makeSegment("Female skin · forearm "+side,pivot(elbowName),elbow,wrist,Math.max(.04,ps.x*.20));
  const handDirection=wrist.clone().sub(elbow).normalize(),handEnd=wrist.clone().addScaledVector(handDirection,Math.max(.12,ts.y*.08));
  makeSegment("Female skin · hand "+side,pivot(wristName),wrist,handEnd,Math.max(.04,ps.x*.17));
  // Five tapered finger forms extend from the hand and follow its wrist pivot.
  const fingerNames=["little","ring","middle","index","thumb"],fingerLength=Math.max(.045,ts.y*.032);
  for(let finger=0;finger<5;finger++){
   const fan=(finger-2)*ps.x*.045,thumbSpread=finger===4?side==="l"?-1:1:0;
   const lateral=fan+thumbSpread*ps.x*.075;
   const start=handEnd.clone().addScaledVector(handDirection,-fingerLength*.22).add(new THREE.Vector3(lateral,0,0));
   const end=handEnd.clone().addScaledVector(handDirection,fingerLength*.72).add(new THREE.Vector3(lateral*1.28,0,0));
   makeSegment("Female skin · "+fingerNames[finger]+" finger "+side,pivot(wristName),start,end,Math.max(.008,ps.x*.027));
  }
  const hipName="Female "+side+" hip",kneeName="Female "+side+" knee",ankleName="Female "+side+" ankle";
  const hip=jointPoint(hipName),knee=jointPoint(kneeName),ankle=jointPoint(ankleName);
  makeSegment("Female skin · thigh "+side,pivot(hipName),hip,knee,Math.max(.07,ps.x*.30));
  makeSegment("Female skin · lower leg "+side,pivot(kneeName),knee,ankle,Math.max(.055,ps.x*.24));
  const footEnd=ankle.clone().add(new THREE.Vector3(0,-Math.max(.015,ts.y*.015),Math.max(.12,ts.y*.08)));
  makeSegment("Female skin · foot "+side,pivot(ankleName),ankle,footEnd,Math.max(.052,ps.x*.18));
  // Short toe forms follow the ankle pivot and fan naturally across the foot.
  const toeNames=["little","fourth","middle","second","big"],footDirection=footEnd.clone().sub(ankle).normalize(),toeLength=Math.max(.025,ts.y*.018);
  for(let toe=0;toe<5;toe++){
   const fan=(toe-2)*ps.x*.04,start=ankle.clone().addScaledVector(footDirection,.055).add(new THREE.Vector3(fan,0,0));
   const end=footEnd.clone().addScaledVector(footDirection,toeLength).add(new THREE.Vector3(fan*1.25,0,0));
   makeSegment("Female skin · "+toeNames[toe]+" toe "+side,pivot(ankleName),start,end,Math.max(.008,ps.x*.025));
  }
  makeSphere("Female skin · shoulder joint "+side,pivot(shoulderName),shoulder,new THREE.Vector3(ps.x*.16,ps.x*.16,ps.x*.16));
  makeSphere("Female skin · elbow joint "+side,pivot(elbowName),elbow,new THREE.Vector3(ps.x*.16,ps.x*.16,ps.x*.16));
  makeSphere("Female skin · wrist joint "+side,pivot(wristName),wrist,new THREE.Vector3(ps.x*.12,ps.x*.12,ps.x*.12));
  makeSphere("Female skin · hip joint "+side,pivot(hipName),hip,new THREE.Vector3(ps.x*.22,ps.x*.20,ps.z*.22));
  makeSphere("Female skin · knee joint "+side,pivot(kneeName),knee,new THREE.Vector3(ps.x*.18,ps.x*.18,ps.x*.18));
  makeSphere("Female skin · ankle joint "+side,pivot(ankleName),ankle,new THREE.Vector3(ps.x*.18,ps.x*.18,ps.x*.18));
 }
 // Breast assembly: paired forms with separately toned areola/nipple details.
 const breastGroup=new THREE.Group();breastGroup.name="Female breast adjustment group";breastGroup.userData.femaleSkinLayer=true;pivot("Female spine").add(breastGroup);
 const localChest=pivot("Female spine").worldToLocal(new THREE.Vector3(tc.x,tc.y+ts.y*.18,tc.z+torsoDepth*.34));
 const breastWidth=Math.max(.05,torsoWidth*.145),breastHeight=Math.max(.06,ts.y*.085),breastDepth=Math.max(.04,torsoDepth*.11);
 const breasts=[];
 const breastGeometry=new THREE.SphereGeometry(1,48,32),breastPositions=breastGeometry.getAttribute("position");
 for(let vertex=0;vertex<breastPositions.count;vertex++){
  const y=breastPositions.getY(vertex),fullness=.82+.18*(1-y)*.5;
  breastPositions.setX(vertex,breastPositions.getX(vertex)*fullness);
  breastPositions.setZ(vertex,breastPositions.getZ(vertex)*fullness+.045*(1-y)*.5);
 }
 breastGeometry.computeVertexNormals();
 for(const side of [-1,1]){
  const breast=new THREE.Mesh(breastGeometry,skin);breast.name="Female breast "+(side<0?"L":"R");breast.position.set(side*breastWidth*.78,localChest.y,localChest.z);breast.scale.set(breastWidth,breastHeight,breastDepth);breast.castShadow=true;breast.userData.femaleSkinLayer=true;breastGroup.add(breast);breasts.push(breast);
  const areola=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),detail);areola.name="Areola "+(side<0?"L":"R");areola.position.set(breast.position.x,breast.position.y,breast.position.z+breastDepth*.88);areola.scale.set(breastWidth*.25,breastHeight*.24,.008);areola.userData.femaleSkinLayer=true;breastGroup.add(areola);
  const tip=new THREE.Mesh(new THREE.SphereGeometry(1,20,12),nipple);tip.name="Nipple "+(side<0?"L":"R");tip.position.set(breast.position.x,breast.position.y,breast.position.z+breastDepth*.98);tip.scale.set(breastWidth*.085,breastHeight*.09,.009);tip.userData.femaleSkinLayer=true;breastGroup.add(tip);
 }
 // Fine surface landmarks: clavicle transitions and a subtle navel.
 for(const side of [-1,1])makeSphere("Female skin · clavicle "+(side<0?"L":"R"),pivot("Female spine"),new THREE.Vector3(tc.x+side*torsoWidth*.16,tc.y+ts.y*.34,tc.z+torsoDepth*.29),new THREE.Vector3(torsoWidth*.22,ts.y*.035,torsoDepth*.05));
 makeSphere("Female skin · navel",pivot("Female spine"),new THREE.Vector3(tc.x,tc.y-ts.y*.16,tc.z+torsoDepth*.39),new THREE.Vector3(torsoWidth*.045,ts.y*.04,torsoDepth*.025),detail,24);
 // External vulvar surface is a modest anatomical form with no pubic hair.
 const pelvisParent=pivot("Female spine");const vulvaGroup=new THREE.Group();vulvaGroup.name="Female external anatomy · no pubic hair";vulvaGroup.userData.femaleSkinLayer=true;pelvisParent.add(vulvaGroup);
 const vulvaCenter=pelvisParent.worldToLocal(new THREE.Vector3(pc.x,pc.y-ps.y*.04,pelvis.max.z+ps.z*.14));
 const outerLabia=[];
 for(const side of [-1,1]){
  const outer=new THREE.Mesh(new THREE.SphereGeometry(1,32,24),skin);outer.name="Labia majora "+(side<0?"L":"R");outer.position.set(vulvaCenter.x+side*ps.x*.052,vulvaCenter.y,vulvaCenter.z+ps.z*.02);outer.scale.set(Math.max(.018,ps.x*.062),Math.max(.035,ps.y*.16),Math.max(.01,ps.z*.05));outer.userData.femaleSkinLayer=true;vulvaGroup.add(outer);outerLabia.push(outer);
  const inner=new THREE.Mesh(new THREE.SphereGeometry(1,32,24),detail);inner.name="Labia minora "+(side<0?"L":"R");inner.position.set(vulvaCenter.x+side*ps.x*.022,vulvaCenter.y-ps.y*.015,vulvaCenter.z+ps.z*.035);inner.scale.set(Math.max(.01,ps.x*.028),Math.max(.025,ps.y*.12),Math.max(.006,ps.z*.025));inner.userData.femaleSkinLayer=true;vulvaGroup.add(inner);
 }
 const hood=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),detail);hood.name="Clitoral hood";hood.position.set(vulvaCenter.x,vulvaCenter.y+ps.y*.13,vulvaCenter.z+ps.z*.05);hood.scale.set(Math.max(.012,ps.x*.035),Math.max(.012,ps.y*.045),Math.max(.006,ps.z*.025));hood.userData.femaleSkinLayer=true;vulvaGroup.add(hood);
 const slit=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),nipple);slit.name="Vaginal slit · distinct natural tone";slit.position.set(vulvaCenter.x,vulvaCenter.y-ps.y*.015,vulvaCenter.z+ps.z*.055);slit.scale.set(Math.max(.004,ps.x*.012),Math.max(.028,ps.y*.11),.004);slit.userData.femaleSkinLayer=true;vulvaGroup.add(slit);
 const meatus=new THREE.Mesh(new THREE.SphereGeometry(1,16,12),nipple);meatus.name="Urethral opening";meatus.position.set(vulvaCenter.x,vulvaCenter.y+ps.y*.07,vulvaCenter.z+ps.z*.055);meatus.scale.set(Math.max(.003,ps.x*.006),Math.max(.003,ps.y*.012),.003);meatus.userData.femaleSkinLayer=true;vulvaGroup.add(meatus);
 // Replace the intersecting primitive body parts with one smooth metaball shell.
 const bodySurface=new MarchingCubes(28,skin,true,false,120000);
 bodySurface.name="Female continuous skin surface";bodySurface.isolation=80;bodySurface.userData.femaleSkinLayer=true;skinRoot.add(bodySurface);
 const localPoint=point=>root.worldToLocal(point.clone());
 function rebuildBodySurface(){
  root.updateMatrixWorld(true);
  const points=[tc,pc,hc,jointPoint("Female neck"),jointPoint("Female spine")];
  for(const side of ["l","r"])for(const suffix of ["glenohumeral socket","elbow","wrist","hip","knee","ankle"])points.push(jointPoint("Female "+side+" "+suffix));
  for(const side of ["l","r"]){if(bodyEndPoints["hand-"+side])points.push(bodyEndPoints["hand-"+side]);if(bodyEndPoints["foot-"+side])points.push(bodyEndPoints["foot-"+side]);}
  const localPoints=points.map(localPoint),bounds=new THREE.Box3().setFromPoints(localPoints),height=bounds.max.y-bounds.min.y;
  bounds.expandByVector(new THREE.Vector3(height*.16,height*.09,height*.14));
  const size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3()),maxDimension=Math.max(size.x,size.y,size.z);
  const toField=point=>{const p=localPoint(point);return new THREE.Vector3(THREE.MathUtils.clamp((p.x-bounds.min.x)/size.x,.01,.99),THREE.MathUtils.clamp((p.y-bounds.min.y)/size.y,.01,.99),THREE.MathUtils.clamp((p.z-bounds.min.z)/size.z,.01,.99));};
  const addBall=(point,radius)=>{const p=toField(point),strength=Math.max(.012,Math.pow(radius/maxDimension,2)*92);bodySurface.addBall(p.x,p.y,p.z,strength,12);};
  const addTube=(a,b,radius)=>{const distance=a.distanceTo(b),steps=Math.max(2,Math.ceil(distance/(radius*1.25)));for(let step=0;step<=steps;step++)addBall(a.clone().lerp(b,step/steps),radius);};
  bodySurface.reset();bodySurface.isolation=80;
  const spine=jointPoint("Female spine"),neck=jointPoint("Female neck"),shoulders=["l","r"].map(side=>jointPoint("Female "+side+" glenohumeral socket"));
  const waist=new THREE.Vector3(tc.x,tc.y-ts.y*.16,tc.z),chest=new THREE.Vector3(tc.x,tc.y+ts.y*.17,tc.z),shoulderMid=shoulders[0].clone().add(shoulders[1]).multiplyScalar(.5);
  addTube(pc,waist,.115);addTube(waist,chest,.105);addTube(chest,shoulderMid,.095);addTube(shoulderMid,neck,.055);
  addBall(pc,.125);addBall(waist,.095);addBall(chest,.115);addBall(shoulderMid,.085);addBall(neck,.055);
  addBall(hc,.095);addBall(new THREE.Vector3(hc.x,hc.y-headHeight*.24,hc.z),.072);
  for(const side of ["l","r"]){
   const shoulder=jointPoint("Female "+side+" glenohumeral socket"),elbow=jointPoint("Female "+side+" elbow"),wrist=jointPoint("Female "+side+" wrist");
   const hip=jointPoint("Female "+side+" hip"),knee=jointPoint("Female "+side+" knee"),ankle=jointPoint("Female "+side+" ankle");
   addBall(shoulder,.052);addTube(shoulder,elbow,.043);addBall(elbow,.043);addTube(elbow,wrist,.034);addBall(wrist,.032);
   if(bodyEndPoints["hand-"+side])addTube(wrist,bodyEndPoints["hand-"+side],.029);
   addBall(hip,.073);addTube(hip,knee,.060);addBall(knee,.052);addTube(knee,ankle,.043);addBall(ankle,.039);
   if(bodyEndPoints["foot-"+side])addTube(ankle,bodyEndPoints["foot-"+side],.04);
  }
  bodySurface.blur(.65);bodySurface.update();bodySurface.geometry.computeBoundingBox();
  const geometryBounds=bodySurface.geometry.boundingBox,geometrySize=geometryBounds.getSize(new THREE.Vector3()),geometryCenter=geometryBounds.getCenter(new THREE.Vector3());
  bodySurface.scale.set(size.x/Math.max(.0001,geometrySize.x),size.y/Math.max(.0001,geometrySize.y),size.z/Math.max(.0001,geometrySize.z));
  bodySurface.position.set(center.x-geometryCenter.x*bodySurface.scale.x,center.y-geometryCenter.y*bodySurface.scale.y,center.z-geometryCenter.z*bodySurface.scale.z);
  bodySurface.updateMatrixWorld(true);
 }
 rebuildBodySurface();
 // The continuous surface now owns the torso, pelvis, head, neck and limbs.
 const hiddenBodyPart=/contoured torso|contoured pelvis|Female skin · head|Female skin · neck|upper arm|forearm|thigh|lower leg|Female skin · hand |Female skin · foot |joint|clavicle/i;
 for(const mesh of limbMeshes)if(hiddenBodyPart.test(mesh.name)){mesh.visible=false;mesh.userData.femaleSkinHidden=true;}
 torsoMesh.visible=false;torsoMesh.userData.femaleSkinHidden=true;pelvisMesh.visible=false;pelvisMesh.userData.femaleSkinHidden=true;
 skinRoot.updateMatrixWorld(true);
 return{root:skinRoot,breastGroup,breasts,ready:true,source:"continuous female metaball skin surface",updatePose:rebuildBodySurface,surfaceState:()=>({vertices:bodySurface.geometry.getAttribute("position")?.count||0,triangles:(bodySurface.geometry.getAttribute("position")?.count||0)/3}),setVisible:visible=>{root.traverse(object=>{if(object.userData?.femaleSkinLayer)object.visible=!!visible&&!object.userData.femaleSkinHidden;});},limbState:()=>({diagnostics:limbDiagnostics,meshes:limbMeshes.map(mesh=>{mesh.updateWorldMatrix(true,false);const bounds=new THREE.Box3().setFromObject(mesh);return{name:mesh.name,visible:mesh.visible,position:mesh.getWorldPosition(new THREE.Vector3()).toArray(),scale:mesh.scale.toArray(),bounds:{min:bounds.min.toArray(),max:bounds.max.toArray()}};})}),breastState:()=>({scale:breastGroup.scale.toArray(),position:breastGroup.position.toArray(),breastPositions:breasts.map(breast=>breast.position.toArray())}),setBreast:(sizeValue=1,lift=0,separation=1)=>{const factor=THREE.MathUtils.clamp(Number(sizeValue)||1,.65,1.6);breastGroup.scale.set(factor,factor,factor);breastGroup.position.y=THREE.MathUtils.clamp(Number(lift)||0,-.08,.08);breastGroup.position.x=0;for(let i=0;i<breasts.length;i++){const side=i===0?-1:1;breasts[i].position.x=side*breastWidth*.78*THREE.MathUtils.clamp(Number(separation)||1,.65,1.5);const areola=breastGroup.children.find(o=>o.name==="Areola "+(side<0?"L":"R"));const tip=breastGroup.children.find(o=>o.name==="Nipple "+(side<0?"L":"R"));if(areola)areola.position.x=breasts[i].position.x;if(tip)tip.position.x=breasts[i].position.x;} }};
}
