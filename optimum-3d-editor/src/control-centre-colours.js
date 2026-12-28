// Shared Control Centre colour controls.
// Move the existing live inputs (not clones) so their appearance handlers and saved
// selections remain intact. Host metadata is retained on each group so Male/Female
// and Model/Parts values continue to use their original independent stores.
const root=document.querySelector("#control-centre-colours");
if(root){
 const groups=new Map();
 const controls=[...document.querySelectorAll('input[data-appearance-detail-kind][data-appearance-sex], input[data-appearance-color]')];
 for(const control of controls){
  const host=control.closest('[data-appearance-host="parts"]')?"parts":"model";
  const sex=control.dataset.appearanceSex||(control.dataset.appearanceColor||"male");
  const key=host+"-"+sex;
  let group=groups.get(key);
  if(!group){
   group=document.createElement("div");
   group.className="control-centre-colour-group";
   group.dataset.appearanceHost=host;
   group.dataset.appearancePanel=sex;
   group.setAttribute("aria-label",(sex==="female"?"Female":"Male")+" "+(host==="parts"?"Parts & Apparel":"model")+" colours");
   const heading=document.createElement("h4");
   heading.textContent=(sex==="female"?"Female":"Male")+" · "+(host==="parts"?"Parts & Apparel":"Model");
   const grid=document.createElement("div");grid.className="control-centre-colour-grid";
   group.append(heading,grid);root.append(group);groups.set(key,group);
  }
  const label=control.previousElementSibling?.matches("label")?control.previousElementSibling:null;
  const item=document.createElement("div");item.className="control-centre-colour-item";
  if(label){
   if(!control.id)control.id="control-centre-colour-"+host+"-"+sex+"-"+(control.dataset.appearanceDetailKind||"clothing");
   label.htmlFor=control.id;
   item.append(label);
  }
  item.append(control);
  if(control.dataset.appearanceDetailKind==="nippleColor"){
   const matchButton=document.createElement("button");
   matchButton.type="button";
   matchButton.className="control-centre-colour-match";
   matchButton.textContent="Colour Match";
   matchButton.setAttribute("aria-label","Open the system colour picker for colour matching");
   // Prefer screen-wide sampling where supported; iOS Safari falls back to the native colour picker.
   matchButton.addEventListener("click",async()=>{
    if(typeof window.EyeDropper==="function"){
     try{
      const result=await new window.EyeDropper().open();
      if(result?.sRGBHex){control.value=result.sRGBHex;control.dispatchEvent(new Event("input",{bubbles:true}));control.dispatchEvent(new Event("change",{bubbles:true}));}
      return;
     }catch(error){if(error?.name==="AbortError")return;}
    }
    try{
     if(typeof control.showPicker==="function")control.showPicker();
     else control.click();
    }catch(_){control.click();}
   });
   item.append(matchButton);
  }
  group.querySelector(".control-centre-colour-grid").append(item);
 }
 const active=()=>{
  const parts=document.querySelector("#parts-tab")?.getAttribute("aria-selected")==="true";
  const target=document.querySelector("#parts-target")?.value||"none";
  const sex=parts
   ?(target==="female-body"?"female":target==="male-body"?"male":(document.querySelector("#viewer-parts-sex")?.value||"male"))
   :(document.querySelector("#female-tab")?.getAttribute("aria-selected")==="true"?"female":"male");
  for(const group of groups.values())group.hidden=group.dataset.appearanceHost!==(parts?"parts":"model")||group.dataset.appearancePanel!==sex;
 };
 active();
 document.querySelectorAll(".tab").forEach(tab=>tab.addEventListener("click",()=>requestAnimationFrame(active)));
 document.querySelector("#viewer-parts-sex")?.addEventListener("change",active);
 document.querySelector("#parts-target")?.addEventListener("change",active);
}