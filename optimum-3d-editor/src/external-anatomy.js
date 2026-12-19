// High-detail, medically oriented external-anatomy assemblies for the male model.
// Procedural surface detail is designed for anatomical education and fit review;
// dimensions are illustrative and are not clinical measurement references.
function makeSkinTexture(THREE, baseColor, variation=1) {
  const canvas=document.createElement("canvas");canvas.width=512;canvas.height=512;
  const ctx=canvas.getContext("2d"),image=ctx.createImageData(512,512);
  const base=new THREE.Color(baseColor).convertLinearToSRGB();
  const hash=(x,y)=>{
    let n=(Math.imul(x|0,374761393)+Math.imul(y|0,668265263))|0;
    n=Math.imul(n^(n>>>13),1274126177);n^=n>>>16;
    return (n>>>0)/4294967295*2-1;
  };
  const fade=t=>t*t*(3-2*t);
  const valueNoise=(x,y,scale)=>{
    const gx=x/scale,gy=y/scale,ix=Math.floor(gx),iy=Math.floor(gy),tx=fade(gx-ix),ty=fade(gy-iy);
    const a=hash(ix,iy),b=hash(ix+1,iy),c=hash(ix,iy+1),d=hash(ix+1,iy+1);
    const top=a+(b-a)*tx,bottom=c+(d-c)*tx;
    return top+(bottom-top)*ty;
  };
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){
    const i=(y*512+x)*4;
    // Non-periodic, multi-scale value noise avoids the artificial ring bands
    // produced by repeating sine waves on the glans and scrotal surfaces.
    const broad=valueNoise(x,y,88)*.018;
    const medium=valueNoise(x,y,23)*.012;
    const fine=valueNoise(x,y,5.5)*.006;
    const pores=valueNoise(x,y,1.6)*.003;
    const n=(broad+medium+fine+pores)*variation;
    const warm=valueNoise(x+37,y-19,41)*.004*variation;
    image.data[i]=Math.max(0,Math.min(255,Math.round((base.r+n+warm)*255)));
    image.data[i+1]=Math.max(0,Math.min(255,Math.round((base.g+n*.76+warm*.42)*255)));
    image.data[i+2]=Math.max(0,Math.min(255,Math.round((base.b+n*.58+warm*.24)*255)));
    image.data[i+3]=255;
  }
  ctx.putImageData(image,0,0);
  const texture=new THREE.CanvasTexture(canvas);
  texture.colorSpace=THREE.SRGBColorSpace;
  texture.wrapS=THREE.RepeatWrapping;texture.wrapT=THREE.RepeatWrapping;
  texture.anisotropy=8;
  return texture;
}
let cachedSkinTextures=null;
function getSkinTextures(THREE){
  if(!cachedSkinTextures)cachedSkinTextures={
    skin:makeSkinTexture(THREE,0xe3b9a3,1),
    glans:makeSkinTexture(THREE,0xc98278,1.15),
    scrotal:makeSkinTexture(THREE,0xd7a895,.82)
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
    const subtleContour=1+.012*Math.sin(t*Math.PI*5)*Math.sin(Math.PI*t);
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
function buildGlansGeometry(THREE,radius,length,radialSegments=72,axialSegments=64){
  const positions=[],uvs=[],indices=[];
  const profile=[[0,.78],[.08,.94],[.22,1.08],[.4,1.16],[.58,1.1],[.73,.92],[.86,.66],[.94,.4],[.98,.18],[1,.12]];
  const slopeAt=index=>{
    if(index===0)return (profile[1][1]-profile[0][1])/(profile[1][0]-profile[0][0]);
    if(index===profile.length-1)return (profile[index][1]-profile[index-1][1])/(profile[index][0]-profile[index-1][0]);
    return (profile[index+1][1]-profile[index-1][1])/(profile[index+1][0]-profile[index-1][0]);
  };
  const radiusAt=t=>{
    let index=0;while(index<profile.length-2&&t>profile[index+1][0])index++;
    const [t0,r0]=profile[index],[t1,r1]=profile[index+1],span=t1-t0,u=THREE.MathUtils.clamp((t-t0)/span,0,1);
    const u2=u*u,u3=u2*u;
    const h00=2*u3-3*u2+1,h10=u3-2*u2+u,h01=-2*u3+3*u2,h11=u3-u2;
    return Math.max(0,h00*r0+h10*span*slopeAt(index)+h01*r1+h11*span*slopeAt(index+1));
  };
  for(let i=0;i<=axialSegments;i++){
    const t=i/axialSegments,ringRadius=radius*radiusAt(t);
    for(let j=0;j<=radialSegments;j++){
      const a=j/radialSegments*Math.PI*2;
      const r=ringRadius*(1+.012*Math.cos(2*a));
      positions.push(Math.cos(a)*r,Math.sin(a)*r,t*length);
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
  const geometry=new THREE.SphereGeometry(1,112,80),p=geometry.getAttribute("position");
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const latitude=Math.asin(THREE.MathUtils.clamp(y,-1,1));
    const lobes=1+.095*Math.exp(-Math.pow((Math.abs(x)-.43)/.23,2))*Math.pow(Math.max(.1,1-y*.35),1.2);
    const midline=1-.145*Math.exp(-Math.pow(x/.19,2))*Math.pow(Math.max(0,1-y*y),.65);
    const fineFold=1+.0008*Math.sin(latitude*22+Math.atan2(z,x)*2)*Math.pow(Math.abs(Math.cos(latitude)),1.4);
    p.setXYZ(i,x*lobes*midline*fineFold,y*lobes*fineFold,z*lobes*midline*fineFold);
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
      new THREE.Vector3(side*.0115,-.041,.018),
      new THREE.Quaternion(),
      new THREE.Vector3(.0105,.0155,.0115)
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
  "erect-small":{state:"Erect",size:"Small",length:.121,radius:.0120,drop:.070},
  "erect-medium":{state:"Erect",size:"Medium",length:.157,radius:.0145,drop:.100},
  "erect-large":{state:"Erect",size:"Large",length:.193,radius:.0170,drop:.130}
};
export const externalAnatomyPresets=Object.freeze(Object.entries(PRESETS).map(([id,value])=>({id,...value})));
export function buildExternalAnatomy(THREE,group,presetId="rest-medium"){
  const preset=PRESETS[presetId]||PRESETS["rest-medium"];
  disposeGroup(group);
  group.name="Interchangeable male external-anatomy assembly";
  group.position.set(0,.875,.105);group.rotation.set(0,0,0);
  const {skin:skinTexture,glans:glansTexture,scrotal:scrotalTexture}=getSkinTextures(THREE);
  const skin=new THREE.MeshPhysicalMaterial({
    color:0xffffff,map:skinTexture,roughness:.72,roughnessMap:skinTexture,
    bumpMap:skinTexture,bumpScale:.00008,metalness:0,clearcoat:.025,
    clearcoatRoughness:.82,side:THREE.DoubleSide
  });
  const glansMaterial=new THREE.MeshPhysicalMaterial({
    color:0xffffff,map:glansTexture,roughness:.58,roughnessMap:glansTexture,
    bumpMap:glansTexture,bumpScale:.00012,metalness:0,clearcoat:.11,
    clearcoatRoughness:.48,side:THREE.DoubleSide
  });
  const scrotalMaterial=new THREE.MeshPhysicalMaterial({
    color:0xffffff,map:scrotalTexture,roughness:.82,roughnessMap:scrotalTexture,
    bumpMap:scrotalTexture,bumpScale:.00006,metalness:0,side:THREE.DoubleSide
  });
  const assembly=new THREE.Group();assembly.name="Male external anatomy · interchangeable assembly";
  const length=preset.length,radius=preset.radius,drop=preset.drop;
  // The selected real-world length includes the glans, not just the shaft.
  // Scale the curved shaft path to the remaining length so the six presets
  // do not silently grow longer when the glans is attached.
  const glansLength=radius*2.55,shaftLength=Math.max(.025,length-glansLength);
  const forward=Math.sqrt(Math.max(.0001,shaftLength*shaftLength-drop*drop));
  const basePoint=new THREE.Vector3(0,0,.012);
  const rawPoints=[
    basePoint.clone(),
    new THREE.Vector3(radius*.12,drop*.34,forward*.28+.012),
    new THREE.Vector3(radius*.07,drop*.78,forward*.72+.012),
    new THREE.Vector3(0,drop,forward+.012)
  ];
  const rawCurve=new THREE.CatmullRomCurve3(rawPoints),curveScale=shaftLength/rawCurve.getLength();
  const curve=new THREE.CatmullRomCurve3(rawPoints.map(point=>basePoint.clone().add(point.clone().sub(basePoint).multiplyScalar(curveScale))));
  const shaft=new THREE.Mesh(buildShaftGeometry(THREE,curve,radius*1.08,radius*.82),skin);
  shaft.name="External shaft";shaft.castShadow=true;shaft.receiveShadow=true;assembly.add(shaft);
  const tip=curve.getPointAt(1),tipTangent=curve.getTangentAt(1).normalize();
  const glans=new THREE.Mesh(buildGlansGeometry(THREE,radius*1.05,glansLength),glansMaterial);
  glans.name="Glans · distinct natural coloration";
  glans.position.copy(tip);
  glans.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),tipTangent);
  const meatusMaterial=new THREE.MeshPhysicalMaterial({color:0x965c58,roughness:.88,metalness:0,clearcoat:0});
  const meatus=new THREE.Mesh(new THREE.CircleGeometry(radius*.126,32),meatusMaterial);
  meatus.name="External urethral meatus";meatus.position.set(0,0,glansLength+.00002);meatus.scale.y=.62;glans.add(meatus);
  glans.castShadow=true;glans.receiveShadow=true;assembly.add(glans);
  const corona=new THREE.Mesh(new THREE.TorusGeometry(radius*.9,radius*.06,24,96),glansMaterial);
  corona.name="Glans corona";corona.position.copy(tip).addScaledVector(tipTangent,glansLength*.11);
  corona.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),tipTangent);
  corona.castShadow=true;assembly.add(corona);
  const scrotum=new THREE.Mesh(makeScrotalGeometry(THREE),scrotalMaterial);
  scrotum.name="Scrotal envelope";scrotum.position.set(0,-.039,.018);
  scrotum.scale.set(.034,.044,.032);scrotum.castShadow=true;scrotum.receiveShadow=true;assembly.add(scrotum);
  const testesMaterial=new THREE.MeshPhysicalMaterial({color:0xd6a58f,roughness:.76,metalness:0,clearcoat:.015});
  const testes=new THREE.Mesh(makePairedTestesGeometry(THREE),testesMaterial);
  testes.name="Paired testes · contained within scrotal envelope";testes.castShadow=true;testes.receiveShadow=true;assembly.add(testes);
  assembly.userData={
    componentId:"male-external-anatomy",assemblyVersion:4,presetId,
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
