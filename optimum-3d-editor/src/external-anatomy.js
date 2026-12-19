// Interchangeable, medically oriented external-anatomy assembly for the male model.
// The mesh is a schematic 3D component, not a photorealistic or diagnostic model.
function taperedTube(THREE, curve, startRadius, endRadius, tubularSegments=36, radialSegments=24) {
  const frames=curve.computeFrenetFrames(tubularSegments,false);
  const positions=[],indices=[];
  for(let i=0;i<=tubularSegments;i++){
    const t=i/tubularSegments,center=curve.getPointAt(t);
    const anatomicalProfile=1+.055*Math.sin(Math.PI*t)-.035*Math.sin(Math.PI*2*t);
    const radius=THREE.MathUtils.lerp(startRadius,endRadius,t)*anatomicalProfile;
    for(let j=0;j<=radialSegments;j++){
      const angle=j/radialSegments*Math.PI*2;
      const normal=frames.normals[i].clone().multiplyScalar(Math.cos(angle))
        .addScaledVector(frames.binormals[i],Math.sin(angle)).normalize();
      const point=center.clone().addScaledVector(normal,radius);
      positions.push(point.x,point.y,point.z);
      if(i<tubularSegments&&j<radialSegments){
        const a=i*(radialSegments+1)+j,b=a+radialSegments+1;
        indices.push(a,a+1,b,b,a+1,b+1);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geometry.setIndex(indices);geometry.computeVertexNormals();return geometry;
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
  group.position.set(0,.875,.105);
  group.rotation.set(0,0,0);
  const skin=new THREE.MeshPhysicalMaterial({color:0xe0b49a,roughness:.68,metalness:0,clearcoat:.06,clearcoatRoughness:.8,side:THREE.DoubleSide});
  const glansMaterial=new THREE.MeshPhysicalMaterial({color:0xe6bea7,roughness:.62,metalness:0,clearcoat:.08});
  const scrotalMaterial=new THREE.MeshPhysicalMaterial({color:0xc99579,roughness:.78,metalness:0,transparent:false,opacity:1,depthWrite:true});
  const testisMaterial=new THREE.MeshPhysicalMaterial({color:0xd7a88f,roughness:.72,metalness:0});
  const assembly=new THREE.Group();assembly.name="Penis and paired testes · one removable assembly";
  // Length is authored in metres and drives the actual centreline, so
  // all three sizes are genuinely different in the rendered geometry.
  const length=preset.length,radius=preset.radius,drop=preset.drop;
  const forward=Math.sqrt(Math.max(.0001,length*length-drop*drop));
  // The model faces +Z. Resting presets angle down; erect presets angle up.
  // Both follow a curved forward-facing centreline with a true preset length.
  const curve=new THREE.CatmullRomCurve3([
    new THREE.Vector3(0,0,.012),
    new THREE.Vector3(0,drop*.48,forward*.52+.012),
    new THREE.Vector3(0,drop,forward+.012)
  ]);
  const shaft=new THREE.Mesh(taperedTube(THREE,curve,radius*.94,radius*.78,56,32),skin);
  shaft.name="External shaft";shaft.castShadow=true;shaft.receiveShadow=true;assembly.add(shaft);
  const tip=curve.getPointAt(1),tipTangent=curve.getTangentAt(1).normalize();
  const glans=new THREE.Mesh(new THREE.SphereGeometry(1,40,32),glansMaterial);
  glans.name="Glans";glans.position.copy(tip).addScaledVector(tipTangent,radius*.28);
  glans.scale.set(radius*1.22,radius*.96,radius*1.28);
  glans.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),tipTangent);
  glans.castShadow=true;glans.receiveShadow=true;assembly.add(glans);
  const corona=new THREE.Mesh(new THREE.TorusGeometry(radius*.96,radius*.12,16,48),glansMaterial);
  corona.name="Glans corona";corona.position.copy(tip);
  corona.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),tipTangent);
  corona.castShadow=true;assembly.add(corona);
  const base=new THREE.Mesh(new THREE.TorusGeometry(radius*.94,radius*.12,12,40),skin);
  base.name="Root transition";base.position.set(0,0,.012);
  base.quaternion.setFromUnitVectors(new THREE.Vector3(0,0,1),curve.getTangentAt(0).normalize());
  assembly.add(base);
  const scrotum=new THREE.Mesh(new THREE.SphereGeometry(1,48,36),scrotalMaterial);
  scrotum.name="Scrotal envelope";scrotum.position.set(0,-.039,.018);
  scrotum.scale.set(.033,.043,.031);scrotum.castShadow=true;scrotum.receiveShadow=true;assembly.add(scrotum);
  for(const [side,x,z] of [["left",-.020,.034],["right",.020,.042]]){
    const testis=new THREE.Mesh(new THREE.SphereGeometry(1,36,28),testisMaterial);
    testis.name=side+" testis";testis.position.set(x,-.043,z);
    testis.scale.set(.0165,.021,.018);testis.castShadow=true;testis.renderOrder=2;assembly.add(testis);
  }
  assembly.userData={
    componentId:"male-external-anatomy",
    assemblyVersion:1,
    presetId,
    centerlineLength:curve.getLength(),
    presetLength:length,
    state:preset.state,
    size:preset.size,
    contains:["shaft","glans","scrotal-envelope","left-testis","right-testis"],
    interchangeable:true,
    attachmentSocket:{name:"male-pelvic-external-anatomy",position:[0,.875,.105],rotation:[0,0,0]},
    frontPlaneProfile:true,
    note:"Schematic educational geometry; proportions are selectable presets, not clinical measurements."
  };
  group.add(assembly);
  group.userData={componentId:"male-external-anatomy-slot",activePreset:presetId,replaceable:true};
  return assembly;
}
