// Move the existing colour inputs to the bottom of each matching appearance widget.
// Keep them inside their original widget so appearance state, host visibility and selectors remain intact.
const selectors=[
 'select[data-appearance-kind="skinTone"][data-appearance-sex]',
 'input[data-appearance-detail-kind][data-appearance-sex]',
 'input[data-appearance-color]'
];
const controls=[...new Set(selectors.flatMap(selector=>[...document.querySelectorAll(selector)]))];
const widgets=new Map();
for(const control of controls){
 const widget=control.closest('details[data-widget-id^="appearance-"]');
 if(!widget)continue;
 const content=widget.querySelector(':scope > .widget-content');
 if(!content)continue;
 let section=widgets.get(widget);
 if(!section){
  section=document.createElement("section");
  section.className="control-centre-colours";
  section.setAttribute("aria-label","Colour controls");
  const heading=document.createElement("h3");heading.textContent="COLOURS";
  const grid=document.createElement("div");grid.className="control-centre-colour-grid";
  section.append(heading,grid);
  content.append(section);
  widgets.set(widget,section);
 }
 const label=control.previousElementSibling?.matches("label")?control.previousElementSibling:null;
 const item=document.createElement("div");item.className="control-centre-colour-item";
 if(label)item.append(label);
 item.append(control);
 section.querySelector(".control-centre-colour-grid").append(item);
}
