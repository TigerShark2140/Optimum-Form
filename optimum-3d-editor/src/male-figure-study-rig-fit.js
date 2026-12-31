// Bring the unrigged Male Figure Study's outstretched arms into the approved
// Male rig's neutral arm pose before spatial skin-weight transfer. The source
// asset is a T-pose; the master skin is an A-pose. This is a geometry-only
// rest-pose fit, not a relaxation of the rig-distance safety limit.
const smoothstep=(edge0,edge1,value)=>{
 const t=Math.max(0,Math.min(1,(value-edge0)/(edge1-edge0)));
 return t*t*(3-2*t);
};
function findBone(skeleton,pattern){
 return skeleton?.bones?.find(bone=>pattern.test(bone.name.replace(/[._-]/g,"")))||null;
}
function rigPoint(THREE,masterRoot,bone){
 const point=bone.getWorldPosition(new THREE.Vector3());
 return masterRoot.worldToLocal(point);
}
export function fitMaleFigureStudyRestPose(THREE,root,meshes,masterRoot,skeleton){
 const sides=[
  {suffix:"L"},
  {suffix:"R"}
 ];
 masterRoot.updateWorldMatrix(true,true);root.updateWorldMatrix(true,true);
 const fits=[];
 for(const side of sides){
  const shoulderBone=findBone(skeleton,new RegExp("^(upperarm01|shoulder01)"+side.suffix+"$","i"));
  const wristBone=findBone(skeleton,new RegExp("^(lowerarm02|hand)"+side.suffix+"$","i"));
  if(!shoulderBone||!wristBone)throw new Error("The approved Male rig is missing "+side.suffix+" arm landmarks needed to fit Male Figure Study.");
  const shoulder=rigPoint(THREE,masterRoot,shoulderBone);
  const wrist=rigPoint(THREE,masterRoot,wristBone);
  // Determine anatomical side from the approved rig coordinates instead of
  // assuming that its L/R labels use a particular world-space X convention.
  const fittedSide={...side,sign:Math.sign(shoulder.x)|| (side.suffix==="L"?-1:1)};
  const target=wrist.clone().sub(shoulder);
  if(target.length()<.08)throw new Error("The approved Male "+side.suffix+" arm landmarks are too close for a safe rest-pose fit.");
  target.normalize();
  const sourceDirection=new THREE.Vector3(fittedSide.sign,0,0);
  const rotation=new THREE.Quaternion().setFromUnitVectors(sourceDirection,target);
  const angle=sourceDirection.angleTo(target);
  if(angle>Math.PI*.72)throw new Error("Male Figure Study's "+side.suffix+" arm direction differs too much from the approved rig.");
  fits.push({side:fittedSide,shoulder,wrist,rotation,angle,span:wrist.distanceTo(shoulder)});
 }
 let changedVertices=0;
 for(const mesh of meshes){
  const position=mesh.geometry?.getAttribute("position");
  if(!position)continue;
  mesh.updateWorldMatrix(true,false);
  const toRig=masterRoot.matrixWorld.clone().invert().multiply(mesh.matrixWorld);
  const fromRig=toRig.clone().invert();
  const point=new THREE.Vector3();
  for(let index=0;index<position.count;index++){
   point.fromBufferAttribute(position,index).applyMatrix4(toRig);
   const fit=fits.find(item=>(point.x-item.shoulder.x)*item.side.sign>item.span*.04);
   if(!fit)continue;
   const outward=(point.x-fit.shoulder.x)*fit.side.sign;
   const armBlend=smoothstep(fit.span*.04,fit.span*.42,outward);
   const shoulderBlend=1-smoothstep(.20,.48,Math.abs(point.y-fit.shoulder.y));
   const weight=armBlend*shoulderBlend;
   if(weight<.015)continue;
   const partialRotation=new THREE.Quaternion().identity().slerp(fit.rotation,weight);
   point.sub(fit.shoulder).applyQuaternion(partialRotation).add(fit.shoulder).applyMatrix4(fromRig);
   position.setXYZ(index,point.x,point.y,point.z);
   changedVertices++;
  }
  if(changedVertices){
   position.needsUpdate=true;
   mesh.geometry.computeVertexNormals();
   mesh.geometry.computeBoundingBox();
   mesh.geometry.computeBoundingSphere();
  }
 }
 if(!changedVertices)throw new Error("Male Figure Study's arm pose could not be identified for safe alignment.");
 root.updateWorldMatrix(true,true);
 return{applied:true,changedVertices,arms:fits.map(item=>({side:item.side.suffix,angleRadians:Number(item.angle.toFixed(4)),angleDegrees:Number((item.angle*180/Math.PI).toFixed(1)),spanMeters:Number(item.span.toFixed(4))}))};
}
