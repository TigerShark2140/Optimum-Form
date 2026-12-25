// Collect the existing appearance colour controls into the shared Control Centre.
// Moving the original controls preserves their input listeners and device-local state.
const grid=document.querySelector("#control-centre-colour-grid");
if(grid){
 const groups=new Map();
 const selectors=[
  'select[data-appearance-kind="skinTone"][data-appearance-sex]',
  'input[data-appearance-detail-kind][data-appearance-sex]',
  'input[data-appearance-color]'
 ];
 const controls=[...new Set(selectors.flatMap(selector=>[...document.querySelectorAll(selector)]))];
 for(const control of controls){
  const host=control.closest('[data-appearance-host]')?.dataset.appearanceHost||"model";
  const panel=control.dataset.appearanceSex||control.dataset.appearanceColor||control.dataset.appearancePanel||"male";
  const key=host+":"+panel;
  let group=groups.get(key);
  if(!group){
   group=document.createElement("div");
   group.className="control-centre-colour-group";
   group.dataset.appearanceHost=host;
   group.dataset.appearancePanel=panel;
   group.setAttribute("aria-label",(panel==="female"?"Female":"Male")+" "+(host==="parts"?"Parts":"Model")+" colours");
   grid.append(group);groups.set(key,group);
  }
  const label=control.previousElementSibling?.matches("label")?control.previousElementSibling:null;
  const item=document.createElement("div");item.className="control-centre-colour-item";
  if(label)item.append(label);
  item.append(control);group.append(item);
 }
 const update=()=>{
  const parts=document.querySelector("#parts-tab")?.getAttribute("aria-selected")==="true";
  const sex=parts
   ?(document.querySelector("#viewer-parts-sex")?.value==="female"||document.querySelector("#parts-target")?.value==="female-body"?"female":"male")
   :(document.querySelector("#female-tab")?.getAttribute("aria-selected")==="true"?"female":"male");
  for(const group of groups.values())group.hidden=group.dataset.appearanceHost!==(parts?"parts":"model")||group.dataset.appearancePanel!==sex;
 };
 document.querySelectorAll(".tab").forEach(tab=>new MutationObserver(update).observe(tab,{attributes:true,attributeFilter:["aria-selected"]}));
 document.querySelector("#parts-target")?.addEventListener("change",update);
 document.querySelector("#viewer-parts-sex")?.addEventListener("change",update);
 update();
}
