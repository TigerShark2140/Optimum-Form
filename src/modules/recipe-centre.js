import { getAllRecords, putRecord, deleteRecord } from "../core/database.js";

const esc = value => String(value ?? "").replace(/[&<>"']/g, c => ({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
const uid = prefix => prefix + "-" + crypto.randomUUID();
const cleanName = value => String(value ?? "").trim().replace(/\s+/g, " ").slice(0, 100);
const safeNumber = (value, min=0, max=1000000) => {
  const n=Number(value);
  return Number.isFinite(n) && n>=min && n<=max ? n : null;
};
const macroKeys = ["calories","protein","carbs","fat"];
const macroLabels = {calories:"Calories (kcal)",protein:"Protein (g)",carbs:"Carbs (g)",fat:"Fat (g)"};

export function aggregateRecipeIngredients(selectedRecipes) {
  const combined = new Map();
  for (const selection of selectedRecipes) {
    const recipe=selection.recipe;
    const servings=safeNumber(selection.servings,0.01,1000);
    if (!recipe || !Array.isArray(recipe.ingredients) || servings===null) continue;
    const factor=servings/Math.max(0.01,Number(recipe.servings)||1);
    for (const ingredient of recipe.ingredients) {
      const name=cleanName(ingredient.name);
      const quantity=safeNumber(ingredient.quantity,0,1000000);
      const unit=String(ingredient.unit||"").trim().toLowerCase();
      if (!name || quantity===null) continue;
      const key=[name.toLocaleLowerCase(),unit].join("|");
      const current=combined.get(key)||{id:uid("item"),name,unit,quantity:0,category:ingredient.category||"Other",alreadyHave:false,purchased:false,sourceRecipes:[]};
      current.quantity+=quantity*factor;
      if (!current.sourceRecipes.includes(recipe.name)) current.sourceRecipes.push(recipe.name);
      combined.set(key,current);
    }
  }
  return [...combined.values()].map(item=>({...item,quantity:Math.round(item.quantity*1000)/1000}));
}

export function validateRecipeShareFile(input) {
  if (!input || input.format!=="optimum-form-share" || input.version!==1 || !["recipe","shopping-list"].includes(input.kind) || !input.payload || typeof input.payload!=="object") throw new Error("This is not a supported Optimum Form share file.");
  const p=input.payload;
  if (input.kind==="recipe") {
    if (!cleanName(p.name) || !Array.isArray(p.ingredients) || p.ingredients.length>200) throw new Error("The recipe file is incomplete or contains too many ingredients.");
    for (const item of p.ingredients) {
      if (!cleanName(item?.name) || safeNumber(item?.quantity,0,1000000)===null || typeof item?.unit!=="string") throw new Error("The recipe contains an invalid ingredient.");
    }
  } else {
    if (!Array.isArray(p.items) || p.items.length>500) throw new Error("The shopping-list file is incomplete or contains too many items.");
    for (const item of p.items) if (!cleanName(item?.name) || safeNumber(item?.quantity,0,1000000)===null) throw new Error("The shopping list contains an invalid item.");
  }
  return input;
}

function nutritionPerServing(recipe) {
  const totals=Object.fromEntries(macroKeys.map(k=>[k,0]));
  const known=Object.fromEntries(macroKeys.map(k=>[k,0]));
  for (const item of recipe.ingredients||[]) {
    const grams=Number(item.quantity);
    if (!Number.isFinite(grams) || grams<=0 || !["g","gram","grams","ml","millilitre","millilitres"].includes(String(item.unit).toLowerCase())) continue;
    for (const key of macroKeys) {
      const value=item.nutritionPer100g?.[key];
      if (value!==null && value!==undefined && Number.isFinite(Number(value))) {
        totals[key]+=Number(value)*grams/100;
        known[key]++;
      }
    }
  }
  const servings=Math.max(1,Number(recipe.servings)||1);
  return Object.fromEntries(macroKeys.map(k=>[k,known[k]?Math.round(totals[k]/servings*10)/10:null]));
}
function slug(value) { return cleanName(value).toLowerCase().replace(/[^a-z0-9]+/g,"-").replace(/^-|-$/g,"").slice(0,50)||"optimum-form"; }
function shareEnvelope(kind,payload) {
  return {format:"optimum-form-share",version:1,kind,createdAt:new Date().toISOString(),payload};
}
async function shareFile(kind,payload,title) {
  const envelope=shareEnvelope(kind,payload);
  const extension=kind==="recipe"?"ofrecipe":"oflist";
  const mime=kind==="recipe"?"application/vnd.optimum-form.recipe+json":"application/vnd.optimum-form.shopping-list+json";
  const file=new File([JSON.stringify(envelope,null,2)],slug(title)+"."+extension,{type:mime});
  if (navigator.share && navigator.canShare?.({files:[file]})) {
    await navigator.share({files:[file],title:"Optimum Form · "+title,text:"Open this attachment and import it into Optimum Form."});
    return "Share sheet opened. Choose Messages to send the file by text.";
  }
  const url=URL.createObjectURL(file),link=document.createElement("a");
  link.href=url;link.download=file.name;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1500);
  return "The share file was saved or downloaded. Attach it to a text message to send it.";
}

async function lookupBarcode(code) {
  const clean=String(code||"").replace(/\D/g,"");
  if(clean.length<8||clean.length>14) throw new Error("Enter a valid 8–14 digit barcode.");
  const response=await fetch("https://world.openfoodfacts.org/api/v2/product/"+encodeURIComponent(clean)+".json?fields=code,product_name,product_name_en,brands,quantity,serving_size,nutriments",{headers:{Accept:"application/json"}});
  if(!response.ok) throw new Error("Product lookup is temporarily unavailable. You can enter the ingredient manually.");
  const data=await response.json();
  if(data.status!==1||!data.product) throw new Error("Barcode not found. Enter the ingredient manually.");
  const p=data.product,n=p.nutriments||{};
  const get=(...keys)=>{for(const key of keys){const v=n[key];if(v!==undefined&&v!==null&&Number.isFinite(Number(v)))return Number(v);}return null;};
  const energy=get("energy-kcal_100g","energy-kcal_value"),kj=get("energy-kj_100g","energy-kj_value");
  return {
    name:cleanName(p.product_name||p.product_name_en||"Packaged ingredient"),
    brand:cleanName(p.brands||""),
    barcode:clean,
    nutritionPer100g:{
      calories:energy!==null?energy:(kj!==null?kj/4.184:null),
      protein:get("proteins_100g"),carbs:get("carbohydrates_100g"),fat:get("fat_100g")
    }
  };
}

export async function renderRecipeCentre(root) {
  if(!root)return;
  const all=await getAllRecords("nutrition");
  let recipes=all.filter(x=>x.kind==="recipe").sort((a,b)=>a.name.localeCompare(b.name));
  let lists=all.filter(x=>x.kind==="shopping-list").sort((a,b)=>(b.createdAt||"").localeCompare(a.createdAt||""));
  let ingredients=[],editingId=null,activeListId=lists[0]?.id||null;
  root.innerHTML=`
    <section class="recipe-centre">
      <div class="section-heading"><p class="eyebrow">PLAN · PREPARE · SHARE</p><h3>Recipe Centre</h3><p class="muted small-copy">Build your own recipe library. Recipes and shopping lists stay on this device unless you choose to share a file.</p></div>
      <div class="recipe-tabs" role="group" aria-label="Nutrition tools">
        <button type="button" class="button primary" data-recipe-tab="recipes" aria-pressed="true">My Recipes</button>
        <button type="button" class="button secondary" data-recipe-tab="shopping" aria-pressed="false">Shopping List Centre</button>
      </div>
      <section data-recipe-panel="recipes" class="recipe-panel">
        <form id="recipe-form" class="nutrition-form">
          <h4 id="recipe-form-title">Create a recipe</h4>
          <label>Recipe name<input name="name" maxlength="100" required placeholder="e.g. Lentil and vegetable stew"></label>
          <div class="nutrition-fields">
            <label>Servings<input name="servings" type="number" min="0.1" max="100" step="any" value="4" required></label>
            <label>Preparation time (minutes)<input name="prepTime" type="number" min="0" max="1440" step="1" value="0"></label>
            <label>Cooking time (minutes)<input name="cookTime" type="number" min="0" max="1440" step="1" value="0"></label>
          </div>
          <div class="recipe-ingredient-builder">
            <h5>Ingredients</h5>
            <p class="muted small-copy">Scan packaged-food barcodes while online, or enter any ingredient manually. Use matching units when you want quantities combined on shopping lists.</p>
            <div class="recipe-scan-row">
              <label>Barcode number<input id="recipe-barcode" inputmode="numeric" autocomplete="off" placeholder="Scan or type barcode"></label>
              <button type="button" class="button secondary" id="recipe-barcode-lookup">Look up</button>
              <button type="button" class="button secondary" id="recipe-barcode-camera">Scan with camera</button>
            </div>
            <div id="recipe-scan-status" class="muted small-copy" role="status"></div>
            <div id="recipe-camera-panel" hidden><video id="recipe-camera-video" playsinline muted></video><button type="button" class="button secondary" id="recipe-camera-stop">Stop camera</button></div>
            <div class="recipe-ingredient-fields">
              <label>Ingredient name<input id="recipe-ingredient-name" maxlength="100" placeholder="e.g. Rolled oats"></label>
              <label>Quantity<input id="recipe-ingredient-quantity" type="number" min="0" step="any" placeholder="e.g. 250"></label>
              <label>Unit<input id="recipe-ingredient-unit" maxlength="20" placeholder="g, ml, cups, each"></label>
              <label>Category<select id="recipe-ingredient-category"><option>Produce</option><option>Meat &amp; fish</option><option>Dairy &amp; eggs</option><option>Grains &amp; pasta</option><option>Pantry</option><option>Spices &amp; herbs</option><option>Other</option></select></label>
            </div>
            <details class="recipe-manual-nutrition"><summary>Optional nutrition per 100 g</summary><div class="nutrition-fields">${macroKeys.map(k=>'<label>'+macroLabels[k]+'<input id="recipe-nutrition-'+k+'" type="number" min="0" step="any" placeholder="Leave blank if unknown"></label>').join("")}</div></details>
            <button type="button" class="button secondary" id="recipe-add-ingredient">Add ingredient</button>
            <div id="recipe-ingredient-preview" class="recipe-ingredient-list"><p class="empty-state muted">No ingredients added yet.</p></div>
          </div>
          <label>Cooking instructions<textarea name="instructions" rows="4" maxlength="5000" placeholder="Write the steps in order"></textarea></label>
          <div class="recipe-form-actions"><button type="submit" class="button primary" id="recipe-save">Save recipe</button><button type="button" class="button secondary" id="recipe-cancel-edit" hidden>Cancel edit</button></div>
        </form>
        <div class="section-heading"><h4>Saved recipes</h4><p class="muted small-copy">Your complete recipe collection appears in the Shopping List Centre.</p></div>
        <div id="recipe-library" class="recipe-library"></div>
      </section>
      <section data-recipe-panel="shopping" class="recipe-panel" hidden>
        <div class="nutrition-form">
          <h4>Choose recipes for this shopping trip</h4>
          <p class="muted small-copy">Check every recipe you want to prepare. Adjust servings if needed, then generate one combined list.</p>
          <div id="shopping-recipe-choices" class="shopping-recipe-choices"></div>
          <button type="button" class="button primary" id="shopping-generate" ${recipes.length?"":"disabled"}>Generate shopping list</button>
        </div>
        <section class="nutrition-form" id="shopping-list-panel">
          <div class="shopping-list-heading"><div><h4>My shopping list</h4><p id="shopping-list-summary" class="muted small-copy">Select recipes above to create a list.</p></div><button type="button" class="button secondary" id="shopping-share" disabled>Share list file</button></div>
          <div id="shopping-list-items" class="shopping-list-items"></div>
        </section>
        <div id="saved-shopping-lists" class="saved-shopping-lists"></div>
      </section>
      <section class="nutrition-form recipe-sharing-panel">
        <h4>Import a recipe or shopping list</h4>
        <p class="muted small-copy">After receiving a file in Messages, save the attachment to Files, then choose it here. Review it before importing. Sharing uses a file attachment, not cloud storage.</p>
        <label>Choose an Optimum Form share file<input id="recipe-import-file" type="file" accept=".ofrecipe,.oflist,application/json"></label>
        <button type="button" class="button secondary" id="recipe-import-button">Import selected file</button>
        <p id="recipe-import-status" class="muted small-copy" role="status"></p>
      </section>
    </section>`;

  const q=selector=>root.querySelector(selector);
  const recipeForm=q("#recipe-form"),ingredientName=q("#recipe-ingredient-name"),ingredientQuantity=q("#recipe-ingredient-quantity"),ingredientUnit=q("#recipe-ingredient-unit"),barcodeInput=q("#recipe-barcode"),scanStatus=q("#recipe-scan-status");
  const stopCamera=()=>{try{cameraControls?.stop();}catch{}cameraControls=null;const video=q("#recipe-camera-video");if(video?.srcObject){video.srcObject.getTracks().forEach(t=>t.stop());video.srcObject=null;}q("#recipe-camera-panel").hidden=true;};
  let cameraControls=null, cameraReader=null, scanBusy=false, pendingProduct=null;
  const renderIngredientPreview=()=>{
    q("#recipe-ingredient-preview").innerHTML=ingredients.length?ingredients.map((item,i)=>'<article class="recipe-ingredient-row"><div><strong>'+esc(item.name)+'</strong><p class="muted small-copy">'+esc(item.quantity)+' '+esc(item.unit)+' · '+esc(item.category)+(item.barcode?' · barcode '+esc(item.barcode):'')+'</p></div><button type="button" class="button text-button" data-remove-ingredient="'+i+'">Remove</button></article>').join(""):'<p class="empty-state muted">No ingredients added yet.</p>';
    q("#recipe-ingredient-preview").querySelectorAll("[data-remove-ingredient]").forEach(button=>button.addEventListener("click",()=>{ingredients.splice(Number(button.dataset.removeIngredient),1);renderIngredientPreview();}));
  };
  const fillProduct=product=>{
    pendingProduct=product;ingredientName.value=product.name;barcodeInput.value=product.barcode;
    scanStatus.textContent="Product found. Add its quantity and unit, then add it to the recipe.";
    macroKeys.forEach(k=>{const field=q("#recipe-nutrition-"+k);field.value=product.nutritionPer100g?.[k]??"";});
  };
  const lookup=async code=>{
    scanStatus.textContent="Looking up barcode…";
    try{const product=await lookupBarcode(code);fillProduct(product);}
    catch(error){scanStatus.textContent=error.message||"Could not look up that barcode.";}
  };
  q("#recipe-barcode-lookup").addEventListener("click",()=>lookup(barcodeInput.value));
  q("#recipe-barcode-camera").addEventListener("click",async()=>{
    const panel=q("#recipe-camera-panel"),video=q("#recipe-camera-video");
    panel.hidden=false;scanStatus.textContent="Starting camera…";
    try{
      const {BrowserMultiFormatReader}=await import("https://esm.sh/@zxing/browser@0.1.5?bundle");
      cameraReader=new BrowserMultiFormatReader();
      cameraControls=await cameraReader.decodeFromVideoDevice(undefined,video,result=>{
        if(result&&!scanBusy){scanBusy=true;const code=result.getText();barcodeInput.value=code;stopCamera();lookup(code).finally(()=>{scanBusy=false;});}
      });
      scanStatus.textContent="Point the rear camera at a product barcode.";
    }catch(error){stopCamera();scanStatus.textContent="Camera scanning could not start. Enter the barcode manually. "+(error?.message||"");}
  });
  q("#recipe-camera-stop").addEventListener("click",stopCamera);
  q("#recipe-add-ingredient").addEventListener("click",()=>{
    const name=cleanName(ingredientName.value),quantity=safeNumber(ingredientQuantity.value,0.001,1000000),unit=String(ingredientUnit.value||"").trim().slice(0,20);
    if(!name||quantity===null||!unit){scanStatus.textContent="Enter an ingredient name, quantity and unit.";return;}
    const nutritionPer100g={};
    for(const key of macroKeys){const raw=q("#recipe-nutrition-"+key).value;nutritionPer100g[key]=raw===""?null:safeNumber(raw,0,100000);}
    ingredients.push({id:uid("ingredient"),name,quantity,unit,category:q("#recipe-ingredient-category").value,barcode:pendingProduct?.barcode||"",brand:pendingProduct?.brand||"",nutritionPer100g});
    ingredientName.value="";ingredientQuantity.value="";ingredientUnit.value="";barcodeInput.value="";pendingProduct=null;macroKeys.forEach(k=>q("#recipe-nutrition-"+k).value="");scanStatus.textContent="Ingredient added.";renderIngredientPreview();
  });

  const resetForm=()=>{
    recipeForm.reset();recipeForm.elements.servings.value="4";recipeForm.elements.prepTime.value="0";recipeForm.elements.cookTime.value="0";
    ingredients=[];editingId=null;pendingProduct=null;q("#recipe-form-title").textContent="Create a recipe";q("#recipe-save").textContent="Save recipe";q("#recipe-cancel-edit").hidden=true;renderIngredientPreview();scanStatus.textContent="";
  };
  const refreshRecipes=async()=>{
    const data=await getAllRecords("nutrition");recipes=data.filter(x=>x.kind==="recipe").sort((a,b)=>a.name.localeCompare(b.name));lists=data.filter(x=>x.kind==="shopping-list").sort((a,b)=>(b.createdAt||"").localeCompare(a.createdAt||""));
    q("#recipe-library").innerHTML=recipes.length?recipes.map(recipe=>{
      const nutrition=nutritionPerServing(recipe);
      const macros=macroKeys.filter(k=>nutrition[k]!==null).map(k=>macroLabels[k].split(" ")[0]+" "+nutrition[k]).join(" · ");
      return '<article class="recipe-card"><div><h5>'+esc(recipe.name)+'</h5><p class="muted small-copy">'+esc(recipe.servings)+' servings · '+(recipe.ingredients||[]).length+' ingredients'+(recipe.prepTime?' · '+esc(recipe.prepTime)+' min prep':'')+(recipe.cookTime?' · '+esc(recipe.cookTime)+' min cook':'')+'</p><p class="muted small-copy">'+(macros?'Estimated per serving: '+esc(macros):'Nutrition not fully available')+'</p></div><div class="recipe-card-actions"><button type="button" class="button secondary" data-edit-recipe="'+esc(recipe.id)+'">Edit</button><button type="button" class="button secondary" data-share-recipe="'+esc(recipe.id)+'">Share file</button><button type="button" class="button text-button" data-delete-recipe="'+esc(recipe.id)+'">Delete</button></div></article>';
    }).join(""):'<p class="empty-state muted">No recipes saved yet. Create your first recipe above.</p>';
    q("#shopping-recipe-choices").innerHTML=recipes.length?recipes.map(recipe=>'<div class="shopping-recipe-choice"><label class="shopping-recipe-select"><input type="checkbox" data-select-recipe="'+esc(recipe.id)+'"><span><strong>'+esc(recipe.name)+'</strong><small>'+esc((recipe.ingredients||[]).length)+' ingredients · recipe makes '+esc(recipe.servings)+' servings</small></span></label><label class="shopping-servings"><small>Servings</small><input type="number" min="0.1" max="1000" step="any" value="'+esc(recipe.servings||1)+'" data-recipe-servings="'+esc(recipe.id)+'" aria-label="Servings for '+esc(recipe.name)+'"></label></div>').join(""):'<p class="empty-state muted">Save recipes first. They will appear here with a checkbox beside each name.</p>';
    q("#shopping-generate").disabled=!recipes.length;
    q("#saved-shopping-lists").innerHTML=lists.length?'<h4>Saved shopping lists</h4>'+lists.map(list=>'<article class="recipe-card"><div><strong>'+esc(list.name||"Shopping trip")+'</strong><p class="muted small-copy">'+esc((list.items||[]).length)+' items · '+esc(new Date(list.createdAt).toLocaleDateString())+'</p></div><div class="recipe-card-actions"><button type="button" class="button secondary" data-open-list="'+esc(list.id)+'">Open</button><button type="button" class="button secondary" data-share-list="'+esc(list.id)+'">Share file</button></div></article>').join(""):'';
    q("#recipe-library").querySelectorAll("[data-edit-recipe]").forEach(button=>button.addEventListener("click",()=>{const recipe=recipes.find(x=>x.id===button.dataset.editRecipe);if(!recipe)return;editingId=recipe.id;ingredients=(recipe.ingredients||[]).map(x=>({...x}));recipeForm.elements.name.value=recipe.name;recipeForm.elements.servings.value=recipe.servings||1;recipeForm.elements.prepTime.value=recipe.prepTime||0;recipeForm.elements.cookTime.value=recipe.cookTime||0;recipeForm.elements.instructions.value=recipe.instructions||"";q("#recipe-form-title").textContent="Edit recipe";q("#recipe-save").textContent="Save changes";q("#recipe-cancel-edit").hidden=false;renderIngredientPreview();recipeForm.scrollIntoView({behavior:"smooth",block:"start"});}));
    q("#recipe-library").querySelectorAll("[data-share-recipe]").forEach(button=>button.addEventListener("click",async()=>{const recipe=recipes.find(x=>x.id===button.dataset.shareRecipe);if(!recipe)return;try{scanStatus.textContent=await shareFile("recipe",recipe,recipe.name);}catch(error){scanStatus.textContent=error.message||"Sharing was cancelled or unavailable.";}}));
    q("#recipe-library").querySelectorAll("[data-delete-recipe]").forEach(button=>button.addEventListener("click",async()=>{const recipe=recipes.find(x=>x.id===button.dataset.deleteRecipe);if(!recipe||!confirm('Delete "'+recipe.name+'"? Existing shopping lists will not change.'))return;await deleteRecord("nutrition",recipe.id);await refreshRecipes();}));
    q("#saved-shopping-lists").querySelectorAll("[data-open-list]").forEach(button=>button.addEventListener("click",()=>{activeListId=button.dataset.openList;renderShoppingList();}));
    q("#saved-shopping-lists").querySelectorAll("[data-share-list]").forEach(button=>button.addEventListener("click",async()=>{const list=lists.find(x=>x.id===button.dataset.shareList);if(!list)return;try{q("#shopping-list-summary").textContent=await shareFile("shopping-list",list,list.name||"shopping-list");}catch(error){q("#shopping-list-summary").textContent=error.message||"Sharing was cancelled or unavailable.";}}));
  };
  const renderShoppingList=()=>{
    const list=lists.find(x=>x.id===activeListId);
    const items=q("#shopping-list-items"),share=q("#shopping-share"),summary=q("#shopping-list-summary");
    if(!list){items.innerHTML='<p class="empty-state muted">Select recipes above to create a shopping list.</p>';share.disabled=true;summary.textContent="Select recipes above to create a list.";return;}
    const pantry=(list.items||[]).filter(x=>x.alreadyHave).length,bought=(list.items||[]).filter(x=>x.purchased&&!x.alreadyHave).length,toBuy=(list.items||[]).filter(x=>!x.alreadyHave&&!x.purchased).length;
    summary.textContent=toBuy+" to buy · "+pantry+" already in pantry · "+bought+" purchased";
    share.disabled=false;
    items.innerHTML=(list.items||[]).length?(list.items||[]).map(item=>'<article class="shopping-item '+(item.alreadyHave?'is-in-pantry':item.purchased?'is-purchased':'')+'"><div class="shopping-item-main"><strong>'+esc(item.name)+'</strong><small>'+esc(item.quantity)+' '+esc(item.unit)+' · '+esc(item.category||"Other")+'</small><small class="muted">For: '+esc((item.sourceRecipes||[]).join(", "))+'</small></div><label class="shopping-check"><input type="checkbox" data-pantry="'+esc(item.id)+'" '+(item.alreadyHave?'checked':'')+'> <span>In pantry</span></label><label class="shopping-check"><input type="checkbox" data-purchased="'+esc(item.id)+'" '+(item.purchased?'checked':'')+' '+(item.alreadyHave?'disabled':'')+'> <span>Bought</span></label></article>').join(""):'<p class="empty-state muted">This list has no ingredients.</p>';
    items.querySelectorAll("[data-pantry]").forEach(control=>control.addEventListener("change",async()=>{const next={...list,items:list.items.map(item=>item.id===control.dataset.pantry?{...item,alreadyHave:control.checked,purchased:control.checked?false:item.purchased}:item),updatedAt:new Date().toISOString()};await putRecord("nutrition",next);await refreshListsAndRender();}));
    items.querySelectorAll("[data-purchased]").forEach(control=>control.addEventListener("change",async()=>{const next={...list,items:list.items.map(item=>item.id===control.dataset.purchased?{...item,purchased:control.checked}:item),updatedAt:new Date().toISOString()};await putRecord("nutrition",next);await refreshListsAndRender();}));
  };
  const refreshListsAndRender=async()=>{const data=await getAllRecords("nutrition");lists=data.filter(x=>x.kind==="shopping-list").sort((a,b)=>(b.createdAt||"").localeCompare(a.createdAt||""));if(!lists.some(x=>x.id===activeListId))activeListId=lists[0]?.id||null;renderShoppingList();};
  q("#shopping-generate").addEventListener("click",async()=>{
    const selected=[...q("#shopping-recipe-choices").querySelectorAll("[data-select-recipe]:checked")].map(control=>{
      const recipe=recipes.find(x=>x.id===control.dataset.selectRecipe),servings=q('[data-recipe-servings="'+CSS.escape(control.dataset.selectRecipe)+'"]');
      return recipe?{recipe,servings:Number(servings?.value||recipe.servings||1)}:null;
    }).filter(Boolean);
    if(!selected.length){summaryMessage("Choose at least one recipe.");return;}
    const items=aggregateRecipeIngredients(selected);
    if(!items.length){summaryMessage("The selected recipes do not contain valid ingredients.");return;}
    const list={id:uid("shopping-list"),kind:"shopping-list",name:"Shopping trip · "+new Date().toLocaleDateString(),recipeNames:selected.map(x=>x.recipe.name),items,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString()};
    try{await putRecord("nutrition",list);activeListId=list.id;await refreshListsAndRender();summaryMessage("Shopping list generated. Check In pantry beside anything you already have.");}
    catch(error){summaryMessage(error.message||"Could not save the shopping list.");}
  });
  function summaryMessage(message){q("#shopping-list-summary").textContent=message;}
  q("#shopping-share").addEventListener("click",async()=>{const list=lists.find(x=>x.id===activeListId);if(!list)return;try{summaryMessage(await shareFile("shopping-list",list,list.name||"shopping-list"));}catch(error){summaryMessage(error.message||"Sharing was cancelled or unavailable.");}});
  q("#recipe-cancel-edit").addEventListener("click",resetForm);
  recipeForm.addEventListener("submit",async event=>{
    event.preventDefault();
    const name=cleanName(recipeForm.elements.name.value),servings=safeNumber(recipeForm.elements.servings.value,0.1,100),prepTime=safeNumber(recipeForm.elements.prepTime.value,0,1440),cookTime=safeNumber(recipeForm.elements.cookTime.value,0,1440);
    if(!name||servings===null||!ingredients.length){scanStatus.textContent="Enter a recipe name, valid servings and at least one ingredient.";return;}
    const record={id:editingId||uid("recipe"),kind:"recipe",name,servings,prepTime:prepTime??0,cookTime:cookTime??0,instructions:String(recipeForm.elements.instructions.value||"").trim().slice(0,5000),ingredients:ingredients.map(x=>({...x})),updatedAt:new Date().toISOString()};
    if(!editingId)record.createdAt=record.updatedAt;
    try{await putRecord("nutrition",record);resetForm();await refreshRecipes();scanStatus.textContent="Recipe saved on this device.";}
    catch(error){scanStatus.textContent=error.message||"Could not save the recipe. Your previous recipes were kept.";}
  });
  root.querySelectorAll("[data-recipe-tab]").forEach(button=>button.addEventListener("click",()=>{
    const tab=button.dataset.recipeTab;
    root.querySelectorAll("[data-recipe-tab]").forEach(b=>{const active=b===button;b.classList.toggle("primary",active);b.classList.toggle("secondary",!active);b.setAttribute("aria-pressed",String(active));});
    root.querySelectorAll("[data-recipe-panel]").forEach(panel=>panel.hidden=panel.dataset.recipePanel!==tab);
  }));
  q("#recipe-import-button").addEventListener("click",async()=>{
    const file=q("#recipe-import-file").files?.[0],status=q("#recipe-import-status");
    if(!file){status.textContent="Choose an .ofrecipe or .oflist attachment first.";return;}
    if(file.size>1024*1024){status.textContent="This share file is too large to import (maximum 1 MB).";return;}
    try{
      const data=validateRecipeShareFile(JSON.parse(await file.text()));
      const existing=await getAllRecords("nutrition");
      const collection=data.kind==="recipe"?existing.filter(x=>x.kind==="recipe"):existing.filter(x=>x.kind==="shopping-list");
      const duplicate=collection.find(x=>cleanName(x.name).toLocaleLowerCase()===cleanName(data.payload.name).toLocaleLowerCase());
      if(duplicate&&!confirm('A similar item already exists. Import another copy anyway?')){status.textContent="Import skipped; your existing item was not changed.";return;}
      const payload={...data.payload,id:uid(data.kind==="recipe"?"recipe":"shopping-list"),kind:data.kind==="recipe"?"recipe":"shopping-list",importedAt:new Date().toISOString(),createdAt:new Date().toISOString()};
      payload.name=cleanName(payload.name)||"Imported "+(data.kind==="recipe"?"recipe":"shopping list");
      if(data.kind==="recipe"){
        payload.servings=safeNumber(payload.servings,0.1,100)||1;
        payload.instructions=String(payload.instructions||"").slice(0,5000);
        payload.prepTime=safeNumber(payload.prepTime,0,1440)||0;
        payload.cookTime=safeNumber(payload.cookTime,0,1440)||0;
        payload.ingredients=payload.ingredients.map(item=>({
          id:uid("ingredient"),name:cleanName(item.name),quantity:Number(item.quantity),unit:String(item.unit||"").slice(0,20),
          category:cleanName(item.category)||"Other",barcode:String(item.barcode||"").replace(/\\D/g,"").slice(0,14),brand:cleanName(item.brand),
          nutritionPer100g:Object.fromEntries(macroKeys.map(key=>[key,safeNumber(item.nutritionPer100g?.[key],0,100000)]))
        }));
      }else{
        payload.recipeNames=Array.isArray(payload.recipeNames)?payload.recipeNames.map(cleanName).filter(Boolean).slice(0,100):[];
        payload.items=payload.items.map(item=>({
          id:uid("item"),name:cleanName(item.name),quantity:Number(item.quantity),unit:String(item.unit||"").slice(0,20),
          category:cleanName(item.category)||"Other",alreadyHave:Boolean(item.alreadyHave),purchased:Boolean(item.purchased),
          sourceRecipes:Array.isArray(item.sourceRecipes)?item.sourceRecipes.map(cleanName).filter(Boolean).slice(0,100):[]
        }));
      }
      await putRecord("nutrition",payload);
      status.textContent=(data.kind==="recipe"?"Recipe":"Shopping list")+" imported and saved on this device.";
      q("#recipe-import-file").value="";
      await refreshRecipes();await refreshListsAndRender();
    }catch(error){status.textContent=error.message||"This file could not be imported. No data was added.";}
  });
  await refreshRecipes();
  await refreshListsAndRender();
  renderIngredientPreview();
}
