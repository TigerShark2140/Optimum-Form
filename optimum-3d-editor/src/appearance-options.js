// Device-local appearance selector state shared by Male, Female and Parts & Apparel.
const STORAGE_KEY="optimum-3d-editor-appearance-selections-v1";
const DEFAULTS={
 male:{hair:"none",eyes:"none",genitalia:"none",clothing:[],clothingColor:"#31445a"},
 female:{hair:"none",eyes:"none",genitalia:"none",clothing:[],clothingColor:"#31445a"}
};
const read=()=>{
 try{
  const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||"null");
  if(!saved||typeof saved!=="object")return structuredClone(DEFAULTS);
  const migrateEyes=saved.version!==2;
  return Object.fromEntries(["male","female"].map(sex=>{const row={...DEFAULTS[sex],...(saved[sex]||{})};if(migrateEyes&&row.eyes==="blue")row.eyes="none";row.clothing=Array.isArray(row.clothing)?row.clothing:(row.clothing&&row.clothing!=="none"?[row.clothing]:[]);return[sex,row];}));
 }catch{return structuredClone(DEFAULTS);}
};
const selections=read();
const controls=[...document.querySelectorAll("[data-appearance-kind][data-appearance-sex]")];
const colourControls=[...document.querySelectorAll("[data-appearance-color]")];
const labelFor=(sex,kind,value)=>{
 const control=controls.find(item=>item.dataset.appearanceSex===sex&&item.dataset.appearanceKind===kind);
 const values=Array.isArray(value)?value:[value];
 return values.map(key=>[...(control?.options||[])].find(item=>item.value===key)?.textContent||key).join(", ")||"None";
};
function renderSummary(sex){
 const fields=["hair","eyes","genitalia","clothing"];
 const summary=fields.map(kind=>(kind==="eyes"?"Eyes: ":kind[0].toUpperCase()+kind.slice(1)+": ")+labelFor(sex,kind,selections[sex][kind]));
 document.querySelectorAll('[data-appearance-summary="'+sex+'"]').forEach(node=>{
  node.textContent="Selected — "+summary.join(" · ");
 });
}
const partsSelections=structuredClone(DEFAULTS);
function isPartsControl(control){return control.closest('[data-appearance-host="parts"]')!==null;}
function syncSex(sex,host=null){
 controls.filter(item=>item.dataset.appearanceSex===sex&&(host===null||(host==="parts")===isPartsControl(item))).forEach(item=>{
  const source=host==="parts"?partsSelections:selections;
  const value=source[sex][item.dataset.appearanceKind];
  if(item.multiple){const selected=new Set(Array.isArray(value)?value:[]);[...item.options].forEach(option=>option.selected=selected.has(option.value));}
  else if([...item.options].some(option=>option.value===value))item.value=value;
 });
 if(host!=="parts")renderSummary(sex);
}
function save(){
 try{localStorage.setItem(STORAGE_KEY,JSON.stringify({version:2,...selections}));}
 catch(error){console.warn("Could not save appearance selections locally:",error);}
}
function updateHosts(){
 const partsSelected=document.querySelector("#parts-tab")?.getAttribute("aria-selected")==="true";
 const sex=document.querySelector("#female-tab")?.getAttribute("aria-selected")==="true"?"female":"male";
 document.querySelectorAll('[data-appearance-host="model"]').forEach(node=>{
  node.hidden=partsSelected||node.dataset.appearancePanel!==sex;
 });
 document.querySelectorAll('[data-appearance-host="parts"]').forEach(node=>{node.hidden=!partsSelected;});
}
controls.forEach(control=>control.addEventListener("change",()=>{
 const sex=control.dataset.appearanceSex,kind=control.dataset.appearanceKind,parts=isPartsControl(control),store=parts?partsSelections:selections;
 store[sex][kind]=control.multiple?[...control.selectedOptions].map(option=>option.value):control.value;
 if(!parts)save();
 syncSex(sex,parts?"parts":"model");
 window.dispatchEvent(new CustomEvent("optimum-appearance-change",{detail:{sex,kind,value:store[sex][kind],host:parts?"parts":"model"}}));
 if(kind==="genitalia"&&sex==="male"){
  const external=document.querySelector("#external-anatomy-preset");
  if(external&&[...external.options].some(option=>option.value===control.value)){
   external.value=control.value;
   external.dispatchEvent(new Event("change",{bubbles:true}));
  }
  const target=document.querySelector("#parts-target");
  if(parts&&target){
   target.value=control.value==="legacy-1"?"legacy-1":"external";
   target.dispatchEvent(new Event("change",{bubbles:true}));
  }
 }
}));
colourControls.forEach(control=>{
 const sex=control.dataset.appearanceColor,parts=control.closest('[data-appearance-host="parts"]')!==null;
 control.value=(parts?partsSelections:selections)[sex].clothingColor||"#31445a";
 control.addEventListener("input",()=>{
  const store=parts?partsSelections:selections;store[sex].clothingColor=control.value;if(!parts)save();
  colourControls.filter(item=>item.dataset.appearanceColor===sex&&(parts?item.closest('[data-appearance-host="parts"]')!==null:item.closest('[data-appearance-host="model"]')!==null)).forEach(item=>item.value=control.value);
  window.dispatchEvent(new CustomEvent("optimum-appearance-change",{detail:{sex,kind:"clothingColor",value:control.value,host:parts?"parts":"model"}}));
 });
});
for(const sex of ["male","female"]){syncSex(sex,"model");syncSex(sex,"parts");}
document.querySelectorAll(".tab").forEach(tab=>tab.addEventListener("click",()=>requestAnimationFrame(updateHosts)));
const tabObserver=new MutationObserver(updateHosts);
document.querySelectorAll(".tab").forEach(tab=>tabObserver.observe(tab,{attributes:true,attributeFilter:["aria-selected"]}));
updateHosts();
window.dispatchEvent(new CustomEvent("optimum-appearance-ready",{detail:structuredClone(selections)}));
window.__optimumAppearance={
 state:()=>structuredClone(selections),
 set:(sex,kind,value)=>{
  const control=controls.find(item=>item.dataset.appearanceSex===sex&&item.dataset.appearanceKind===kind);
  if(kind==="clothingColor"){
   selections[sex].clothingColor=value;save();colourControls.filter(item=>item.dataset.appearanceColor===sex).forEach(item=>item.value=value);
   window.dispatchEvent(new CustomEvent("optimum-appearance-change",{detail:{sex,kind,value}}));return true;
  }
  if(!control)return false;
  if(control.multiple){const values=Array.isArray(value)?value:[value];if(values.some(key=>![...control.options].some(option=>option.value===key)))return false;[...control.options].forEach(option=>option.selected=values.includes(option.value));}
  else{if(![...control.options].some(option=>option.value===value))return false;control.value=value;}
  control.dispatchEvent(new Event("change",{bubbles:true}));return true;
 }
};
