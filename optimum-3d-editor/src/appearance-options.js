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
const controls=[...document.querySelectorAll("[data-appearance-kind][data-appearance-sex]")];
const colourControls=[...document.querySelectorAll("[data-appearance-color]")];
const detailControls=[...document.querySelectorAll("[data-appearance-detail-kind][data-appearance-sex]")];
const labelFor=(sex,kind,value)=>{
 const control=controls.find(item=>item.dataset.appearanceSex===sex&&item.dataset.appearanceKind===kind);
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
function syncSex(sex){
 controls.filter(item=>item.dataset.appearanceSex===sex).forEach(item=>{
  const value=selections[sex][item.dataset.appearanceKind];
  if(item.multiple){const selected=new Set(Array.isArray(value)?value:[]);[...item.options].forEach(option=>option.selected=selected.has(option.value));}
  else if([...item.options].some(option=>option.value===value))item.value=value;
 });
 detailControls.filter(item=>item.dataset.appearanceSex===sex).forEach(item=>{const kind=item.dataset.appearanceDetailKind;if(selections[sex][kind]!==undefined)item.value=selections[sex][kind];});
 renderSummary(sex);
}
function save(){
 try{localStorage.setItem(STORAGE_KEY,JSON.stringify({version:3,...selections}));}
 catch(error){console.warn("Could not save appearance selections locally:",error);}
}
function updateHosts(){
 const partsSelected=document.querySelector("#parts-tab")?.getAttribute("aria-selected")==="true";
 const sex=document.querySelector("#female-tab")?.getAttribute("aria-selected")==="true"?"female":"male";
 const target=document.querySelector("#parts-target")?.value||"none";
 const partsSex=target==="female-body"?"female":"male";
 document.querySelectorAll('[data-appearance-host="model"]').forEach(node=>{
  node.hidden=partsSelected||node.dataset.appearancePanel!==sex;
 });
 document.querySelectorAll('[data-appearance-host="parts"]').forEach(node=>{
  node.hidden=!partsSelected||node.dataset.appearancePanel!==partsSex;
 });
}
controls.forEach(control=>control.addEventListener("change",()=>{
 const sex=control.dataset.appearanceSex,kind=control.dataset.appearanceKind;
 selections[sex][kind]=control.multiple?[...control.selectedOptions].map(option=>option.value):control.value;
 save();
 syncSex(sex);
 window.dispatchEvent(new CustomEvent("optimum-appearance-change",{detail:{sex,kind,value:selections[sex][kind]}}));
 if(kind==="genitalia"&&sex==="male"){
  const external=document.querySelector("#external-anatomy-preset");
  if(external&&[...external.options].some(option=>option.value===control.value)){
   external.value=control.value;
   external.dispatchEvent(new Event("change",{bubbles:true}));
  }
  const target=document.querySelector("#parts-target");
  if(target&&document.querySelector("#parts-tab")?.getAttribute("aria-selected")==="true"){
   target.value=control.value==="legacy-1"?"legacy-1":"external";
   target.dispatchEvent(new Event("change",{bubbles:true}));
  }
 }
}));
detailControls.forEach(control=>{
 const sex=control.dataset.appearanceSex,kind=control.dataset.appearanceDetailKind;
 control.value=selections[sex][kind]||control.value;
 control.addEventListener("input",()=>{
  selections[sex][kind]=control.value;save();
  detailControls.filter(item=>item.dataset.appearanceSex===sex&&item.dataset.appearanceDetailKind===kind).forEach(item=>item.value=control.value);
  window.dispatchEvent(new CustomEvent("optimum-appearance-change",{detail:{sex,kind,value:control.value}}));
 });
});
colourControls.forEach(control=>{
 const sex=control.dataset.appearanceColor;control.value=selections[sex].clothingColor||"#31445a";
 control.addEventListener("input",()=>{
  selections[sex].clothingColor=control.value;save();
  colourControls.filter(item=>item.dataset.appearanceColor===sex).forEach(item=>item.value=control.value);
  window.dispatchEvent(new CustomEvent("optimum-appearance-change",{detail:{sex,kind:"clothingColor",value:control.value}}));
 });
});
for(const sex of ["male","female"])syncSex(sex);
document.querySelectorAll(".tab").forEach(tab=>tab.addEventListener("click",()=>requestAnimationFrame(updateHosts)));
document.querySelector("#parts-target")?.addEventListener("change",updateHosts);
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
  const detailControl=detailControls.find(item=>item.dataset.appearanceSex===sex&&item.dataset.appearanceDetailKind===kind);
  if(detailControl){detailControl.value=value;detailControl.dispatchEvent(new Event("input",{bubbles:true}));return true;}
  if(!control)return false;
  if(control.multiple){const values=Array.isArray(value)?value:[value];if(values.some(key=>![...control.options].some(option=>option.value===key)))return false;[...control.options].forEach(option=>option.selected=values.includes(option.value));}
  else{if(![...control.options].some(option=>option.value===value))return false;control.value=value;}
  control.dispatchEvent(new Event("change",{bubbles:true}));return true;
 }
};
