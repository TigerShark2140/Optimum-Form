// Compact offline starter catalogue. Values are per 100 g; null means not supplied.
// Generic reference foods based on USDA FoodData Central SR Legacy records.
export const FOOD_DATABASE_SOURCE = "USDA FoodData Central, SR Legacy (generic foods)";
export const FOOD_DATABASE = [
 {id:"banana-raw",name:"Banana, raw",fdcId:"173944",values:{calories:89,protein:1.09,carbs:22.84,fat:0.33,fibre:2.6,water:null,calcium:5,iron:0.26,potassium:358,sodium:1,magnesium:27,vitaminC:8.7,vitaminD:null,vitaminB12:null,folate:20}},
 {id:"egg-boiled",name:"Egg, whole, hard-boiled",fdcId:"173424",values:{calories:155,protein:12.58,carbs:1.12,fat:10.61,fibre:0,water:null,calcium:50,iron:1.19,potassium:126,sodium:124,magnesium:10,vitaminC:0,vitaminD:2.2,vitaminB12:1.11,folate:44}},
 {id:"oats-dry",name:"Oats, dry",fdcId:"173904",values:{calories:379,protein:13.15,carbs:67.7,fat:6.52,fibre:10.1,water:null,calcium:52,iron:4.25,potassium:362,sodium:6,magnesium:138,vitaminC:null,vitaminD:null,vitaminB12:null,folate:32}},
 {id:"lentils-boiled",name:"Lentils, boiled",fdcId:"172421",values:{calories:116,protein:9.02,carbs:20.13,fat:0.38,fibre:7.9,water:null,calcium:19,iron:3.33,potassium:369,sodium:2,magnesium:36,vitaminC:1.5,vitaminD:null,vitaminB12:null,folate:181}},
 {id:"chicken-roasted",name:"Chicken breast, roasted",fdcId:"171477",values:{calories:165,protein:31,carbs:0,fat:3.6,fibre:0,water:null,calcium:15,iron:1,potassium:256,sodium:74,magnesium:29,vitaminC:0,vitaminD:0.1,vitaminB12:0.34,folate:4}},
 {id:"blueberries-raw",name:"Blueberries, raw",fdcId:"171711",values:{calories:57,protein:0.74,carbs:14.49,fat:0.33,fibre:2.4,water:null,calcium:6,iron:0.28,potassium:77,sodium:1,magnesium:6,vitaminC:9.7,vitaminD:null,vitaminB12:null,folate:6}},
 {id:"broccoli-boiled",name:"Broccoli, boiled",fdcId:"170379",values:{calories:35,protein:2.38,carbs:7.18,fat:0.41,fibre:3.3,water:null,calcium:40,iron:0.67,potassium:293,sodium:41,magnesium:21,vitaminC:64.9,vitaminD:null,vitaminB12:null,folate:108}},
 {id:"rice-white-cooked",name:"White rice, cooked",fdcId:"168878",values:{calories:130,protein:2.69,carbs:28.17,fat:0.28,fibre:0.4,water:null,calcium:10,iron:0.2,potassium:35,sodium:1,magnesium:12,vitaminC:0,vitaminD:null,vitaminB12:null,folate:3}},
 {id:"salmon-cooked",name:"Salmon, cooked",fdcId:"175168",values:{calories:206,protein:22.1,carbs:0,fat:12.35,fibre:0,water:null,calcium:15,iron:0.34,potassium:384,sodium:61,magnesium:30,vitaminC:0,vitaminD:13,vitaminB12:3.2,folate:25}},
 {id:"apple-raw",name:"Apple, with skin, raw",fdcId:"171688",values:{calories:52,protein:0.26,carbs:13.81,fat:0.17,fibre:2.4,water:null,calcium:6,iron:0.12,potassium:107,sodium:1,magnesium:5,vitaminC:4.6,vitaminD:null,vitaminB12:null,folate:3}},

 // Additional generic foods; values are per 100 g and only recorded nutrients are populated.
 // USDA FoodData Central SR Legacy: baked potato (170093), baked sweet potato (168483), smooth unsalted peanut butter (172470).
 {id:"potato-baked",name:"Potato, baked, flesh and skin",fdcId:"170093",values:{calories:93,protein:2.5,carbs:21.15,fat:0.13,fibre:2.2,water:null,calcium:15,iron:1.08,potassium:535,sodium:10,magnesium:28,vitaminC:9.6,vitaminD:0,vitaminB12:0,folate:28}},
 {id:"sweet-potato-baked",name:"Sweet potato, baked, flesh",fdcId:"168483",values:{calories:90,protein:2.01,carbs:20.7,fat:0.15,fibre:3.3,water:null,calcium:38,iron:0.69,potassium:475,sodium:36,magnesium:27,vitaminC:19.6,vitaminD:0,vitaminB12:0,folate:6}},
 {id:"peanut-butter-unsalted",name:"Peanut butter, smooth, without salt",fdcId:"172470",values:{calories:598,protein:22.2,carbs:22.3,fat:51.4,fibre:5,water:null,calcium:49,iron:1.74,potassium:558,sodium:17,magnesium:168,vitaminC:0,vitaminD:null,vitaminB12:null,folate:null}},

 // Additional common protein and dairy choices; values are per 100 g.
 // USDA SR Legacy references: tuna, light canned in water without salt (171986);
 // Greek yogurt, plain nonfat (170894); 2% milk without added vitamins A/D (172205).
 // Sources: https://rawpawiq.com/ingredient/fish-tuna-light-canned-in-water-without-salt-171986
 // https://batchbase.com.au/usda-foods/170894
 // https://food.openblog.com/food/milk-reduced-fat-fluid-2-milkfat-without-added-vitamin-a-and-vitamin-d
 {id:"tuna-light-water",name:"Tuna, light, canned in water, no salt, drained",fdcId:"171986",values:{calories:116,protein:25.5,carbs:0,fat:0.82,fibre:0,water:null,calcium:11,iron:1.53,potassium:237,sodium:50,magnesium:27,vitaminC:null,vitaminD:null,vitaminB12:2.99,folate:4}},
 {id:"greek-yogurt-nonfat",name:"Greek yogurt, plain, nonfat",fdcId:"170894",values:{calories:59,protein:10.2,carbs:3.6,fat:0.39,fibre:0,water:null,calcium:null,iron:null,potassium:null,sodium:36,magnesium:null,vitaminC:null,vitaminD:null,vitaminB12:null,folate:null}},
 {id:"milk-two-percent",name:"Milk, 2%, without added vitamins A and D",fdcId:"172205",values:{calories:50,protein:3.3,carbs:4.8,fat:2,fibre:0,water:null,calcium:120,iron:0.02,potassium:140,sodium:47,magnesium:11,vitaminC:0.2,vitaminD:0,vitaminB12:0.53,folate:5}},

 // Expanded everyday staples. Values are per 100 g; only verified nutrients are populated.
 // USDA SR Legacy FDC records: black beans 173735; chickpeas 173757; quinoa 168917;
 // almonds 170567; avocado 171705; turkey breast 171496; cottage cheese 173417;
 // 93% lean cooked ground beef 174755.
 {id:"black-beans-boiled",name:"Black beans, boiled without salt",fdcId:"173735",values:{calories:132,protein:8.86,carbs:23.71,fat:0.54,fibre:8.7,water:65.74,calcium:27,iron:2.1,potassium:355,sodium:1,magnesium:null,vitaminC:null,vitaminD:null,vitaminB12:null,folate:null}},
 {id:"chickpeas-boiled",name:"Chickpeas, boiled without salt",fdcId:"173757",values:{calories:164,protein:8.86,carbs:27.4,fat:2.59,fibre:7.6,water:null,calcium:null,iron:null,potassium:null,sodium:null,magnesium:null,vitaminC:null,vitaminD:null,vitaminB12:null,folate:null}},
 {id:"quinoa-cooked",name:"Quinoa, cooked",fdcId:"168917",values:{calories:120,protein:4.4,carbs:21.3,fat:1.9,fibre:2.8,water:null,calcium:null,iron:null,potassium:null,sodium:null,magnesium:null,vitaminC:null,vitaminD:null,vitaminB12:null,folate:null}},
 {id:"almonds-raw",name:"Almonds, raw",fdcId:"170567",values:{calories:579,protein:21.2,carbs:21.6,fat:49.9,fibre:12.5,water:null,calcium:null,iron:null,potassium:null,sodium:null,magnesium:null,vitaminC:null,vitaminD:null,vitaminB12:null,folate:null}},
 {id:"avocado-raw",name:"Avocado, raw",fdcId:"171705",values:{calories:160,protein:2,carbs:8.53,fat:14.7,fibre:6.7,water:null,calcium:null,iron:null,potassium:null,sodium:null,magnesium:null,vitaminC:null,vitaminD:null,vitaminB12:null,folate:null}},
 {id:"turkey-breast-roasted",name:"Turkey breast, roasted, skinless",fdcId:"171496",values:{calories:147,protein:30.1,carbs:null,fat:null,fibre:null,water:null,calcium:null,iron:null,potassium:null,sodium:null,magnesium:null,vitaminC:null,vitaminD:null,vitaminB12:null,folate:null}},
 {id:"cottage-cheese-one-percent",name:"Cottage cheese, 1% milkfat",fdcId:"173417",values:{calories:72,protein:12.4,carbs:null,fat:null,fibre:null,water:null,calcium:null,iron:null,potassium:null,sodium:null,magnesium:null,vitaminC:null,vitaminD:null,vitaminB12:null,folate:null}},
 {id:"ground-beef-93-cooked",name:"Ground beef, 93% lean, pan-browned",fdcId:"174755",values:{calories:209,protein:28.9,carbs:null,fat:null,fibre:null,water:null,calcium:null,iron:null,potassium:null,sodium:null,magnesium:null,vitaminC:null,vitaminD:null,vitaminB12:null,folate:null}},

];

// Forgiving local search: token prefixes and common singular/plural forms work offline.
const foodSearchToken = value => {
 const token=String(value||"").toLocaleLowerCase().replace(/[^\p{L}\p{N}]/gu,"");
 if(token.length>4&&token.endsWith("ies"))return token.slice(0,-3)+"y";
 if(token.length>4&&token.endsWith("es"))return token.slice(0,-2);
 if(token.length>3&&token.endsWith("s"))return token.slice(0,-1);
 return token;
};
export function searchFoodDatabase(query, foods = FOOD_DATABASE) {
 const tokens=String(query||"").trim().toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
 if(!tokens.length)return [...foods];
 const wanted=tokens.map(foodSearchToken).filter(term=>term.length>1);
 if(!wanted.length)return [...foods];
 return foods.filter(food=>{
  const nameTokens=String(food?.name||"").toLocaleLowerCase().match(/[\p{L}\p{N}]+/gu)||[];
  return wanted.every(term=>nameTokens.some(candidate=>{
   const normalized=foodSearchToken(candidate);
   return normalized.startsWith(term)||term.startsWith(normalized);
  }));
 });
}

export function validateFoodDatabase(foods = FOOD_DATABASE) {
 const errors = [], ids = new Set(), references = new Set();
 if (!Array.isArray(foods)) return ["Food catalogue must be an array."];
 for (const [index, food] of foods.entries()) {
  const label = "Food at index " + index;
  if (!food || typeof food !== "object") { errors.push(label + " is not a record."); continue; }
  if (typeof food.id !== "string" || !food.id.trim()) errors.push(label + " has no stable ID.");
  else if (ids.has(food.id)) errors.push(label + " duplicates ID " + food.id + ".");
  else ids.add(food.id);
  if (typeof food.name !== "string" || !food.name.trim()) errors.push(label + " has no display name.");
  if (!String(food.fdcId || "").length || ![...String(food.fdcId)].every(character => character >= "0" && character <= "9")) errors.push(label + " has no valid USDA reference ID.");
  else if (references.has(String(food.fdcId))) errors.push(label + " duplicates USDA reference " + food.fdcId + ".");
  else references.add(String(food.fdcId));
  if (!food.values || typeof food.values !== "object" || Array.isArray(food.values)) { errors.push(label + " has no nutrient values object."); continue; }
  for (const [nutrient, value] of Object.entries(food.values)) {
   if (value !== null && (!Number.isFinite(value) || value < 0)) errors.push(label + " has an invalid " + nutrient + " value.");
  }
 }
 return errors;
}
