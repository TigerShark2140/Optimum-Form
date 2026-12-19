// High-detail, medically oriented external-anatomy assemblies for the male model.
// Procedural surface detail is designed for anatomical education and fit review;
// dimensions are illustrative and are not clinical measurement references.
function makeSkinTexture(THREE, baseColor, variation=1) {
  const canvas=document.createElement("canvas");canvas.width=512;canvas.height=512;
  const ctx=canvas.getContext("2d"),image=ctx.createImageData(512,512);
  const base=new THREE.Color(baseColor);
  for(let y=0;y<512;y++)for(let x=0;x<512;x++){
    const i=(y*512+x)*4;
    const broad=Math.sin(x*.021+Math.sin(y*.013)*2.1)*.5+Math.cos(y*.018-x*.009)*.35;
    const fine=Math.sin(x*1.73+y*.91)*.5+Math.cos(y*2.17-x*1.31)*.5;
    const pores=Math.sin(x*7.1+Math.cos(y*4.7))*Math.cos(y*6.3+x*3.9);
    const n=(broad*.022+fine*.012+pores*.006)*variation;
    image.data[i]=Math.max(0,Math.min(255,Math.round((base.r+n)*255)));
    image.data[i+1]=Math.max(0,Math.min(255,Math.round((base.g+n*.78)*255)));
    image.data[i+2]=Math.max(0,Math.min(255,Math.round((base.b+n*.62)*255)));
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
    skin:makeSkinTexture(THREE,0xd5a187,1),
    glans:makeSkinTexture(THREE,0xc98278,1.15)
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
function buildGlansGeometry(THREE,radius,length,radialSegments=64,axialSegments=36){
  const positions=[],uvs=[],indices=[];
  for(let i=0;i<=axialSegments;i++){
    const t=i/axialSegments;
    const dome=Math.pow(Math.max(0,Math.sin(Math.PI*Math.pow(t,.82))),.58);
    const shoulder=.84+.18*Math.exp(-Math.pow((t-.34)/.2,2));
    const ringRadius=radius*dome*shoulder;
    for(let j=0;j<=radialSegments;j++){
      const a=j/radialSegments*Math.PI*2;
      const r=ringRadius*(1+.018*Math.cos(2*a));
      positions.push(Math.cos(a)*r,Math.sin(a)*r,(t-.5)*length);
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
  const geometry=new THREE.SphereGeometry(1,96,72),p=geometry.getAttribute("position");
  for(let i=0;i<p.count;i++){
    const x=p.getX(i),y=p.getY(i),z=p.getZ(i);
    const latitude=Math.asin(THREE.MathUtils.clamp(y,-1,1));
    const fold=1+.018*Math.sin(latitude*34+Math.atan2(z,x)*2)*Math.pow(Math.abs(Math.cos(latitude)),1.4);
    p.setXYZ(i,x*fold,y*fold,z*fold);
  }
  p.needsUpdate=true;geometry.computeVertexNormals();return geometry;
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
  const {skin:skinTexture,glans:glansTexture}=getSkinTextures(THREE);
  const skin=new THREE.MeshPhysicalMaterial({
    color:0xffffff,map:skinTexture,roughness:.72,roughnessMap:skinTexture,
    bumpMap:skinTexture,bumpScale:.00022,metalness:0,clearcoat:.025,
    clearcoatRoughness:.82,side:THREE.DoubleSide
  });
  const glansMaterial=new THREE.MeshPhysicalMaterial({
    color:0xffffff,map:glansTexture,roughness:.58,roughnessMap:glansTexture,
    bumpMap:glansTexture,bumpScale:.00012,metalness:0,clearcoat:.11,
    clearcoatRoughness:.48,side:THREE.DoubleSide
  });
  const scrotalMaterial=new THREE.MeshPhysicalMaterial({
    color:0xc28e77,map:skinTexture,roughness:.8,bumpMap:skinTexture,
    bumpScale:.00028,metalness:0,side:THREE.DoubleSide
  });
  const testisMaterial=new THREE.MeshPhysicalMaterial({color:0xd2a28d,roughness:.66,metalness:0});
  const assembly=new THREE.Group();assembly.name="Male external anatomy · interchangeable assembly";
  const length=preset.length,radius=preset.radius,drop=preset.drop;
  const forward=Math.sqrt(Math.max(.0001,length*length-drop*drop));
  const curve=new THREE.CatmullRomCurve3([
    new THREE.Vector3(0,0,.012),
    new THREE.Vector3(0,drop*.34,forward*.28+.012),
    new THREE.Vector3(0,drop*.78,forward*.72+.012),
    new THREE.Vector3(0,drop,forward+.012)
  ]);
  const shaft=new THREE.Mesh(buildShaftGeometry(THREE,curve,radius*.98,radius*.78),skin);
  shaft.name="External shaft";shaft.castShadow=true;shaft.receiveShadow=true;assembly.add(shaft);
  const tip=curve.getPointAt(1),tipTangent=curve.getTangentAt(1).normalize();
  const glansLength=radius*2.45;
  const glans=new THREE.Mesh(buildGlansGeometry(THREE,radius*1.22,glansLength),glansMaterial);
  glans.name="Glans · distinct natural coloration";
  glans.position.copy(tip).addScaledVector(tipTangent,glansLength*.42);
  glans.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),tipTangent);
  glans.castShadow=true;glans.receiveShadow=true;assembly.add(glans);
  const corona=new THREE.Mesh(new THREE.TorusGeometry(radius*1.04,radius*.105,24,96),glansMaterial);
  corona.name="Glans corona";corona.position.copy(tip).addScaledVector(tipTangent,radius*.12);
  corona.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),tipTangent);
  corona.castShadow=true;assembly.add(corona);
  const rootTransition=new THREE.Mesh(new THREE.TorusGeometry(radius*.92,radius*.11,20,72),skin);
  rootTransition.name="Root transition";rootTransition.position.set(0,0,.012);
  rootTransition.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),curve.getTangentAt(0).normalize());
  assembly.add(rootTransition);
  const scrotum=new THREE.Mesh(makeScrotalGeometry(THREE),scrotalMaterial);
  scrotum.name="Scrotal envelope";scrotum.position.set(0,-.039,.018);
  scrotum.scale.set(.034,.044,.032);scrotum.castShadow=true;scrotum.receiveShadow=true;assembly.add(scrotum);
  for(const [side,x,z] of [["left",-.020,.034],["right",.020,.042]]){
    const testis=new THREE.Mesh(new THREE.SphereGeometry(1,56,40),testisMaterial);
    testis.name=side+" testis";testis.position.set(x,-.043,z);
    testis.scale.set(.0165,.021,.018);testis.castShadow=true;testis.receiveShadow=true;assembly.add(testis);
    const epididymisCurve=new THREE.CatmullRomCurve3([
      new THREE.Vector3(x+.009,-.031,z+.002),
      new THREE.Vector3(x+.014,-.043,z+.008),
      new THREE.Vector3(x+.008,-.055,z+.002)
    ]);
    const epididymis=new THREE.Mesh(new THREE.TubeGeometry(epididymisCurve,24,.0022,10,false),
      new THREE.MeshStandardMaterial({color:0xb98770,roughness:.76}));
    epididymis.name=side+" epididymis detail";assembly.add(epididymis);
  }
  assembly.userData={
    componentId:"male-external-anatomy",assemblyVersion:2,presetId,
    centerlineLength:curve.getLength(),presetLength:length,state:preset.state,size:preset.size,
    contains:["shaft","glans","scrotal-envelope","left-testis","right-testis"],
    interchangeable:true,
    attachmentSocket:{name:"male-pelvic-external-anatomy",position:[0,.875,.105],rotation:[0,0,0]},
    frontPlaneProfile:true,
    note:"High-detail procedural educational model with distinct glans coloration; dimensions are illustrative, not clinical measurements."
  };
  group.add(assembly);
  group.userData={componentId:"male-external-anatomy-slot",activePreset:presetId,replaceable:true};
  return assembly;
}
