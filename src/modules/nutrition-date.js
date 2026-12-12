export function parseNutritionDate(value){
 if(typeof value!=="string")return null;
 const match=/^(\\d{4})-(\\d{2})-(\\d{2})$/.exec(value);
 if(!match)return null;
 const year=Number(match[1]),month=Number(match[2]),day=Number(match[3]);
 const date=new Date(0);
 date.setFullYear(year,month-1,day);
 date.setHours(12,0,0,0);
 return date.getFullYear()===year&&date.getMonth()+1===month&&date.getDate()===day?date:null;
}
