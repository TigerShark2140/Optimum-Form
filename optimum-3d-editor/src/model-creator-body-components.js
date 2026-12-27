import {BufferAttribute} from "three";
const COMPONENTS=["head-neck","upper-torso","lower-torso","left-arm","right-arm","left-leg","right-leg","left-foot","right-foot"];
function normalizedBoneName(name){return String(name||"").toLowerCase().replace(/^mixamorig[:_]?/,"").replace(/[^a-z0-9]/g,"");}
function boneSide(name){
 const raw=String(name||"").toLowerCase();
 const compact=normalizedBoneName(name);
 if(raw.includes("left")||compact.startsWith("left"))return "left";
 if(raw.includes("right")||compact.startsWith("right"))return "right";
 if(/(?:^|[\s._-])l[\s._-]*(?:shoulder|elbow|wrist|hip|knee|ankle|arm|leg|foot)/i.test(raw))return "left";
 if(/(?:^|[\s._-])r[\s._-]*(?:shoulder|elbow|wrist|hip|knee|ankle|arm|leg|foot)/i.test(raw))return "right";
 if(/(?:^|[._ -])l$/i.test(raw)||/[0-9]l$/.test(compact)||/(?:arm|upperarm|lowerarm|forearm|humerus|hand|wrist|elbow|finger[0-9].*|metacarpal[0-9]*|femur|thigh|upperleg|upleg|lowerleg|leg|calf|shin|knee|patella|foot|ankle|toe[0-9].*)l$/.test(compact))return "left";
 if(/(?:^|[._ -])r$/i.test(raw)||/[0-9]r$/.test(compact)||/(?:arm|upperarm|lowerarm|forearm|humerus|hand|wrist|elbow|finger[0-9].*|metacarpal[0-9]*|femur|thigh|upperleg|upleg|lowerleg|leg|calf|shin|knee|patella|foot|ankle|toe[0-9].*)r$/.test(compact))return "right";
 return null;
}
export function classifyBodyBoneComponent(name){
 const compact=normalizedBoneName(name),side=boneSide(name);
 if(/head|skull|neck|jaw|eye|teeth|tongue|face|spinecervical|ear(?:l|r)?$|oris|levator|temporalis|orbicularis|oculi|risorius|special|masseter|buccinator|frontalis|zygomatic|nasal|mandible/.test(compact))return "head-neck";
 if(/toe|foot|ankle/.test(compact))return side?side+"-foot":null;
 if(/shoulder|elbow|wrist/.test(compact)&&side)return side+"-arm";
 if(/humerus|upperarm|lowerarm|forearm|hand|finger|metacarpal|bicep|tricep/.test(compact)||/^(left|right)arm/.test(compact)||/^arm[lr]$/.test(compact))return side?side+"-arm":null;
 if(/pelvis|sacrum|lumbar|abdomen|waist|hips?|root/.test(compact))return "lower-torso";
 if(/femur|thigh|upperleg|upleg|lowerleg|leg|calf|shin|knee|patella|hip/.test(compact))return side?side+"-leg":null;
 if(/spine|rib|sternum|chest|breast|clavicle|scapula|shoulder|thoracic/.test(compact))return "upper-torso";
 return null;
}
const read=(array,index)=>Number(array[index])||0;
export function classifySkinnedBodyComponents({boneNames,skinIndices,skinWeights,vertexCount,triangleIndices=null}){
 if(!Array.isArray(boneNames)||!boneNames.length)throw new TypeError("Body component splitting requires source skeleton bone names.");
 if(!Number.isInteger(vertexCount)||vertexCount<3)throw new RangeError("Body component splitting requires at least three vertices.");
 if(!skinIndices||!skinWeights||skinIndices.length!==vertexCount*4||skinWeights.length!==vertexCount*4)throw new Error("Body component splitting requires four skin indices and weights per vertex.");
 const faces=triangleIndices||Array.from({length:vertexCount},(_,index)=>index);
 if(faces.length%3)throw new Error("Body component splitting requires complete triangles.");
 const vertexScores=Array.from({length:vertexCount},()=>Object.fromEntries(COMPONENTS.map(key=>[key,0])));
 let mappedVertices=0,totalWeight=0,mappedWeight=0;
 for(let vertex=0;vertex<vertexCount;vertex++){
  const scores=vertexScores[vertex];let mapped=false;
  for(let slot=0;slot<4;slot++){
   const offset=vertex*4+slot,index=Math.round(read(skinIndices,offset)),weight=read(skinWeights,offset);
   if(!(weight>0))continue;
   totalWeight+=weight;
   const name=boneNames[index];if(name===undefined)throw new Error("A skin index points outside the source skeleton.");
   const component=classifyBodyBoneComponent(name);
   if(component){scores[component]+=weight;mappedWeight+=weight;mapped=true;}
  }
  if(mapped)mappedVertices++;
 }
 const mappedWeightRatio=mappedWeight/Math.max(totalWeight,1e-9);if(!mappedVertices||mappedWeightRatio<.55)throw new Error("The selected model rig does not expose enough recognized anatomical bone names to split safely ("+Math.round(mappedWeightRatio*100)+"% of weighted skin influences mapped).");
 const dominant=scores=>{
  let best=null,bestScore=0;
  for(const key of COMPONENTS)if(scores[key]>bestScore){best=key;bestScore=scores[key];}
  return best||"lower-torso";
 };
 const vertexComponents=vertexScores.map(dominant),faceGroups=Object.fromEntries(COMPONENTS.map(key=>[key,[]]));
 let boundaryFaceCount=0;
 for(let offset=0;offset<faces.length;offset+=3){
  const a=faces[offset],b=faces[offset+1],c=faces[offset+2];
  for(const index of [a,b,c])if(!Number.isInteger(index)||index<0||index>=vertexCount)throw new Error("A triangle references a vertex outside the source mesh.");
  const totals=Object.fromEntries(COMPONENTS.map(key=>[key,vertexScores[a][key]+vertexScores[b][key]+vertexScores[c][key]]));
  let region=dominant(totals);
  faceGroups[region].push(offset/3);
  if(vertexComponents[a]!==vertexComponents[b]||vertexComponents[b]!==vertexComponents[c])boundaryFaceCount++;
 }
 const faceCounts=Object.fromEntries(COMPONENTS.map(key=>[key,faceGroups[key].length]));
 return{components:COMPONENTS.slice(),faceGroups,faceCounts,vertexComponents,mappedVertices,totalVertices:vertexCount,mappedWeightRatio:mappedWeight/Math.max(totalWeight,1e-9),boundaryFaceCount,totalFaces:faces.length/3};
}
function attributeValue(attribute,vertex,component){
 return attribute.isInterleavedBufferAttribute
  ?attribute.data.array[vertex*attribute.data.stride+attribute.offset+component]
  :attribute.array[vertex*attribute.itemSize+component];
}
function flattenAttribute(attribute){
 const ArrayType=attribute.array.constructor,array=new ArrayType(attribute.count*attribute.itemSize);
 for(let vertex=0;vertex<attribute.count;vertex++)for(let component=0;component<attribute.itemSize;component++)array[vertex*attribute.itemSize+component]=attributeValue(attribute,vertex,component);
 return array;
}
function compactAttribute(attribute,sourceVertexIndices){
 const itemSize=attribute.itemSize,ArrayType=attribute.array.constructor,array=new ArrayType(sourceVertexIndices.length*itemSize);
 for(let vertex=0;vertex<sourceVertexIndices.length;vertex++)for(let component=0;component<itemSize;component++)array[vertex*itemSize+component]=attributeValue(attribute,sourceVertexIndices[vertex],component);
 const copy=new BufferAttribute(array,itemSize,attribute.normalized);copy.name=attribute.name;
 if(typeof copy.setUsage==="function"&&attribute.usage!==undefined)copy.setUsage(attribute.usage);
 if(attribute.gpuType!==undefined)copy.gpuType=attribute.gpuType;
 return copy;
}
function ensureLowerTorsoGeometryFallback(result,geometry,sourceIndex){
 if(result.faceGroups["lower-torso"].length||!result.faceGroups["upper-torso"].length)return;
 const position=geometry.getAttribute("position");
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 for(let vertex=0;vertex<position.count;vertex++){
  const x=position.getX(vertex),y=position.getY(vertex);
  minX=Math.min(minX,x);maxX=Math.max(maxX,x);minY=Math.min(minY,y);maxY=Math.max(maxY,y);
 }
 const height=maxY-minY;if(!(height>1e-6))return;
 const centerX=(minX+maxX)/2,halfWidth=Math.max((maxX-minX)*.18,height*.06);
 const lowerY=minY+height*.38,upperY=minY+height*.54,remaining=[];
 for(const face of result.faceGroups["upper-torso"]){
  const offset=face*3,vertices=[0,1,2].map(c=>sourceIndex?sourceIndex[offset+c]:offset+c);
  let x=0,y=0;for(const vertex of vertices){x+=position.getX(vertex)/3;y+=position.getY(vertex)/3;}
  if(y>=lowerY&&y<=upperY&&Math.abs(x-centerX)<=halfWidth)result.faceGroups["lower-torso"].push(face);
  else remaining.push(face);
 }
 result.faceGroups["upper-torso"]=remaining;
}
export function buildSkinnedBodyComponentGeometry(geometry,boneNames,component){
 if(!geometry||typeof geometry.getAttribute!=="function")throw new TypeError("A source BufferGeometry is required.");
 if(!COMPONENTS.includes(component))throw new RangeError("Unknown Model Creator body component.");
 const position=geometry.getAttribute("position"),skinIndex=geometry.getAttribute("skinIndex"),skinWeight=geometry.getAttribute("skinWeight");
 if(!position||!skinIndex||!skinWeight)throw new Error("Source geometry must contain position, skinIndex and skinWeight attributes.");
 const sourceIndex=geometry.index?.array||null,result=classifySkinnedBodyComponents({boneNames,skinIndices:flattenAttribute(skinIndex),skinWeights:flattenAttribute(skinWeight),vertexCount:position.count,triangleIndices:sourceIndex});
 ensureLowerTorsoGeometryFallback(result,geometry,sourceIndex);
 const faces=result.faceGroups[component],usedVertices=[],indices=[],vertexMap=new Map(),materials=[];
 const materialForFace=face=>{const offset=face*3,group=(geometry.groups||[]).find(item=>offset>=item.start&&offset<item.start+item.count);return group?.materialIndex||0;};
 for(const face of faces){
  const materialIndex=materialForFace(face);materials.push(materialIndex);
  for(let corner=0;corner<3;corner++){
   const sourceVertex=sourceIndex?sourceIndex[face*3+corner]:face*3+corner;
   let targetVertex=vertexMap.get(sourceVertex);
   if(targetVertex===undefined){targetVertex=usedVertices.length;vertexMap.set(sourceVertex,targetVertex);usedVertices.push(sourceVertex);}
   indices.push(targetVertex);
  }
 }
 const split=new geometry.constructor();split.name=(geometry.name||"Body skin")+" · "+component;split.userData={...geometry.userData,modelCreatorComponent:component,sourceGeometryName:geometry.name||""};split.morphTargetsRelative=!!geometry.morphTargetsRelative;
 for(const [name,attribute] of Object.entries(geometry.attributes))split.setAttribute(name,compactAttribute(attribute,usedVertices));
 for(const [name,list] of Object.entries(geometry.morphAttributes||{}))split.morphAttributes[name]=list.map(attribute=>compactAttribute(attribute,usedVertices));
 split.setIndex(indices);split.clearGroups();split.setDrawRange(0,indices.length);
 let runStart=0,runMaterial=materials[0]??0;
 for(let face=1;face<=materials.length;face++){const next=materials[face];if(face===materials.length||next!==runMaterial){split.addGroup(runStart,(face-runStart)*3,runMaterial);runStart=face*3;runMaterial=next;}}
 split.computeBoundingBox();split.computeBoundingSphere();
 return{geometry:split,component,faceCount:faces.length,vertexCount:usedVertices.length,sourceVertexIndices:usedVertices.slice(),sourceFaceCount:result.totalFaces,boundaryFaceCount:result.boundaryFaceCount};
}
export const MODEL_CREATOR_BODY_COMPONENTS=COMPONENTS.slice();
