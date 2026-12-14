import test from "node:test";
import assert from "node:assert/strict";
import { aggregateRecipeIngredients, validateRecipeShareFile } from "../src/modules/recipe-centre.js";

test("shopping list combines matching ingredients and scales recipe servings",()=>{
  const recipes=[
    {recipe:{name:"Oats",servings:2,ingredients:[{name:"Rolled oats",quantity:100,unit:"g"},{name:"Milk",quantity:200,unit:"ml"}]},servings:4},
    {recipe:{name:"Porridge",servings:1,ingredients:[{name:"rolled oats",quantity:50,unit:"g"},{name:"Banana",quantity:1,unit:"each"}]},servings:1}
  ];
  const items=aggregateRecipeIngredients(recipes);
  const oats=items.find(x=>x.name.toLowerCase()==="rolled oats");
  assert.equal(oats.quantity,250);
  assert.deepEqual(oats.sourceRecipes.sort(),["Oats","Porridge"]);
  assert.equal(items.find(x=>x.name==="Milk").quantity,400);
});

test("share-file validation accepts supported recipes and lists",()=>{
  const recipe={format:"optimum-form-share",version:1,kind:"recipe",payload:{name:"Soup",ingredients:[{name:"Carrot",quantity:2,unit:"each"}]}};
  assert.equal(validateRecipeShareFile(recipe),recipe);
  const list={format:"optimum-form-share",version:1,kind:"shopping-list",payload:{items:[{name:"Milk",quantity:1}]}};
  assert.equal(validateRecipeShareFile(list),list);
});

test("share-file validation rejects malformed or unsafe data",()=>{
  assert.throws(()=>validateRecipeShareFile({format:"other",version:1,kind:"recipe",payload:{}}));
  assert.throws(()=>validateRecipeShareFile({format:"optimum-form-share",version:1,kind:"recipe",payload:{name:"Soup",ingredients:[{name:"Carrot",quantity:-1,unit:"each"}]}}));
});
