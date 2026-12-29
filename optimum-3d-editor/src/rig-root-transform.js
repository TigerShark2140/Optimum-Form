// Computes the transform from an assembly group's local coordinates into
// the rig-root's neutral bind-pose coordinates. This prevents a part that was
// temporarily parented to a moving bone from being double-transformed when
// its welded skin is rebound to the model's master skeleton.
export function getGroupToRigRootBindMatrix(THREE,root,group,skeleton){
 if(!root||!group||!skeleton?.bones?.length)throw new Error("A model root, assembly group, and active skeleton are required.");
 root.updateWorldMatrix(true,true);
 group.updateWorldMatrix(true,true);
 const rootInverse=root.matrixWorld.clone().invert();
 let bone=group.parent;
 while(bone&&bone!==root&&!bone.isBone)bone=bone.parent;
 if(!bone||bone===root)return rootInverse.multiply(group.matrixWorld);
 const boneIndex=skeleton.bones.indexOf(bone);
 const inverseBind=skeleton.boneInverses?.[boneIndex];
 if(boneIndex<0||!inverseBind)throw new Error("The assembly's parent bone does not belong to the active skeleton bind pose.");
 bone.updateWorldMatrix(true,false);
 const groupFromBone=bone.matrixWorld.clone().invert().multiply(group.matrixWorld);
 const boneBindWorld=inverseBind.clone().invert();
 return rootInverse.multiply(boneBindWorld).multiply(groupFromBone);
}
