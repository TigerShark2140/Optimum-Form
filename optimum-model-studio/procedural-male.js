import * as THREE from "three";

// A clean, procedural male base. The implicit body is one watertight surface;
// all optional appearance features are attached later by the viewer.
export function createProceduralMaleBase(material) {
  const root = new THREE.Group();
  root.name = "male-procedural-base";
  root.userData.baseModel = "procedural-male-v1";
  root.userData.attachmentsEmbedded = false;
  root.userData.humanBody = {layer:"skin",formatVersion:1,parts:["procedural-male-skin"]};

  const ellipsoids = [
    // Head, jaw, chin, ears, nose, neck and shoulder girdle
    [0,1.665,0,.112,.139,.099],
    [0,1.604,.018,.082,.071,.079],
    [-.096,1.666,0,.026,.045,.031],[.096,1.666,0,.026,.045,.031],
    [0,1.505,0,.060,.078,.058],
    [0,1.405,-.012,.132,.078,.080],
    // Chest, pectorals, waist, abdomen and obliques
    [0,1.285,0,.198,.205,.178],
    // A tapered abdominal volume bridges the rib cage into the waist,
    // avoiding the round, ball-like thorax silhouette in profile.
    [0,1.075,0,.158,.172,.140],
    // Pectorals sit proud of the thorax so their lower edge reads in profile.
    [-.078,1.325,.151,.076,.073,.040,.075],
    [.078,1.325,.151,.076,.073,.040,.075],
    // Clavicle/trapezius transitions and subtle latissimus contour.
    [-.105,1.385,.020,.085,.035,.047],[.105,1.385,.020,.085,.035,.047],
    // Integrated athletic muscle planes. These are deliberately broad and
    // softly blended into the watertight skin field: definition comes from
    // the silhouette and light, never from floating muscle props or seams.
    // Rectus abdominis: paired upper, middle and lower segments.
    [-.047,1.174,.113,.043,.030,.014,.052],[.047,1.174,.113,.043,.030,.014,.052],
    [-.047,1.112,.110,.042,.029,.013,.052],[.047,1.112,.110,.042,.029,.013,.052],
    [-.043,1.052,.107,.039,.026,.012,.052],[.043,1.052,.107,.039,.026,.012,.052],
    // Obliques and serratus transitions taper the waist into the rib cage.
    [-.128,1.105,.080,.031,.078,.020,.055],[.128,1.105,.080,.031,.078,.020,.055],
    [-.155,1.245,.078,.026,.060,.019,.055],[.155,1.245,.078,.026,.060,.019,.055],
    // Posterior trapezius and latissimus contours give the back real depth.
    [0,1.365,-.132,.080,.050,.026,.060],
    [-.105,1.275,-.116,.071,.145,.036,.060],[.105,1.275,-.116,.071,.145,.036,.060],
    [-.105,1.105,-.112,.060,.105,.031,.060],[.105,1.105,-.112,.060,.105,.031,.060],
    // Deltoid caps and biceps/triceps are blended into the upper-arm masses.
    [-.242,1.345,.050,.075,.080,.047,.026],[.242,1.345,.050,.075,.080,.047,.026],
    [-.244,1.245,.043,.046,.105,.036,.022],[.244,1.245,.043,.046,.105,.036,.022],
    [-.245,1.245,-.041,.047,.112,.036,.024],[.245,1.245,-.041,.047,.112,.036,.024],
    // Quadriceps and hamstrings add a strength-oriented leg profile.
    [-.091,.690,.054,.061,.190,.052,.026],[.091,.690,.054,.061,.190,.052,.026],
    [-.091,.665,-.055,.057,.175,.044,.026],[.091,.665,-.055,.057,.175,.044,.026],
    // Calf heads sit high and taper into the lower leg.
    [-.092,.235,.038,.052,.112,.049,.024],[.092,.235,.038,.052,.112,.049,.024],
    [0,.925,0,.163,.135,.101],
    [-.092,.875,-.048,.064,.067,.050],[.092,.875,-.048,.064,.067,.050],
    // Shoulders, biceps, triceps, forearms and hands
    [-.228,1.345,0,.094,.108,.094],[.228,1.345,0,.094,.108,.094],
    [-.238,1.265,0,.078,.166,.076],[.238,1.265,0,.078,.166,.076],
    [-.253,1.205,.038,.044,.112,.043],[.253,1.205,.038,.044,.112,.043],
    [-.253,1.205,-.036,.047,.125,.046],[.253,1.205,-.036,.047,.125,.046],
    [-.285,1.055,.006,.066,.151,.064],[.285,1.055,.006,.066,.151,.064],
    [-.295,.875,.018,.061,.087,.043],[.295,.875,.018,.061,.087,.043],
    // Glutes, hips, thighs, knees, calves and feet
    [-.091,.665,0,.096,.292,.098],[.091,.665,0,.096,.292,.098],
    [-.091,.385,.002,.067,.088,.071],[.091,.385,.002,.067,.088,.071],
    [-.092,.205,-.004,.073,.205,.078],[.092,.205,-.004,.073,.205,.078],
    [-.092,.065,.045,.071,.064,.135],[.092,.065,.045,.071,.064,.135]
  ];
  // Subtle facial planes: cheekbones and brow ridges blend into the
  // continuous head surface. Nose and mouth are shaped once by the fitted
  // facial-feature pass in viewer.js; duplicating them here created a
  // protruding, over-bright double nose in the close-up review.
  ellipsoids.push(
    // Keep the brow ridges subtle and integrated. Separate cheekbone volumes
    // were too far forward on the phone-scale head and created abrupt,
    // triangular transitions across both cheeks; the cranium now supplies
    // the continuous cheek surface without those extra protrusions.
    [-.043,1.695,.087,.043,.014,.034],
    [.043,1.695,.087,.043,.014,.034],
    // Nose and mouth are supplied by the fitted facial-feature pass in viewer.js.
  );
  // Hand shaping: four distinct tapered fingers and an opposed thumb per side.
  // These remain part of the continuous skin field rather than floating props.
  for (const side of [-1,1]) {
    const palmX=side*.295;
    const fingerSpecs=[
      [-.047,.096,.0105],[-.016,.108,.0115],[.016,.104,.011],[.047,.091,.010]
    ];
    fingerSpecs.forEach(([offset,length,radius])=>{
      ellipsoids.push([palmX+side*offset,.812-length*.30,.018,radius,length*.62,radius*.92,.010]);
    });
    // The thumb is offset and angled outward from the palm, with a tighter
    // local blend so its silhouette remains distinct from the fingers.
    ellipsoids.push([palmX+side*.058,.858,.030,.014,.052,.016,.012]);
    // Five toe forms subtly articulate the forefoot while staying joined to it.
    [-.050,-.025,0,.025,.050].forEach((offset,index)=>{
      const toeRadius=[.014,.016,.018,.015,.013][index];
      ellipsoids.push([side*.092+offset,.040,.145,toeRadius,.026,.050-index*.004,.012]);
    });
  }
  const shapedEllipsoids=ellipsoids.map(([x,y,z,rx,ry,rz,blend])=>({
    x,y,z,rx,ry,rz,blend:blend??.050,min:Math.min(rx,ry,rz)
  }));

  const smoothMin=(a,b,k)=>{
    const h=Math.max(k-Math.abs(a-b),0)/k;
    return Math.min(a,b)-h*h*k*.25;
  };
  // A conservative point-to-ellipsoid-AABB distance avoids evaluating the
  // expensive ellipsoid SDF when it cannot affect the current smooth union.
  // The bound is never greater than the true outside distance, so this only
  // skips contributors that are provably beyond the smooth-min blend radius.
  const field=(x,y,z)=>{
    let d=Infinity;
    for(const e of shapedEllipsoids){
      const px=x-e.x,py=y-e.y,pz=z-e.z;
      const ox=Math.max(0,Math.abs(px)-e.rx);
      const oy=Math.max(0,Math.abs(py)-e.ry);
      const oz=Math.max(0,Math.abs(pz)-e.rz);
      if((ox>0||oy>0||oz>0)&&Number.isFinite(d)&&Math.hypot(ox,oy,oz)>d+e.blend)continue;
      const k0=Math.hypot(px/e.rx,py/e.ry,pz/e.rz);
      const k1=Math.hypot(px/(e.rx*e.rx),py/(e.ry*e.ry),pz/(e.rz*e.rz));
      const sd=k1>1e-8?k0*(k0-1)/k1: -e.min;
      d=smoothMin(d,sd,e.blend);
    }
    return d;
  };

  // Keep procedural surface generation responsive on phone-class CPUs.
  // The earlier 96x280x96 lattice made the first render block the browser long
  // enough to look like a failed model load on slower devices. This balanced
  // 72x220x72 grid retains the full silhouette while reducing sampled cells by
  // more than half; interpolated field normals keep the surface smooth.
  const nx=72,ny=220,nz=72;
  const minX=-.43,maxX=.43,minY=-.12,maxY=1.95,minZ=-.24,maxZ=.24;
  const sx=(maxX-minX)/nx,sy=(maxY-minY)/ny,sz=(maxZ-minZ)/nz;
  const strideX=nx+1,strideZ=nz+1,values=new Float32Array((nx+1)*(ny+1)*(nz+1));
  const index=(x,y,z)=>(y*strideZ+z)*strideX+x;
  for(let y=0;y<=ny;y++)for(let z=0;z<=nz;z++)for(let x=0;x<=nx;x++)
    values[index(x,y,z)]=field(minX+x*sx,minY+y*sy,minZ+z*sz);
  // Use the field's zero isosurface directly. Avoid sorting millions of
  // samples: that allocation and O(n log n) pass stalls mobile browsers.
  const isoOffset=0;

  const positions=[],indices=[],edgeVertexMap=new Map(),faceSet=new Set();
  const point=(x,y,z)=>new THREE.Vector3(minX+x*sx,minY+y*sy,minZ+z*sz);
  const addTriangle=(ia,ib,ic,outward)=>{
    const read=id=>new THREE.Vector3(positions[id*3],positions[id*3+1],positions[id*3+2]);
    const a=read(ia),b=read(ib),c=read(ic);
    const normal=new THREE.Vector3().subVectors(b,a).cross(new THREE.Vector3().subVectors(c,a));
    if(normal.lengthSq()<1e-30||ia===ib||ib===ic||ic===ia)return;
    if(normal.dot(outward)<0){const swap=ib;ib=ic;ic=swap;}
    const faceKey=[ia,ib,ic].sort((x,y)=>x-y).join(",");
    if(faceSet.has(faceKey))return;
    faceSet.add(faceKey);
    indices.push(ia,ib,ic);
  };
  const tetrahedra=[[0,5,1,6],[0,1,2,6],[0,2,3,6],[0,3,7,6],[0,7,4,6],[0,4,5,6]];
  const corners=[[0,0,0],[1,0,0],[1,0,1],[0,0,1],[0,1,0],[1,1,0],[1,1,1],[0,1,1]];
  for(let y=0;y<ny;y++)for(let z=0;z<nz;z++)for(let x=0;x<nx;x++){
    const ids=corners.map(([dx,dy,dz])=>index(x+dx,y+dy,z+dz));
    const ps=corners.map(([dx,dy,dz])=>point(x+dx,y+dy,z+dz));
    const vs=ids.map(id=>values[id]);
    if(vs.every(v=>v>=0)||vs.every(v=>v<0))continue;
    for(const tet of tetrahedra){
      const inside=tet.filter(i=>vs[i]<0),outside=tet.filter(i=>vs[i]>=0);
      if(!inside.length||!outside.length)continue;
      const avg=list=>list.reduce((p,i)=>p.add(ps[i]),new THREE.Vector3()).multiplyScalar(1/list.length);
      const outward=avg(outside).sub(avg(inside));
      const edge=(a,b)=>{
        const ga=ids[a],gb=ids[b],key=ga<gb?ga+","+gb:gb+","+ga;
        let vertexId=edgeVertexMap.get(key);
        if(vertexId===undefined){
          const va=vs[a],vb=vs[b],t=THREE.MathUtils.clamp(va/(va-vb),0,1);
          const p=ps[a].clone().lerp(ps[b],t);
          vertexId=positions.length/3;positions.push(p.x,p.y,p.z);edgeVertexMap.set(key,vertexId);
        }
        return vertexId;
      };
      if(inside.length===1){
        const a=inside[0],p=outside.map(b=>edge(a,b));
        addTriangle(p[0],p[1],p[2],outward);
      }else if(inside.length===3){
        const a=outside[0],p=inside.map(b=>edge(a,b));
        addTriangle(p[0],p[1],p[2],outward);
      }else{
        const [a,b]=inside,[c,d]=outside;
        const p00=edge(a,c),p01=edge(a,d),p11=edge(b,d),p10=edge(b,c);
        addTriangle(p00,p01,p11,outward);addTriangle(p00,p11,p10,outward);
      }
    }
  }
  const geometry=new THREE.BufferGeometry();
  geometry.setAttribute("position",new THREE.Float32BufferAttribute(positions,3));
  geometry.setAttribute("_part",new THREE.Float32BufferAttribute(new Float32Array(positions.length/3),1));
  // TEXCOORD_1 survives standard glTF export/import; it carries the stable part ID.
  const partUv=new Float32Array(positions.length/3*2);
  geometry.setAttribute("uv1",new THREE.Float32BufferAttribute(partUv,2));
  geometry.setIndex(indices);
  // Marching tetrahedra can leave subtle grid-direction shading bands when
  // face normals are averaged. Sample the continuous implicit field at each
  // surface vertex instead, giving the skin a stable analytic-style normal.
  // Derive the implicit-field gradient once on the sampled lattice, then
  // trilinearly interpolate it at surface vertices. Re-evaluating the full
  // ellipsoid union six times per vertex was the dominant mobile startup cost.
  const gradientX=new Float32Array(values.length);
  const gradientY=new Float32Array(values.length);
  const gradientZ=new Float32Array(values.length);
  for(let y=0;y<=ny;y++)for(let z=0;z<=nz;z++)for(let x=0;x<=nx;x++){
    const x0=Math.max(0,x-1),x1=Math.min(nx,x+1);
    const y0=Math.max(0,y-1),y1=Math.min(ny,y+1);
    const z0=Math.max(0,z-1),z1=Math.min(nz,z+1);
    const at=index(x,y,z);
    gradientX[at]=(values[index(x1,y,z)]-values[index(x0,y,z)])/((x1-x0)*sx||sx);
    gradientY[at]=(values[index(x,y1,z)]-values[index(x,y0,z)])/((y1-y0)*sy||sy);
    gradientZ[at]=(values[index(x,y,z1)]-values[index(x,y,z0)])/((z1-z0)*sz||sz);
  }
  const sampleGradient=(array,gx,gy,gz)=>{
    const x0=Math.max(0,Math.min(nx,Math.floor(gx))),y0=Math.max(0,Math.min(ny,Math.floor(gy))),z0=Math.max(0,Math.min(nz,Math.floor(gz)));
    const x1=Math.min(nx,x0+1),y1=Math.min(ny,y0+1),z1=Math.min(nz,z0+1);
    const tx=Math.max(0,Math.min(1,gx-x0)),ty=Math.max(0,Math.min(1,gy-y0)),tz=Math.max(0,Math.min(1,gz-z0));
    const c000=array[index(x0,y0,z0)],c100=array[index(x1,y0,z0)];
    const c010=array[index(x0,y1,z0)],c110=array[index(x1,y1,z0)];
    const c001=array[index(x0,y0,z1)],c101=array[index(x1,y0,z1)];
    const c011=array[index(x0,y1,z1)],c111=array[index(x1,y1,z1)];
    const c00=c000+(c100-c000)*tx,c10=c010+(c110-c010)*tx;
    const c01=c001+(c101-c001)*tx,c11=c011+(c111-c011)*tx;
    return (c00+(c10-c00)*ty)+((c01+(c11-c01)*ty)-(c00+(c10-c00)*ty))*tz;
  };
  const smoothNormals=new Float32Array(positions.length);
  for(let i=0;i<positions.length/3;i++){
    const gx=(positions[i*3]-minX)/sx,gy=(positions[i*3+1]-minY)/sy,gz=(positions[i*3+2]-minZ)/sz;
    let nx=sampleGradient(gradientX,gx,gy,gz);
    let ny=sampleGradient(gradientY,gx,gy,gz);
    let nz=sampleGradient(gradientZ,gx,gy,gz);
    // Refine front-facing torso normals against the continuous implicit field.
    // This removes faint lattice-gradient bands without slowing all vertices.
    if(nz>0.22&&positions[i*3+1]>.88&&positions[i*3+1]<1.48){
      const x=positions[i*3],y=positions[i*3+1],z=positions[i*3+2],e=.0015;
      nx=(field(x+e,y,z)-field(x-e,y,z))/(2*e);
      ny=(field(x,y+e,z)-field(x,y-e,z))/(2*e);
      nz=(field(x,y,z+e)-field(x,y,z-e))/(2*e);
    }
    const length=Math.hypot(nx,ny,nz)||1;
    smoothNormals[i*3]=nx/length;
    smoothNormals[i*3+1]=ny/length;
    smoothNormals[i*3+2]=nz/length;
  }
  geometry.setAttribute("normal",new THREE.Float32BufferAttribute(smoothNormals,3));
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  // Build a hierarchical, poseable human skeleton and bind the continuous
  // skin surface to it. Every vertex receives smooth weights from its four
  // nearest bone segments, so limbs and torso deform with the rig.
  const bones=[], boneByName=new Map(), segments=[];
  const addBone=(name,parent,position)=>{
    const bone=new THREE.Bone();bone.name=name;bone.position.set(...position);
    if(parent)parent.add(bone);else root.add(bone);
    bones.push(bone);boneByName.set(name,bone);
    if(parent)segments.push({bone,parent});
    return bone;
  };
  const pelvis=addBone("pelvis",null,[0,.90,0]);
  const spineLower=addBone("spine-lower",pelvis,[0,.14,0]);
  const spineUpper=addBone("spine-upper",spineLower,[0,.20,0]);
  const neck=addBone("neck",spineUpper,[0,.18,0]);
  addBone("head",neck,[0,.12,0]);
  for(const side of [-1,1]){
    const label=side<0?"left":"right";
    const shoulder=addBone(label+"-shoulder",spineUpper,[side*.18,.105,0]);
    // Match the rig chain to the procedural arm's shoulder, elbow, wrist,
    // and palm landmarks. The former chain sat progressively too high at the
    // wrist and hand, so overhead rotations stretched lower-arm skin into
    // narrow dangling streaks instead of rotating a continuous limb.
    const upperArm=addBone(label+"-upper-arm",shoulder,[side*.060,-.145,0]);
    const forearm=addBone(label+"-forearm",upperArm,[side*.035,-.145,0]);
    addBone(label+"-hand",forearm,[side*.010,-.180,0]);
    const thigh=addBone(label+"-thigh",pelvis,[side*.09,-.15,0]);
    const shin=addBone(label+"-shin",thigh,[0,-.365,0]);
    addBone(label+"-foot",shin,[0,-.32,.045]);
  }
  root.updateMatrixWorld(true);
  const segmentData=segments.map(({bone,parent})=>{
    const a=parent.getWorldPosition(new THREE.Vector3());
    const b=bone.getWorldPosition(new THREE.Vector3());
    return {boneIndex:bones.indexOf(bone),a,b,delta:b.clone().sub(a)};
  });
  // The pelvis is the rig root, so it has no parent-child segment of its own.
  // Give it a point influence so hip and lower-torso vertices can bind to it.
  const pelvisAnchor=pelvis.getWorldPosition(new THREE.Vector3());
  segmentData.push({boneIndex:bones.indexOf(pelvis),a:pelvisAnchor,b:pelvisAnchor.clone(),delta:new THREE.Vector3()});
  const skinIndices=new Uint16Array(positions.length/3*4);
  const skinWeights=new Float32Array(positions.length/3*4);
  const vertex=new THREE.Vector3();
  for(let i=0;i<positions.length/3;i++){
    vertex.set(positions[i*3],positions[i*3+1],positions[i*3+2]);
    const candidates=segmentData.map(segment=>{
      const t=THREE.MathUtils.clamp(vertex.clone().sub(segment.a).dot(segment.delta)/(segment.delta.lengthSq()||1),0,1);
      const closest=segment.a.clone().addScaledVector(segment.delta,t);
      let distance=vertex.distanceToSquared(closest);
      const boneName=bones[segment.boneIndex].name;
      const armMatch=boneName.match(/^(left|right)-(shoulder|upper-arm|forearm|hand)$/);
      if(armMatch){
        const side=armMatch[1]==="left"?-1:1;
        const region=armMatch[2];
        if(vertex.x*side<0)distance+=0.75;
        const minimumX=region==="shoulder"?0.105:region==="upper-arm"?0.19:region==="forearm"?0.255:0.29;
        const lateralDeficit=Math.max(0,minimumX-Math.abs(vertex.x));
        distance+=lateralDeficit*lateralDeficit*18;
      }
      return {index:segment.boneIndex,distance};
    });
    // Limb vertices must be weighted to the matching arm chain rather than
    // blended with nearby spine/pelvis segments. The unrestricted nearest-four
    // blend made the elbow and wrist drift toward the torso during shoulder
    // rotation, producing the visible folded-arm artifacts in pose presets.
    const side=vertex.x<0?-1:1;
    const armCandidates=candidates.filter(item=>{
      const name=bones[item.index].name;
      return name.startsWith(side<0?"left-":"right-") &&
        /-(shoulder|upper-arm|forearm|hand)$/.test(name);
    }).sort((a,b)=>a.distance-b.distance);
    // Keep the chest and forward-facing pectoral surface on the torso chain.
    // The arm's medial/back contour sits close to the rib cage in X, so
    // proximity alone can leave a narrow strip bound to the torso. Use depth
    // to distinguish that contour from the forward-facing pectoral surface:
    // the chest remains torso-weighted while side/back arm vertices follow
    // the shoulder-to-hand chain through the full range of motion.
    // Restrict the forced arm chain to the lateral silhouette beyond the
    // torso's widest chest/waist envelope. A broad depth-based rule also
    // captured the side wall of the abdomen and pelvis, which swung outward
    // with the arms and created the large triangular "skirt" in A-pose.
    // Classify the arm skin from the actual limb volumes, not a flat
    // X/Y cutoff. The previous lateral envelope left medial arm-surface
    // vertices bound to the spine; during shoulder rotation those vertices
    // stretched into long ribbons. Test the upper arm, biceps/triceps,
    // forearm and palm ellipsoid volumes independently on the matching side.
    const palmX=side*.295;
    const fingerSpecs=[
      [-.047,.096,.0105],[-.016,.108,.0115],[.016,.104,.011],[.047,.091,.010]
    ];
    const armVolumes=[
      [side*.238,1.265,0,.078,.166,.076],
      [side*.253,1.205,.038,.044,.112,.043],
      [side*.253,1.205,-.036,.047,.125,.046],
      [side*.285,1.055,.006,.066,.151,.064],
      [side*.295,.875,.018,.061,.087,.043]
    ];
    const fingerVolumes=[
      ...fingerSpecs.map(([offset,length,radius])=>[
        palmX+side*offset,.812-length*.30,.018,radius,length*.62,radius*.92
      ]),
      [palmX+side*.058,.858,.030,.014,.052,.016]
    ];
    const volumeDistance=volumes=>volumes.reduce((minimum,[x,y,z,rx,ry,rz])=>{
      const dx=(vertex.x-x)/rx,dy=(vertex.y-y)/ry,dz=(vertex.z-z)/rz;
      return Math.min(minimum,Math.hypot(dx,dy,dz));
    },Infinity);
    const armSurfaceDistance=volumeDistance(armVolumes);
    // The implicit skin blend rounds finger tips beyond their tiny source
    // ellipsoids. Give only those small digit volumes a wider capture margin;
    // do not widen the upper-arm envelope into the pectoral/torso surface.
    const fingerSurfaceDistance=volumeDistance(fingerVolumes);
    const inArmEnvelope=armSurfaceDistance<1.32||fingerSurfaceDistance<2.15;
    // Four-way blending across the entire arm chain made even hand and
    // forearm vertices inherit influence from the shoulder and upper arm.
    // In overhead poses those distant influences pull long ribbons of skin
    // back toward the torso. Use only the two nearest adjacent arm segments;
    // retain four-bone smooth blending for the torso and legs.
    const nearest=(inArmEnvelope
      ?armCandidates:candidates).sort((a,b)=>a.distance-b.distance).slice(0,inArmEnvelope?2:4);
    const raw=nearest.map(item=>1/(item.distance+.00035));
    const total=raw.reduce((sum,value)=>sum+value,0)||1;
    for(let j=0;j<4;j++){
      skinIndices[i*4+j]=nearest[j]?.index??0;
      skinWeights[i*4+j]=nearest[j]?raw[j]/total:(j===0?1:0);
    }
  }
  geometry.setAttribute("skinIndex",new THREE.Uint16BufferAttribute(skinIndices,4));
  geometry.setAttribute("skinWeight",new THREE.Float32BufferAttribute(skinWeights,4));
  const pelvisBoneIndex=bones.indexOf(pelvis);
  let pelvisInfluencedVertexCount=0;
  for(let i=0;i<positions.length/3;i++){
    for(let j=0;j<4;j++)if(skinIndices[i*4+j]===pelvisBoneIndex&&skinWeights[i*4+j]>0){pelvisInfluencedVertexCount++;break;}
  }
  const skeleton=new THREE.Skeleton(bones);
  skeleton.calculateInverses();
  const mesh=new THREE.SkinnedMesh(geometry,material);
  mesh.name="male-clean-continuous-skin";
  // A low-resolution shadow map creates visible grid bands on this smooth surface.
  mesh.castShadow=false;mesh.receiveShadow=false;
  mesh.userData.baseMesh=true;
  root.add(mesh);mesh.bind(skeleton);
  root.userData.skeleton=skeleton;
  root.userData.boneNames=bones.map(bone=>bone.name);
  root.userData.rigged=true;
  root.userData.pelvisInfluencedVertexCount=pelvisInfluencedVertexCount;
  root.userData.vertexCount=positions.length/3;
  root.userData.isovalueOffset=isoOffset;
  root.userData.triangleCount=indices.length/3;
  const edgeUse=new Map();
  for(let i=0;i<indices.length;i+=3){
    for(const [a,b] of [[indices[i],indices[i+1]],[indices[i+1],indices[i+2]],[indices[i+2],indices[i]]]){
      const key=a<b?a+","+b:b+","+a;edgeUse.set(key,(edgeUse.get(key)||0)+1);
    }
  }
  const openEdges=[...edgeUse.entries()].filter(([,count])=>count===1).map(([key])=>key.split(",").map(Number));
  root.userData.boundaryEdgeCount=openEdges.length;
  root.userData.boundaryEdgeSamples=openEdges.slice(0,80).map(([a,b])=>[[positions[a*3],positions[a*3+1],positions[a*3+2]],[positions[b*3],positions[b*3+1],positions[b*3+2]]]);
  root.userData.nonManifoldEdgeCount=[...edgeUse.values()].filter(count=>count>2).length;
  root.userData.edgeUseHistogram=Object.fromEntries([...edgeUse.values()].reduce((counts,count)=>counts.set(count,(counts.get(count)||0)+1),new Map()));
  root.userData.embeddedAnatomyCount=0;
  return root;
}
