// Device-local appearance selector state shared by Male, Female and Parts & Apparel.
const STORAGE_KEY="optimum-3d-editor-appearance-selections-v1";
const DEFAULTS={
 male:{hair:"none",eyes:"none",genitalia:"none",clothing:[],clothingColor:"#31445a",skinTone:"#c9917c",nippleColor:"#c88d82",penisHeadColor:"#d98f87"},
 female:{hair:"none",eyes:"none",genitalia:"none",clothing:[],clothingColor:"#31445a",skinTone:"#d9a18d",nippleColor:"#d19b95",vaginalSlitColor:"#9b5e5b"}
};
const read=()=>{
 try{
  const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||"null");
  if(!saved||typeof saved!=="object")return structuredClone(DEFAULTS);
  const migrateEyes=saved.version!==2&&saved.version!==3;
  return Object.fromEntries(["male","female"].map(sex=>{const row={...DEFAULTS[sex],...(saved[sex]||{})};if(migrateEyes&&row.eyes==="blue")row.eyes="none";row.clothing=Array.isArray(row.clothing)?row.clothing:(row.clothing&&row.clothing!=="none"?[row.clothing]:[]);return[sex,row];}));
 }catch{return structuredClone(DEFAULTS);}
};
const selections=read();
const partsSelections=structuredClone(selections);
const partsOverrides={male:{},female:{}};
function isPartsControl(control){return control.closest('[data-appearance-host="parts"]')!==null;}
const controls=[...document.querySelectorAll("[data-appearance-kind][data-appearance-sex]")];
const colourControls=[...document.querySelectorAll("[data-appearance-color]")];
const detailControls=[...document.querySelectorAll("[data-appearance-detail-kind][data-appearance-sex]")];
const labelFor=(sex,kind,value)=>{
 const control=controls.find(item=>!isPartsControl(item)&&item.dataset.appearanceSex===sex&&item.dataset.appearanceKind===kind)||controls.find(item=>isPartsControl(item)&&item.dataset.appearanceSex===sex&&item.dataset.appearanceKind===kind);
 const values=Array.isArray(value)?value:[value];
 return values.map(key=>[...(control?.options||[])].find(item=>item.value===key)?.textContent||key).join(", ")||"None";
};
function renderSummary(sex){
 const fields=["skinTone","hair","eyes","genitalia","clothing"];
 const summary=fields.map(kind=>(kind==="eyes"?"Eyes: ":kind==="skinTone"?"Skin tone: ":kind[0].toUpperCase()+kind.slice(1)+": ")+labelFor(sex,kind,selections[sex][kind]));
 document.querySelectorAll('[data-appearance-summary="'+sex+'"]').forEach(node=>{
  node.textContent="Selected — "+summary.join(" · ");
 });
}
function syncSex(sex,host=null){
 const store=host==="parts"?partsSelections:selections;
 controls.filter(item=>item.dataset.appearanceSex===sex&&(host===null||(host==="parts")===isPartsControl(item))).forEach(item=>{
  const value=store[sex][item.dataset.appearanceKind];
  if(item.multiple){const selected=new Set(Array.isArray(value)?value:[]);[...item.options].forEach(option=>option.selected=selected.has(option.value));}
  else if([...item.options].some(option=>option.value===value))item.value=value;
 });
 detailControls.filter(item=>item.dataset.appearanceSex===sex&&(host===null||(host==="parts")===isPartsControl(item))).forEach(item=>{
  const kind=item.dataset.appearanceDetailKind,source=host==="parts"?partsSelections:selections;
  if(source[sex][kind]!==undefined)item.value=source[sex][kind];
 });
 if(host!=="parts")renderSummary(sex);
}
function save(){
 try{localStorage.setItem(STORAGE_KEY,JSON.stringify({version:3,...selections}));}
 catch(error){console.warn("Could not save appearance selections locally:",error);}
}
function updateHosts(){
 const partsSelected=document.querySelector("#parts-tab")?.getAttribute("aria-selected")==="true";
 const sex=document.querySelector("#female-tab")?.getAttribute("aria-selected")==="true"?"female":"male";
 const target=document.querySelector("#parts-target")?.value||"none";
 const targetSex=target==="female-body"?"female":target==="male-body"?"male":null;
 const partsSex=document.querySelector("#viewer-parts-sex")?.value||targetSex||"male";
 document.querySelectorAll('[data-appearance-host="model"]').forEach(node=>{
  const hidden=partsSelected||node.dataset.appearancePanel!==sex;
  node.hidden=hidden;node.style.display=hidden?"none":"";node.setAttribute("aria-hidden",String(hidden));
 });
 document.querySelectorAll('[data-appearance-host="parts"]').forEach(node=>{
  const hidden=!partsSelected||node.dataset.appearancePanel!==partsSex;
  node.hidden=hidden;node.style.display=hidden?"none":"";node.setAttribute("aria-hidden",String(hidden));
 });
}
controls.forEach(control=>control.addEventListener("change",()=>{
 const sex=control.dataset.appearanceSex,kind=control.dataset.appearanceKind,parts=isPartsControl(control),store=parts?partsSelections:selections;
 store[sex][kind]=control.multiple?[...control.selectedOptions].map(option=>option.value):control.value;
 if(parts)partsOverrides[sex][kind]=true;else if(!partsOverrides[sex][kind])partsSelections[sex][kind]=store[sex][kind];
 if(!parts)save();
 syncSex(sex,parts?"parts":"model");
 const detail=parts?{sex,kind,value:store[sex][kind],host:"parts"}:{sex,kind,value:selections[sex][kind],host:"model"};
 window.dispatchEvent(new CustomEvent("optimum-appearance-change",{detail}));
 if(kind==="genitalia"&&sex==="male"){
  const target=document.querySelector("#parts-target");
  if(parts&&target){
   target.value=control.value==="legacy-1"?"legacy-1":"external";
   target.dispatchEvent(new Event("change",{bubbles:true}));
  }else{
   const external=document.querySelector("#external-anatomy-preset");
   if(external&&[...external.options].some(option=>option.value===control.value)){
    external.value=control.value;
    external.dispatchEvent(new Event("change",{bubbles:true}));
   }
  }
 }
}));
detailControls.forEach(control=>{
 const sex=control.dataset.appearanceSex,kind=control.dataset.appearanceDetailKind,parts=isPartsControl(control),store=parts?partsSelections:selections;
 control.value=store[sex][kind]||control.value;
 control.addEventListener("input",()=>{
  store[sex][kind]=control.value;if(parts)partsOverrides[sex][kind]=true;else if(!partsOverrides[sex][kind])partsSelections[sex][kind]=store[sex][kind];if(!parts)save();
  detailControls.filter(item=>item.dataset.appearanceSex===sex&&item.dataset.appearanceDetailKind===kind&&(parts?isPartsControl(item):!isPartsControl(item))).forEach(item=>item.value=control.value);
  window.dispatchEvent(new CustomEvent("optimum-appearance-change",{detail:{sex,kind,value:control.value,host:parts?"parts":"model"}}));
 });
});
colourControls.forEach(control=>{
 const sex=control.dataset.appearanceColor,parts=control.closest('[data-appearance-host="parts"]')!==null,store=parts?partsSelections:selections;
 control.value=store[sex].clothingColor||"#31445a";
 control.addEventListener("input",()=>{
  store[sex].clothingColor=control.value;if(parts)partsOverrides[sex].clothingColor=true;else if(!partsOverrides[sex].clothingColor)partsSelections[sex].clothingColor=control.value;if(!parts)save();
  colourControls.filter(item=>item.dataset.appearanceColor===sex&&(parts?isPartsControl(item):!isPartsControl(item))).forEach(item=>item.value=control.value);
  window.dispatchEvent(new CustomEvent("optimum-appearance-change",{detail:{sex,kind:"clothingColor",value:control.value,host:parts?"parts":"model"}}));
 });
});
for(const sex of ["male","female"]){syncSex(sex,"model");syncSex(sex,"parts");}
document.querySelectorAll(".tab").forEach(tab=>tab.addEventListener("click",()=>requestAnimationFrame(updateHosts)));
document.querySelector("#parts-target")?.addEventListener("change",updateHosts);
document.querySelector("#viewer-parts-sex")?.addEventListener("change",updateHosts);
window.addEventListener("optimum-appearance-hosts-refresh",updateHosts);
const tabObserver=new MutationObserver(updateHosts);
document.querySelectorAll(".tab").forEach(tab=>tabObserver.observe(tab,{attributes:true,attributeFilter:["aria-selected"]}));
updateHosts();
window.dispatchEvent(new CustomEvent("optimum-appearance-ready",{detail:structuredClone(selections)}));
function setAppearanceForHost(sex,kind,value,host){
 if(!["male","female"].includes(sex)||!Object.prototype.hasOwnProperty.call(DEFAULTS[sex],kind))return false;
 const parts=host==="parts",store=parts?partsSelections:selections;
 const control=controls.find(item=>item.dataset.appearanceSex===sex&&item.dataset.appearanceKind===kind&&isPartsControl(item)===parts);
 const detailControl=detailControls.find(item=>item.dataset.appearanceSex===sex&&item.dataset.appearanceDetailKind===kind&&isPartsControl(item)===parts);
 if(kind==="clothingColor"){
  store[sex].clothingColor=value;
  if(parts)partsOverrides[sex][kind]=true;else{save();if(!partsOverrides[sex][kind])partsSelections[sex][kind]=value;}
  colourControls.filter(item=>item.dataset.appearanceColor===sex&&isPartsControl(item)===parts).forEach(item=>item.value=value);
  window.dispatchEvent(new CustomEvent("optimum-appearance-change",{detail:{sex,kind,value,host}}));
  return true;
 }
 if(detailControl){
  detailControl.value=value;
  detailControl.dispatchEvent(new Event("input",{bubbles:true}));
  return true;
 }
 if(control){
  if(control.multiple){
   const values=Array.isArray(value)?value:(value&&value!=="none"?[value]:[]);
   if(values.some(key=>![...control.options].some(option=>option.value===key)))return false;
   [...control.options].forEach(option=>option.selected=values.includes(option.value));
  }else{
   if(![...control.options].some(option=>option.value===value))return false;
   control.value=value;
  }
  control.dispatchEvent(new Event("change",{bubbles:true}));
  return true;
 }
 const schema=controls.find(item=>item.dataset.appearanceSex===sex&&item.dataset.appearanceKind===kind);
 if(schema){
  if(schema.multiple){
   const values=Array.isArray(value)?value:(value&&value!=="none"?[value]:[]);
   if(values.some(key=>![...schema.options].some(option=>option.value===key)))return false;
   store[sex][kind]=values;
  }else{
   if(![...schema.options].some(option=>option.value===value))return false;
   store[sex][kind]=value;
  }
 }else{
  store[sex][kind]=value;
 }
 if(parts)partsOverrides[sex][kind]=true;
 else{
  save();
  if(!partsOverrides[sex][kind])partsSelections[sex][kind]=store[sex][kind];
  syncSex(sex,"model");
 }
 if(!parts&&sex==="male"&&kind==="genitalia"){
  const external=document.querySelector("#external-anatomy-preset");
  if(external&&[...external.options].some(option=>option.value===value)){external.value=value;external.dispatchEvent(new Event("change",{bubbles:true}));}
 }
 window.dispatchEvent(new CustomEvent("optimum-appearance-change",{detail:{sex,kind,value:store[sex][kind],host}}));
 return true;
}
window.__optimumAppearance={
 state:()=>structuredClone(selections),
 partsState:()=>structuredClone(partsSelections),
 set:(sex,kind,value)=>setAppearanceForHost(sex,kind,value,"model"),
 setParts:(sex,kind,value)=>setAppearanceForHost(sex,kind,value,"parts")
};
