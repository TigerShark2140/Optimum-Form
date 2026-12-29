// High-detail, medically oriented external-anatomy assemblies for the male model.
// Procedural surface detail is designed for anatomical education and fit review;
// dimensions are illustrative and are not clinical measurement references.
// Deterministic multi-scale skin maps: colour mottling, micro-pores and
// independent roughness/bump response. All maps are generated locally so the
// editor stays offline-first and does not depend on remote texture services.
function makeSkinMaps(THREE, baseColor, variation=1, tone="skin") {
  const size=1024, canvas=document.createElement("canvas");
  canvas.width=size;canvas.height=size;
  const ctx=canvas.getContext("2d"),image=ctx.createImageData(size,size);
  const base=new THREE.Color(baseColor).convertLinearToSRGB();
  const hash=(x,y)=>{
    let n=(Math.imul(x|0,374761393)+Math.imul(y|0,668265263))|0;
    n=Math.imul(n^(n>>>13),1274126177);n^=n>>>16;
    return (n>>>0)/4294967295*2-1;
  };
  const fade=t=>t*t*(3-2*t);
  const noise=(x,y,scale)=>{
    const gx=x/scale,gy=y/scale,ix=Math.floor(gx),iy=Math.floor(gy),tx=fade(gx-ix),ty=fade(gy-iy);
    const a=hash(ix,iy),b=hash(ix+1,iy),c=hash(ix,iy+1),d=hash(ix+1,iy+1);
    return (a+(b-a)*tx)*(1-ty)+(c+(d-c)*tx)*ty;
  };
  const roughCanvas=document.createElement("canvas"),bumpCanvas=document.createElement("canvas");
  roughCanvas.width=roughCanvas.height=bumpCanvas.width=bumpCanvas.height=size;
  const roughCtx=roughCanvas.getContext("2d"),bumpCtx=bumpCanvas.getContext("2d");
  const rough=roughCtx.createImageData(size,size),bump=bumpCtx.createImageData(size,size);
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
    const i=(y*size+x)*4;
    const broad=noise(x,y,220),medium=noise(x,y,63),fine=noise(x,y,13),micro=noise(x,y,2.1);
    const pores=noise(x+913,y-271,1.35),poreClusters=noise(x+137,y-701,5.2);
    const mottling=(broad*.034+medium*.024+fine*.015+micro*.007)*variation;
    const warm=(noise(x+37,y-19,67)*.018+noise(x-291,y+83,19)*.006)*variation;
    const pigment=(noise(x-83,y+149,29)*.012+poreClusters*.004)*variation;
    const r=Math.max(0,Math.min(255,Math.round((base.r+mottling+warm)*255)));
    const g=Math.max(0,Math.min(255,Math.round((base.g+mottling*.78+warm*.42+pigment)*255)));
    const b=Math.max(0,Math.min(255,Math.round((base.b+mottling*.58+warm*.24+pigment*.35)*255)));
    image.data[i]=r;image.data[i+1]=g;image.data[i+2]=b;image.data[i+3]=255;
    const pore=Math.max(0,Math.min(255,Math.round(218+pores*19+fine*8+poreClusters*5)));
    rough.data[i]=rough.data[i+1]=rough.data[i+2]=tone==="glans"?Math.round(pore*.88):pore;
    rough.data[i+3]=255;
    const relief=Math.max(0,Math.min(255,Math.round(204+pores*34+fine*15+micro*10+poreClusters*7)));
    bump.data[i]=bump.data[i+1]=bump.data[i+2]=relief;bump.data[i+3]=255;
  }
  ctx.putImageData(image,0,0);roughCtx.putImageData(rough,0,0);bumpCtx.putImageData(bump,0,0);
  const make=(source,colorSpace)=>{
    const texture=new THREE.CanvasTexture(source);texture.colorSpace=colorSpace;
    texture.wrapS=THREE.RepeatWrapping;texture.wrapT=THREE.RepeatWrapping;
    texture.anisotropy=8;texture.generateMipmaps=true;
    texture.minFilter=THREE.LinearMipmapLinearFilter;texture.magFilter=THREE.LinearFilter;
    return texture;
  };
  return {
    color:make(canvas,THREE.SRGBColorSpace),
    roughness:make(roughCanvas,THREE.NoColorSpace),
    bump:make(bumpCanvas,THREE.NoColorSpace)
  };
}
let cachedSkinTextures=null;
function getSkinTextures(THREE){
  if(!cachedSkinTextures)cachedSkinTextures={
    skin:makeSkinMaps(THREE,0xe3b9a3,1,"skin"),
    glans:makeSkinMaps(THREE,0xc98278,1.12,"glans"),
    scrotal:makeSkinMaps(THREE,0xd7a895,.9,"scrotal")
  };
  return cachedSkinTextures;
}
function disposeGroup(group){
  for(const child of [...group.children]){
    child.traverse?.(object=>{
      if(object.geometry)object.geometry.dispose();
      if(Array.isArray(object.material))object.material.forEach(material=>material.dispose());
      else object.material?.dispose();
    });
    group.remove(child);
  }
}
function buildShaftGeometry(THREE,curve,startRadius,endRadius,tubularSegments=112,radialSegments=64){
  const frames=curve.computeFrenetFrames(tubularSegments,false),positions=[],uvs=[],indices=[];
  for(let i=0;i<=tubularSegments;i++){
    const t=i/tubularSegments,center=curve.getPointAt(t);
    // A gentle proximal fullness, smooth mid-shaft taper and rounded distal transition.
    const proximal=1+.12*Math.exp(-Math.pow(t/.16,2));
    const distal=1-.055*Math.pow(t,2);
    const subtleContour=1+.018*Math.sin(t*Math.PI*3.8)*Math.sin(Math.PI*t)+.007*Math.sin(t*Math.PI*8)*Math.sin(Math.PI*t);
    const radius=THREE.MathUtils.lerp(startRadius,endRadius,t)*proximal*distal*subtleContour;
    for(let j=0;j<=radialSegments;j++){
      const angle=j/radialSegments*Math.PI*2;
      const radial=frames.normals[i].clone().multiplyScalar(Math.cos(angle))
        .addScaledVector(frames.binormals[i],Math.sin(angle)).normalize();
      const slightOval=1+.035*Math.cos(angle*2);
      const point=center.clone().addScaledVector(radial,radius*slightOval);
      positions.push(point.x,point.y,point.z);uvs.push(j/radialSegments,t);
      if(i<tubularSegments&&j<radialSegments){
        const a=i*(radialSegments+1)+j,b=a+radialSegments+1;
        indices.push(a,a+1,b,b,a+1,b+1);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
}
function buildGlansGeometry(THREE,radius,length,radialSegments=112,axialSegments=96){
  const positions=[],uvs=[],indices=[];
  const smooth=(a,b,x)=>{const t=THREE.MathUtils.clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
  const radiusAt=t=>{
    // Keep the root close to the shaft diameter, build a broad glans body,
    // then form a soft corona ridge and a genuinely rounded terminal dome.
    // The previous profile began oversized and ended as a blunt open disk.
    const base=.78+.14*smooth(0,.34,t);
    const corona=.15*Math.exp(-Math.pow((t-.70)/.105,2))
      -.018*Math.exp(-Math.pow((t-.56)/.055,2));
    const terminal=1-smooth(.80,1,t);
    return Math.max(.0001,(base+corona)*terminal);
  };
  for(let i=0;i<=axialSegments;i++){
    const t=i/axialSegments,ringRadius=radius*radiusAt(t);
    for(let j=0;j<=radialSegments;j++){
      const a=j/radialSegments*Math.PI*2;
      const asymmetry=1+.009*Math.cos(a-.7)+.0035*Math.sin(a*3+t*2.1);
      const r=ringRadius*asymmetry;
      positions.push(Math.cos(a)*r,Math.sin(a)*r*.985,t*length);
      uvs.push(j/radialSegments,t);
      if(i<axialSegments&&j<radialSegments){
        const p=i*(radialSegments+1)+j,q=p+radialSegments+1;
        indices.push(p,p+1,q,p+1,q+1,q);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute("uv",new THREE.Float32BufferAttribute(uvs,2));
  geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
}
function makeScrotalGeometry(THREE){
  const geometry=new THREE.SphereGeometry(1,160,112),p=geometry.getAttribute("position");
  const smooth=(a,b,x)=>{const t=THREE.MathUtils.clamp((x-a)/(b-a),0,1);return t*t*(3-2*t);};
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i),longitude=Math.atan2(z,x);
    const latitude=Math.asin(THREE.MathUtils.clamp(y,-1,1));
    const upperTaper=1-.42*smooth(-.02,.94,y),lowerTaper=1-.18*smooth(-1,-.72,-y);
    const lobeLeft=Math.exp(-Math.pow((x+.47)/.28,2)-Math.pow((y+.20)/.52,2));
    const lobeRight=Math.exp(-Math.pow((x-.47)/.28,2)-Math.pow((y+.16)/.52,2));
    const pairedFullness=1+.40*lobeLeft+.42*lobeRight;
    const medianCleft=1-.42*Math.exp(-Math.pow(x/.115,2))*Math.pow(Math.max(.08,1-y*y),.55);
    const foldA=Math.sin(latitude*37+longitude*2.4+Math.sin(longitude*5)*.7);const foldB=Math.sin(latitude*71-longitude*3.1+Math.sin(longitude*7)*.45);const irregularWrinkle=foldA*.65+foldB*.35;
    const surfaceFolds=1+.0032*irregularWrinkle*Math.pow(Math.abs(Math.cos(latitude)),1.15);
    const asymmetry=1+.012*Math.sin(longitude*2+latitude*1.4);
    const fullness=upperTaper*lowerTaper*pairedFullness*medianCleft*surfaceFolds*asymmetry;
    p.setXYZ(i,x*fullness,y*fullness,z*fullness);
  }
  p.needsUpdate=true;geometry.computeVertexNormals();return geometry;
}
function makePairedTestesGeometry(THREE){
  // One indexed mesh contains two individually shaped testes, positioned
  // inside the scrotal envelope so the assembly remains a single removable part.
  const positions=[],indices=[];
  for(const side of [-1,1]){
    const geometry=new THREE.SphereGeometry(1,56,40);
    const transform=new THREE.Matrix4().compose(
      new THREE.Vector3(side*(side<0?.0111:.0117),-.041+side*.00045,.018),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(0,0,side*.035)),
      new THREE.Vector3(side<0?.0107:.0102,side<0?.0152:.0158,side<0?.0114:.0118)
    );
    geometry.applyMatrix4(transform);
    const position=geometry.getAttribute("position"),index=geometry.getIndex(),offset=positions.length/3;
    for(let i=0;i<position.count;i++)positions.push(position.getX(i),position.getY(i),position.getZ(i));
    for(let i=0;i<index.count;i++)indices.push(index.getX(i)+offset);
    geometry.dispose();
  }
  const combined=new THREE.BufferGeometry();
  combined.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  combined.setIndex(indices);combined.computeVertexNormals();combined.computeBoundingBox();
  return combined;
}

const PRESETS={
  "rest-small":{state:"Resting",size:"Small",length:.074,radius:.0105,drop:-.030},
  "rest-medium":{state:"Resting",size:"Medium",length:.096,radius:.0130,drop:-.040},
  "rest-large":{state:"Resting",size:"Large",length:.119,radius:.0150,drop:-.050},
  "erect-small":{state:"Erect",size:"Small",length:.121,radius:.0120,drop:.045},
  "erect-medium":{state:"Erect",size:"Medium",length:.157,radius:.0145,drop:.060},
  "erect-large":{state:"Erect",size:"Large",length:.193,radius:.0170,drop:.075}
};
export const externalAnatomyPresets=Object.freeze(Object.entries(PRESETS).map(([id,value])=>({id,...value})));
const ORIGINAL_VARIANTS=[
  {width:.72,length:.72,depth:.78,shape:.92},
  {width:.82,length:.88,depth:.86,shape:.82},
  {width:1,length:1,depth:1,shape:1},
  {width:1.20,length:1.02,depth:1.12,shape:1.08},
  {width:1.12,length:1.20,depth:1.14,shape:1.16},
  {width:1.28,length:1.30,depth:1.22,shape:1.18}
];
function buildOriginalAppearanceAnatomy(THREE,group,presetId){
  const index=presetId==="legacy-1"?2:Number(presetId.replace("original-",""))-1;
  const variant=ORIGINAL_VARIANTS[Math.max(0,Math.min(5,index))];
  // Recreate the six original Naked Skin appearance silhouettes using the
  // original base, shaft and glans ellipsoids and their six proportion sets.
  const material=new THREE.MeshPhysicalMaterial({color:0xe0b49a,roughness:.78,metalness:0,side:THREE.DoubleSide});
  const h=1.8,w=.45,depth=.28;
  const make=(name,position,scale,segments=20)=>{
    const mesh=new THREE.Mesh(new THREE.SphereGeometry(1,segments,Math.max(12,Math.floor(segments*.7))),material);
    mesh.name=name;mesh.position.set(...position);mesh.scale.set(...scale);mesh.castShadow=true;mesh.receiveShadow=true;group.add(mesh);
  };
  make("Original base",[0,-.087,.012],[w*.030*variant.width,h*.023*variant.shape,depth*.020*variant.depth]);
  make("Original shaft",[0,-.056,.012],[w*.014*variant.width,h*.041*variant.length,depth*.014*variant.depth]);
  make("Original glans",[0,-.015,.012],[w*.015*variant.width,h*.012*variant.length,depth*.015*variant.depth],18);
  group.name=presetId==="legacy-1"?"Legacy 1 · integrated skin anatomy":"Original Naked Skin anatomy · legacy silhouette";
  group.userData={componentId:"male-external-anatomy",assemblyVersion:1,presetId,source:presetId==="legacy-1"?"Original Model Studio skin-layer appearance geometry":"Original Naked Skin appearance geometry",interchangeable:presetId!=="legacy-1",legacyOriginal:true,integratedSkinLayer:presetId==="legacy-1"};
  return group;
}

export function buildExternalAnatomy(THREE,group,presetId="rest-medium"){
  if(presetId==="legacy-1"||presetId.startsWith("original-")){disposeGroup(group);group.position.set(0,.875,.105);group.rotation.set(0,0,0);return buildOriginalAppearanceAnatomy(THREE,group,presetId);}
  const preset=PRESETS[presetId]||PRESETS["rest-medium"];
  disposeGroup(group);
  group.name="Interchangeable male external-anatomy assembly";
  group.position.set(0,.875,.105);group.rotation.set(0,0,0);
  const {skin:skinMaps,glans:glansMaps,scrotal:scrotalMaps}=getSkinTextures(THREE);
  const skin=new THREE.MeshPhysicalMaterial({
    color:0xffffff,map:skinMaps.color,roughness:.7,roughnessMap:skinMaps.roughness,
    bumpMap:skinMaps.bump,bumpScale:.00034,metalness:0,clearcoat:.025,
    clearcoatRoughness:.82,sheen:.12,sheenColor:0xc98278,sheenRoughness:.92,side:THREE.DoubleSide
  });
  const glansMaterial=new THREE.MeshPhysicalMaterial({
    color:0xffffff,map:glansMaps.color,roughness:.62,roughnessMap:glansMaps.roughness,
    bumpMap:glansMaps.bump,bumpScale:.00027,metalness:0,clearcoat:.045,
    clearcoatRoughness:.72,sheen:.18,sheenColor:0xd98f87,sheenRoughness:.88,side:THREE.DoubleSide
  });
  const scrotalMaterial=new THREE.MeshPhysicalMaterial({
    color:0xffffff,map:scrotalMaps.color,roughness:.78,roughnessMap:scrotalMaps.roughness,
    bumpMap:scrotalMaps.bump,bumpScale:.00038,metalness:0,sheen:.18,sheenColor:0xc98f7e,sheenRoughness:.95,side:THREE.DoubleSide
  });
  const assembly=new THREE.Group();assembly.name="Male external anatomy · interchangeable assembly";
  const length=preset.length,radius=preset.radius,drop=preset.drop;
  // The selected real-world length includes the glans, not just the shaft.
  // Scale the curved shaft path to the remaining length so the six presets
  // do not silently grow longer when the glans is attached.
  const glansLength=radius*3.15,shaftLength=Math.max(.025,length-glansLength);
  const forward=Math.sqrt(Math.max(.0001,shaftLength*shaftLength-drop*drop));
  const basePoint=new THREE.Vector3(0,0,.012);
  const rawPoints=[
    basePoint.clone(),
    new THREE.Vector3(radius*.24,drop*.34,forward*.28+.012),
    new THREE.Vector3(radius*.18,drop*.78,forward*.72+.012),
    new THREE.Vector3(0,drop,forward+.012)
  ];
  const rawCurve=new THREE.CatmullRomCurve3(rawPoints),curveScale=shaftLength/rawCurve.getLength();
  const curve=new THREE.CatmullRomCurve3(rawPoints.map(point=>basePoint.clone().add(point.clone().sub(basePoint).multiplyScalar(curveScale))));
  const shaft=new THREE.Mesh(buildShaftGeometry(THREE,curve,radius*1.16,radius*.82),skin);
  shaft.name="External shaft";shaft.castShadow=true;shaft.receiveShadow=true;assembly.add(shaft);
  const tip=curve.getPointAt(1),tipTangent=curve.getTangentAt(1).normalize();
  const glans=new THREE.Mesh(buildGlansGeometry(THREE,radius*1.05,glansLength),glansMaterial);
  glans.name="Glans · distinct natural coloration";glans.userData.surfaceDetail="penis-head";
  glans.position.copy(tip);
  glans.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),tipTangent);
  const meatusMaterial=new THREE.MeshPhysicalMaterial({color:0x965c58,roughness:.88,metalness:0,clearcoat:0});
  const meatus=new THREE.Mesh(new THREE.CircleGeometry(radius*.126,32),meatusMaterial);
  meatus.name="External urethral meatus";meatus.position.set(0,0,glansLength+.00002);meatus.scale.y=.62;glans.add(meatus);
  glans.castShadow=true;glans.receiveShadow=true;assembly.add(glans);
  // The corona is sculpted into the continuous glans surface profile.
  const scrotum=new THREE.Mesh(makeScrotalGeometry(THREE),scrotalMaterial);
  scrotum.name="Scrotal envelope";scrotum.position.set(0,-.039,.018);
  scrotum.scale.set(.038,.052,.035);scrotum.castShadow=true;scrotum.receiveShadow=true;assembly.add(scrotum);
  const raphePoints=[];
  for(let i=0;i<=24;i++){
    const t=i/24,y=-.074+t*.069,normalized=(y+.039)/.044;
    const radial=Math.sqrt(Math.max(.015,1-normalized*normalized)),midline=1-.145*Math.pow(Math.max(0,1-normalized*normalized),.65);
    const z=.018+.032*radial*midline+.00012;
    raphePoints.push(new THREE.Vector3(.00018*Math.sin(t*Math.PI*2),y,z));
  }
  const rapheMaterial=new THREE.MeshPhysicalMaterial({color:0xc29486,roughness:.94,metalness:0,clearcoat:0});
  const raphe=new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(raphePoints),48,.00019,5,false),rapheMaterial);
  raphe.name="Subtle scrotal median raphe";raphe.castShadow=false;assembly.add(raphe);
  const testesMaterial=new THREE.MeshPhysicalMaterial({color:0xd6a58f,roughness:.76,metalness:0,clearcoat:.015});
  const testes=new THREE.Mesh(makePairedTestesGeometry(THREE),testesMaterial);
  testes.name="Paired testes · contained within scrotal envelope";testes.castShadow=true;testes.receiveShadow=true;assembly.add(testes);
  assembly.userData={
    componentId:"male-external-anatomy",assemblyVersion:5,presetId,
    centerlineLength:curve.getLength()+glansLength,presetLength:length,state:preset.state,size:preset.size,
    contains:["shaft","glans","corona","scrotal-envelope","paired-testes"],
    shaftColor:"skin-matched",glansColor:"distinct muted rose tone",scrotalColor:"slightly deeper natural skin tone",
    interchangeable:true,
    attachmentSocket:{name:"male-pelvic-external-anatomy",position:[0,.875,.105],rotation:[0,0,0]},
    frontPlaneProfile:true,
    note:"High-detail procedural educational model with a distinct glans tone and paired testes inside the scrotal envelope; dimensions are illustrative, not clinical measurements."
  };
  group.add(assembly);
  group.userData={componentId:"male-external-anatomy-slot",activePreset:presetId,replaceable:true};
  return assembly;
}
