// Continuous, pose-following female skin surface.
// Built from the female rig's own bone bounds; no male skin asset is reused.
export function buildFemaleSkin(THREE,root){
 const skinRoot=new THREE.Group();skinRoot.name="Female articulated skin layer controls";skinRoot.visible=true;skinRoot.userData.femaleSkinLayer=true;skinRoot.userData.noClothing=true;skinRoot.userData.underwearMeshCount=0;root.add(skinRoot);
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
 const makeSphere=(name,parent,center,size,material=skin,segments=32,baseShell=false)=>{
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,segments,24),material);mesh.name=name;
  parent.updateWorldMatrix(true,false);mesh.position.copy(parent.worldToLocal(center.clone()));
  mesh.scale.set(Math.max(.008,size.x*.5),Math.max(.008,size.y*.5),Math.max(.008,size.z*.5));
  mesh.castShadow=true;mesh.receiveShadow=false;mesh.userData.femaleSkinLayer=true;parent.add(mesh);limbMeshes.push(mesh);if(baseShell)baseShellMeshes.push(mesh);return mesh;
 };
 const limbMeshes=[],limbDiagnostics=[],bodyEndPoints={},baseShellMeshes=[];
 const makeSegment=(name,parent,startWorld,endWorld,radius,fused=true)=>{
  root.updateMatrixWorld(true);parent.updateWorldMatrix(true,false);
  const start=parent.worldToLocal(startWorld.clone()),end=parent.worldToLocal(endWorld.clone()),axis=end.clone().sub(start),length=axis.length();
  if(length<.025){limbDiagnostics.push({name,length,parent:parent.name,start:start.toArray(),end:end.toArray()});return null;}
  const profile=name.includes("upper arm")?[new THREE.Vector2(.52,-.5),new THREE.Vector2(.70,-.47),new THREE.Vector2(.88,-.25),new THREE.Vector2(.96,-.04),new THREE.Vector2(.82,.22),new THREE.Vector2(.62,.44),new THREE.Vector2(.46,.5)]:name.includes("forearm")?[new THREE.Vector2(.42,-.5),new THREE.Vector2(.72,-.47),new THREE.Vector2(.82,-.22),new THREE.Vector2(.70,.04),new THREE.Vector2(.56,.28),new THREE.Vector2(.44,.46),new THREE.Vector2(.34,.5)]:name.includes("thigh")?[new THREE.Vector2(.60,-.5),new THREE.Vector2(.82,-.48),new THREE.Vector2(1,-.24),new THREE.Vector2(.96,-.02),new THREE.Vector2(.82,.22),new THREE.Vector2(.68,.43),new THREE.Vector2(.54,.5)]:name.includes("lower leg")?[new THREE.Vector2(.42,-.5),new THREE.Vector2(.66,-.48),new THREE.Vector2(.82,-.22),new THREE.Vector2(.76,.02),new THREE.Vector2(.58,.27),new THREE.Vector2(.46,.46),new THREE.Vector2(.34,.5)]:name.includes("hand")?[new THREE.Vector2(.42,-.5),new THREE.Vector2(.55,-.46),new THREE.Vector2(.88,-.18),new THREE.Vector2(1,.08),new THREE.Vector2(.76,.32),new THREE.Vector2(.55,.47),new THREE.Vector2(.40,.5)]:[new THREE.Vector2(.40,-.5),new THREE.Vector2(.60,-.46),new THREE.Vector2(.84,-.18),new THREE.Vector2(1,.12),new THREE.Vector2(.82,.35),new THREE.Vector2(.58,.47),new THREE.Vector2(.38,.5)];
  const mesh=new THREE.Mesh(new THREE.LatheGeometry(profile,40),skin);mesh.name=name;mesh.position.copy(start.add(end).multiplyScalar(.5));mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),axis.normalize());mesh.scale.set(radius,length*1.45,radius*.98);mesh.castShadow=true;mesh.receiveShadow=false;mesh.userData.femaleSkinLayer=true;parent.add(mesh);limbMeshes.push(mesh);if(fused)baseShellMeshes.push(mesh);limbDiagnostics.push({name,length,parent:parent.name,start:start.toArray(),end:end.toArray()});return mesh;
 };
 const jointPoint=name=>{const joint=pivot(name);joint.updateWorldMatrix(true,false);return joint.getWorldPosition(new THREE.Vector3());};
 const pivot=name=>root.getObjectByName(name)||root;
 // Metaball sampling uses model-root local coordinates. Define the conversion
 // explicitly so the first female surface rebuild cannot fail at localPoint.
 const localPoint=point=>{root.updateMatrixWorld(true);return root.worldToLocal(point.clone());};
 const worldBounds=name=>{const mesh=root.getObjectByName(name);if(!mesh)return null;root.updateMatrixWorld(true);return new THREE.Box3().setFromObject(mesh);};
 const boundsFor=(names)=>{const box=new THREE.Box3();for(const name of names){const b=worldBounds(name);if(b)box.union(b);}return box.isEmpty()?null:box;};
 const mid=(box)=>box.getCenter(new THREE.Vector3()),size=(box)=>box.getSize(new THREE.Vector3());
 const torso=boundsFor(["spine_lumbar","spine_cervical","ribs_l","ribs_r","sternum"]);
 const pelvis=worldBounds("pelvis"),skull=worldBounds("skull");
 if(!torso||!pelvis||!skull)throw new Error("Female skin build could not resolve torso, pelvis and skull bounds.");
 const ts=size(torso),tc=mid(torso),ps=size(pelvis),pc=mid(pelvis),hs=size(skull),hc=mid(skull);
 const torsoWidth=Math.max(ts.x*1.34,ps.x*1.12),torsoDepth=Math.max(ts.z*1.28,ps.z*1.24),torsoHeight=ts.y*1.08;
 // Axial skin follows the spine and pelvis pivots as separate overlapping sections.
 const torsoProfile=[new THREE.Vector2(0,-.5),new THREE.Vector2(.22,-.49),new THREE.Vector2(.36,-.44),new THREE.Vector2(.45,-.32),new THREE.Vector2(.40,-.22),new THREE.Vector2(.30,-.12),new THREE.Vector2(.23,-.02),new THREE.Vector2(.24,.08),new THREE.Vector2(.29,.18),new THREE.Vector2(.37,.28),new THREE.Vector2(.44,.36),new THREE.Vector2(.42,.42),new THREE.Vector2(.36,.47),new THREE.Vector2(.25,.5),new THREE.Vector2(0,.5)];
 const torsoMesh=new THREE.Mesh(new THREE.LatheGeometry(torsoProfile,64),skin);torsoMesh.name="Female skin · contoured torso";torsoMesh.position.copy(pivot("Female spine").worldToLocal(tc.clone()));torsoMesh.scale.set(torsoWidth,torsoHeight,torsoDepth);torsoMesh.castShadow=true;torsoMesh.receiveShadow=false;torsoMesh.userData.femaleSkinLayer=true;pivot("Female spine").add(torsoMesh);
 const pelvisProfile=[new THREE.Vector2(0,-.5),new THREE.Vector2(.30,-.48),new THREE.Vector2(.43,-.32),new THREE.Vector2(.50,-.08),new THREE.Vector2(.47,.14),new THREE.Vector2(.36,.34),new THREE.Vector2(.22,.48),new THREE.Vector2(0,.5)];
 const pelvisMesh=new THREE.Mesh(new THREE.LatheGeometry(pelvisProfile,56),skin);pelvisMesh.name="Female skin · contoured pelvis";pelvisMesh.position.copy(pivot("Female spine").worldToLocal(pc.clone()));pelvisMesh.scale.set(ps.x*1.45,ps.y*1.22,ps.z*1.34);pelvisMesh.castShadow=true;pelvisMesh.receiveShadow=false;pelvisMesh.userData.femaleSkinLayer=true;pivot("Female spine").add(pelvisMesh);
 const headWidth=Math.max(hs.x*1.05,hs.y*.75),headHeight=Math.max(hs.y*1.35,hs.x*.95),headDepth=Math.max(hs.z*1.65,hs.x*.62);
 const headMesh=makeSphere("Female skin · head",pivot("Female neck"),hc,new THREE.Vector3(headWidth,headHeight,headDepth),skin,48,true);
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
 const faceFront=hc.z+headDepth*.46,eyeWhite=new THREE.MeshPhysicalMaterial({color:0xf2eee8,roughness:.42}),irisMaterial=new THREE.MeshPhysicalMaterial({color:0x526b78,roughness:.38}),pupilMaterial=new THREE.MeshPhysicalMaterial({color:0x171b20,roughness:.3}),lipMaterial=new THREE.MeshPhysicalMaterial({color:0x9f6667,roughness:.72,side:THREE.DoubleSide});
 for(const side of [-1,1]){const eyeX=hc.x+side*headWidth*.205,eyeY=hc.y+headHeight*.095,eyeZ=faceFront+headDepth*.015;makeSphere("Female skin · eye white "+(side<0?"L":"R"),pivot("Female neck"),new THREE.Vector3(eyeX,eyeY,eyeZ),new THREE.Vector3(headWidth*.145,headHeight*.068,headDepth*.045),eyeWhite,32);makeSphere("Female skin · iris "+(side<0?"L":"R"),pivot("Female neck"),new THREE.Vector3(eyeX,eyeY,eyeZ+headDepth*.043),new THREE.Vector3(headWidth*.052,headHeight*.055,headDepth*.018),irisMaterial,24);makeSphere("Female skin · pupil "+(side<0?"L":"R"),pivot("Female neck"),new THREE.Vector3(eyeX,eyeY,eyeZ+headDepth*.059),new THREE.Vector3(headWidth*.023,headHeight*.032,headDepth*.012),pupilMaterial,20);}
 makeSphere("Female skin · nose bridge",pivot("Female neck"),new THREE.Vector3(hc.x,hc.y-headHeight*.015,faceFront),new THREE.Vector3(headWidth*.12,headHeight*.17,headDepth*.13));
 makeSphere("Female skin · nose tip",pivot("Female neck"),new THREE.Vector3(hc.x,hc.y-headHeight*.12,faceFront+headDepth*.08),new THREE.Vector3(headWidth*.11,headHeight*.07,headDepth*.09));
 makeSphere("Female skin · upper lip",pivot("Female neck"),new THREE.Vector3(hc.x,hc.y-headHeight*.245,faceFront+headDepth*.07),new THREE.Vector3(headWidth*.22,headHeight*.055,headDepth*.04),lipMaterial,24);
 makeSphere("Female skin · lower lip",pivot("Female neck"),new THREE.Vector3(hc.x,hc.y-headHeight*.30,faceFront+headDepth*.07),new THREE.Vector3(headWidth*.20,headHeight*.05,headDepth*.04),lipMaterial,24);
 // Ears are independent soft forms attached to the head/neck pivot.
 for(const side of [-1,1])makeSphere("Female skin · ear "+(side<0?"L":"R"),pivot("Female neck"),new THREE.Vector3(hc.x+side*headWidth*.47,hc.y-headHeight*.02,hc.z),new THREE.Vector3(headWidth*.12,headHeight*.22,headDepth*.24));
 for(const side of [-1,1])makeSphere("Female ear inner detail "+(side<0?"L":"R"),pivot("Female neck"),new THREE.Vector3(hc.x+side*headWidth*.48,hc.y-headHeight*.02,hc.z+headDepth*.065),new THREE.Vector3(headWidth*.045,headHeight*.11,headDepth*.09),detail,24);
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
   makeSegment("Female skin · "+fingerNames[finger]+" finger "+side,pivot(wristName),start,end,Math.max(.008,ps.x*.027),false);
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
   makeSegment("Female skin · "+toeNames[toe]+" toe "+side,pivot(ankleName),start,end,Math.max(.008,ps.x*.025),false);
  }
  // Keep the shoulder contour in the torso/upper-arm shells; a separate sphere creates a visible ball and seam.
  makeSphere("Female skin · elbow joint "+side,pivot(elbowName),elbow,new THREE.Vector3(ps.x*.16,ps.x*.16,ps.x*.16),skin,32,true);
  makeSphere("Female skin · wrist joint "+side,pivot(wristName),wrist,new THREE.Vector3(ps.x*.12,ps.x*.12,ps.x*.12),skin,32,true);
  makeSphere("Female skin · hip joint "+side,pivot(hipName),hip,new THREE.Vector3(ps.x*.22,ps.x*.20,ps.z*.22),skin,32,true);
  makeSphere("Female skin · knee joint "+side,pivot(kneeName),knee,new THREE.Vector3(ps.x*.18,ps.x*.18,ps.x*.18),skin,32,true);
  makeSphere("Female skin · ankle joint "+side,pivot(ankleName),ankle,new THREE.Vector3(ps.x*.18,ps.x*.18,ps.x*.18),skin,32,true);
 }
 // Breast assembly: paired forms with separately toned areola/nipple details.
 const breastGroup=new THREE.Group();breastGroup.name="Female breast adjustment group";breastGroup.userData.femaleSkinLayer=true;pivot("Female spine").add(breastGroup);
 const localChest=pivot("Female spine").worldToLocal(new THREE.Vector3(tc.x,tc.y+ts.y*.18,tc.z+torsoDepth*.29));
 const breastWidth=Math.max(.028,torsoWidth*.085),breastHeight=Math.max(.035,ts.y*.052),breastDepth=Math.max(.022,torsoDepth*.052);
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
 // Build one continuous pose-updated skin shell with a compact marching-tetrahedra surface.
 const bodySurface=new THREE.Mesh(new THREE.BufferGeometry(),skin);
 bodySurface.name="Female continuous skin surface";bodySurface.userData.femaleSkinLayer=true;bodySurface.castShadow=true;bodySurface.receiveShadow=true;bodySurface.frustumCulled=false;skinRoot.add(bodySurface);
 let surfaceUpdateCount=0;
 function rebuildBodySurface(){
  root.updateMatrixWorld(true);
  const spine=jointPoint("Female spine"),neck=jointPoint("Female neck"),headCenter=headMesh.getWorldPosition(new THREE.Vector3());
  const shoulders=["l","r"].map(side=>jointPoint("Female "+side+" glenohumeral socket")),hips=["l","r"].map(side=>jointPoint("Female "+side+" hip"));
  const shoulderMid=shoulders[0].clone().add(shoulders[1]).multiplyScalar(.5),hipMid=hips[0].clone().add(hips[1]).multiplyScalar(.5);
  const waist=hipMid.clone().lerp(spine,.42),chest=spine.clone().lerp(shoulderMid,.48);
  // Keep the fused shell torso-only: articulated limb shells and the separate
  // head mesh already cover those regions, so duplicating them made blobs and
  // forced the torso grid to span the full height of the model.
  const elbows=["l","r"].map(side=>jointPoint("Female "+side+" elbow"));
  const wrists=["l","r"].map(side=>jointPoint("Female "+side+" wrist"));
  const knees=["l","r"].map(side=>jointPoint("Female "+side+" knee"));
  const ankles=["l","r"].map(side=>jointPoint("Female "+side+" ankle"));
  const handEnds=wrists.map((wrist,index)=>wrist.clone().addScaledVector(wrist.clone().sub(elbows[index]).normalize(),Math.max(.12,ts.y*.08)));
  const footEnds=["l","r"].map(side=>pivot("Female "+side+" ankle").localToWorld(new THREE.Vector3(0,-Math.max(.015,ts.y*.015),Math.max(.12,ts.y*.08))));
  const headBase=headCenter.clone();headBase.y-=headHeight*.42;
  const points=[spine,neck,headCenter,headBase,shoulderMid,hipMid,waist,chest,...shoulders,...elbows,...wrists,...handEnds,...hips,...knees,...ankles,...footEnds];
  const localPoints=points.map(localPoint),bounds=new THREE.Box3().setFromPoints(localPoints),height=bounds.max.y-bounds.min.y;
  bounds.expandByVector(new THREE.Vector3(height*.12,height*.07,height*.12));
  const size=bounds.getSize(new THREE.Vector3()),center=bounds.getCenter(new THREE.Vector3()),maxDimension=Math.max(size.x,size.y,size.z),balls=[];
  const addBall=(worldPoint,radius)=>{const p=localPoint(worldPoint),normalized=new THREE.Vector3(THREE.MathUtils.clamp((p.x-bounds.min.x)/size.x,.01,.99),THREE.MathUtils.clamp((p.y-bounds.min.y)/size.y,.01,.99),THREE.MathUtils.clamp((p.z-bounds.min.z)/size.z,.01,.99));balls.push({center:normalized,radius:Math.max(.006,radius/maxDimension*1.35)});};
  const addTube=(a,b,radius)=>{const distance=a.distanceTo(b),steps=Math.max(2,Math.ceil(distance/(radius*1.6)));for(let step=0;step<=steps;step++)addBall(a.clone().lerp(b,step/steps),radius);};
  // A single fused surface now spans the torso, pelvis, neck, head, arms and
  // legs. The small finger/toe forms remain as separate articulated details.
  addTube(hipMid,waist,.14);addTube(waist,chest,.13);addTube(chest,shoulderMid,.12);addTube(shoulderMid,neck,.065);addTube(neck,headBase,Math.max(.045,torsoWidth*.18));
  addTube(shoulders[0],shoulders[1],.145);addTube(hips[0],hips[1],.15);addBall(headCenter,Math.max(.06,headHeight*.43));
  addBall(hipMid,.15);addBall(waist,.12);addBall(chest,.14);addBall(shoulderMid,.11);addBall(neck,.065);
  for(let index=0;index<2;index++){
   addTube(shoulders[index],elbows[index],Math.max(.048,ps.x*.25));
   addTube(elbows[index],wrists[index],Math.max(.04,ps.x*.20));
   addTube(wrists[index],handEnds[index],Math.max(.04,ps.x*.17));
   addTube(hips[index],knees[index],Math.max(.07,ps.x*.30));
   addTube(knees[index],ankles[index],Math.max(.055,ps.x*.24));
   addTube(ankles[index],footEnds[index],Math.max(.052,ps.x*.18));
   addBall(elbows[index],ps.x*.08);addBall(wrists[index],ps.x*.06);
   addBall(hips[index],ps.x*.11);addBall(knees[index],ps.x*.09);addBall(ankles[index],ps.x*.09);
  }
  const resolution=64,gridSize=resolution+1,values=new Float32Array(gridSize*gridSize*gridSize),gridIndex=(x,y,z)=>(z*gridSize+y)*gridSize+x,iso=.25;
  // Bucket each metaball only into grid cells inside its influence bounds.
  // This preserves the same scalar field while avoiding a full balls[] scan
  // at every one of the 65^3 grid points (important on mobile devices).
  // Use a sparse map: most grid cells are outside every metaball's radius.
  // This avoids allocating hundreds of thousands of empty arrays on phones.
  const influenceBuckets=new Map();
  for(const ball of balls){
   const radius=ball.radius;
   const minX=Math.max(0,Math.floor((ball.center.x-radius)*resolution)),maxX=Math.min(resolution,Math.ceil((ball.center.x+radius)*resolution));
   const minY=Math.max(0,Math.floor((ball.center.y-radius)*resolution)),maxY=Math.min(resolution,Math.ceil((ball.center.y+radius)*resolution));
   const minZ=Math.max(0,Math.floor((ball.center.z-radius)*resolution)),maxZ=Math.min(resolution,Math.ceil((ball.center.z+radius)*resolution));
   for(let z=minZ;z<=maxZ;z++)for(let y=minY;y<=maxY;y++)for(let x=minX;x<=maxX;x++){
    const index=gridIndex(x,y,z);let bucket=influenceBuckets.get(index);
    if(!bucket){bucket=[];influenceBuckets.set(index,bucket);}
    bucket.push(ball);
   }
  }
  const samplePoint=new THREE.Vector3();
  for(let z=0;z<=resolution;z++)for(let y=0;y<=resolution;y++)for(let x=0;x<=resolution;x++){
   samplePoint.set(x/resolution,y/resolution,z/resolution);let field=0;
   const bucket=influenceBuckets.get(gridIndex(x,y,z));
   if(bucket)for(const ball of bucket){const distanceSq=samplePoint.distanceToSquared(ball.center),influence=Math.max(0,1-distanceSq/(ball.radius*ball.radius));field+=influence*influence;}
   values[gridIndex(x,y,z)]=field;
  }
  const cubeOffsets=[[0,0,0],[1,0,0],[1,1,0],[0,1,0],[0,0,1],[1,0,1],[1,1,1],[0,1,1]];
  const tetrahedra=[[0,5,1,6],[0,1,2,6],[0,2,3,6],[0,3,7,6],[0,7,4,6],[0,4,5,6]];
  const positions=[],uvs=[],normals=[];
  const interpolate=(a,b,pa,pb)=>{const t=THREE.MathUtils.clamp((iso-a)/(b-a||1e-8),0,1);return pa.clone().lerp(pb,t);};
  const toLocal=p=>new THREE.Vector3(bounds.min.x+p.x*size.x,bounds.min.y+p.y*size.y,bounds.min.z+p.z*size.z);
  const normalCache=new Map();
  const outwardNormal=p=>{
   const key=[p.x,p.y,p.z].map(value=>Math.round(value*1e5)).join(":");
   const cached=normalCache.get(key);if(cached)return cached.clone();
   let nearest=balls[0],nearestDistance=Infinity;
   for(const ball of balls){const distance=p.distanceToSquared(ball.center);if(distance<nearestDistance){nearestDistance=distance;nearest=ball;}}
   const normal=p.clone().sub(nearest.center).set((p.x-nearest.center.x)/size.x,(p.y-nearest.center.y)/size.y,(p.z-nearest.center.z)/size.z).normalize();
   normalCache.set(key,normal.clone());return normal;
  };
  const pushTriangle=(a,b,c)=>{
   const centroid=a.clone().add(b).add(c).multiplyScalar(1/3),normal=b.clone().sub(a).cross(c.clone().sub(a));
   if(normal.dot(outwardNormal(centroid))<0){const swap=b;b=c;c=swap;}
   for(const p of [a,b,c]){const local=toLocal(p),n=outwardNormal(p);positions.push(local.x,local.y,local.z);normals.push(n.x,n.y,n.z);uvs.push(Math.atan2(local.z-center.z,local.x-center.x)/(Math.PI*2)+.5,(local.y-bounds.min.y)/size.y);}
  };
  // Reuse the eight corner vectors and scalar values for every cell.
  // Allocating eight new Vector3 objects and two arrays per cell caused
  // hundreds of thousands of short-lived objects on mobile Safari.
  const cubePoints=cubeOffsets.map(()=>new THREE.Vector3()),cubeValues=new Float32Array(8);
  for(let z=0;z<resolution;z++)for(let y=0;y<resolution;y++)for(let x=0;x<resolution;x++){
   for(let corner=0;corner<8;corner++){
    const [dx,dy,dz]=cubeOffsets[corner];
    cubePoints[corner].set((x+dx)/resolution,(y+dy)/resolution,(z+dz)/resolution);
    cubeValues[corner]=values[gridIndex(x+dx,y+dy,z+dz)];
   }
   for(const tetra of tetrahedra){
    const inside=[],outside=[];for(const index of tetra)(cubeValues[index]>=iso?inside:outside).push(index);
    if(inside.length===0||inside.length===4)continue;
    if(inside.length===1){const a=inside[0],p0=interpolate(cubeValues[a],cubeValues[outside[0]],cubePoints[a],cubePoints[outside[0]]),p1=interpolate(cubeValues[a],cubeValues[outside[1]],cubePoints[a],cubePoints[outside[1]]),p2=interpolate(cubeValues[a],cubeValues[outside[2]],cubePoints[a],cubePoints[outside[2]]);pushTriangle(p0,p1,p2);}
    else if(inside.length===3){const a=outside[0],p0=interpolate(cubeValues[a],cubeValues[inside[0]],cubePoints[a],cubePoints[inside[0]]),p1=interpolate(cubeValues[a],cubeValues[inside[1]],cubePoints[a],cubePoints[inside[1]]),p2=interpolate(cubeValues[a],cubeValues[inside[2]],cubePoints[a],cubePoints[inside[2]]);pushTriangle(p0,p1,p2);}
    else{const a=inside[0],b=inside[1],c=outside[0],d=outside[1],p00=interpolate(cubeValues[a],cubeValues[c],cubePoints[a],cubePoints[c]),p01=interpolate(cubeValues[a],cubeValues[d],cubePoints[a],cubePoints[d]),p10=interpolate(cubeValues[b],cubeValues[c],cubePoints[b],cubePoints[c]),p11=interpolate(cubeValues[b],cubeValues[d],cubePoints[b],cubePoints[d]);pushTriangle(p00,p01,p11);pushTriangle(p00,p11,p10);}
   }
  }
  const geometry=new THREE.BufferGeometry();geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));geometry.setAttribute("normal",new THREE.Float32BufferAttribute(normals,3));geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uvs,2));geometry.computeBoundingBox();geometry.computeBoundingSphere();
  bodySurface.geometry.dispose();bodySurface.geometry=geometry;bodySurface.updateMatrixWorld(true);surfaceUpdateCount++;
 }
 rebuildBodySurface();
 // The fused surface now covers the complete body; only fine facial, breast,
 // finger/toe and anatomical landmarks remain as separate rig-following details.
 bodySurface.visible=true;bodySurface.userData.femaleSkinHidden=false;
 torsoMesh.visible=false;torsoMesh.userData.femaleSkinHidden=true;
 pelvisMesh.visible=false;pelvisMesh.userData.femaleSkinHidden=true;
 for(const mesh of baseShellMeshes){mesh.visible=false;mesh.userData.femaleSkinHidden=true;}
 skinRoot.updateMatrixWorld(true);
 return{root:skinRoot,breastGroup,breasts,ready:true,noClothing:true,underwearMeshCount:0,source:"fused articulated full-body female skin surface",updatePose:rebuildBodySurface,surfaceState:()=>({vertices:bodySurface.geometry.getAttribute("position")?.count||0,triangles:(bodySurface.geometry.getAttribute("position")?.count||0)/3,updates:surfaceUpdateCount}),setVisible:visible=>{root.traverse(object=>{if(object.userData?.femaleSkinLayer)object.visible=!!visible&&!object.userData.femaleSkinHidden;});},limbState:()=>({diagnostics:limbDiagnostics,meshes:limbMeshes.map(mesh=>{mesh.updateWorldMatrix(true,false);const bounds=new THREE.Box3().setFromObject(mesh);return{name:mesh.name,visible:mesh.visible,position:mesh.getWorldPosition(new THREE.Vector3()).toArray(),scale:mesh.scale.toArray(),bounds:{min:bounds.min.toArray(),max:bounds.max.toArray()}};})}),breastState:()=>({scale:breastGroup.scale.toArray(),position:breastGroup.position.toArray(),breastPositions:breasts.map(breast=>breast.position.toArray())}),setBreast:(sizeValue=1,lift=0,separation=1)=>{const factor=THREE.MathUtils.clamp(Number(sizeValue)||1,.65,1.6);breastGroup.scale.set(factor,factor,factor);breastGroup.position.y=THREE.MathUtils.clamp(Number(lift)||0,-.08,.08);breastGroup.position.x=0;for(let i=0;i<breasts.length;i++){const side=i===0?-1:1;breasts[i].position.x=side*breastWidth*.86*THREE.MathUtils.clamp(Number(separation)||1,.65,1.5);const areola=breastGroup.children.find(o=>o.name==="Areola "+(side<0?"L":"R"));const tip=breastGroup.children.find(o=>o.name==="Nipple "+(side<0?"L":"R"));if(areola)areola.position.x=breasts[i].position.x;if(tip)tip.position.x=breasts[i].position.x;} }};
}
