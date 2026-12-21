// Device-local appearance selector state shared by Male, Female and Parts & Apparel.
const STORAGE_KEY="optimum-3d-editor-appearance-selections-v1";
const DEFAULTS={
 male:{hair:"none",eyes:"blue",genitalia:"none",clothing:"none"},
 female:{hair:"none",eyes:"blue",genitalia:"none",clothing:"none"}
};
const read=()=>{
 try{
  const saved=JSON.parse(localStorage.getItem(STORAGE_KEY)||"null");
  if(!saved||typeof saved!=="object")return structuredClone(DEFAULTS);
  return Object.fromEntries(["male","female"].map(sex=>[sex,{...DEFAULTS[sex],...(saved[sex]||{})}]));
 }catch{return structuredClone(DEFAULTS);}
};
const selections=read();
const controls=[...document.querySelectorAll("[data-appearance-kind][data-appearance-sex]")];
const labelFor=(sex,kind,value)=>{
 const control=controls.find(item=>item.dataset.appearanceSex===sex&&item.dataset.appearanceKind===kind);
 const option=[...(control?.options||[])].find(item=>item.value===value);
 return option?.textContent||value;
};
function renderSummary(sex){
 const fields=["hair","eyes","genitalia","clothing"];
 const summary=fields.map(kind=>kind==="eyes"?"Eyes: ":""+kind[0].toUpperCase()+kind.slice(1)+": ").map((prefix,index)=>prefix+labelFor(sex,fields[index],selections[sex][fields[index]]));
 document.querySelectorAll('[data-appearance-summary="'+sex+'"]').forEach(node=>{
  node.textContent="Selected — "+summary.join(" · ");
 });
}
function syncSex(sex){
 controls.filter(item=>item.dataset.appearanceSex===sex).forEach(item=>{
  const value=selections[sex][item.dataset.appearanceKind];
  if([...item.options].some(option=>option.value===value))item.value=value;
 });
 renderSummary(sex);
}
function save(){
 try{localStorage.setItem(STORAGE_KEY,JSON.stringify(selections));}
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
 const sex=control.dataset.appearanceSex,kind=control.dataset.appearanceKind;
 selections[sex][kind]=control.value;
 save();
 syncSex(sex);
 window.dispatchEvent(new CustomEvent("optimum-appearance-change",{detail:{sex,kind,value:control.value}}));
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
for(const sex of ["male","female"])syncSex(sex);
document.querySelectorAll(".tab").forEach(tab=>tab.addEventListener("click",()=>requestAnimationFrame(updateHosts)));
const tabObserver=new MutationObserver(updateHosts);
document.querySelectorAll(".tab").forEach(tab=>tabObserver.observe(tab,{attributes:true,attributeFilter:["aria-selected"]}));
updateHosts();
window.dispatchEvent(new CustomEvent("optimum-appearance-ready",{detail:structuredClone(selections)}));
window.__optimumAppearance={
 state:()=>structuredClone(selections),
 set:(sex,kind,value)=>{
  const control=controls.find(item=>item.dataset.appearanceSex===sex&&item.dataset.appearanceKind===kind);
  if(!control||![...control.options].some(option=>option.value===value))return false;
  control.value=value;control.dispatchEvent(new Event("change",{bubbles:true}));return true;
 }
};
