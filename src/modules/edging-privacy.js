const ITERATIONS=210000;
const encoder=new TextEncoder();
const hex=bytes=>Array.from(new Uint8Array(bytes),value=>value.toString(16).padStart(2,"0")).join("");
const bytes=value=>new Uint8Array(value.match(/.{2}/g).map(pair=>parseInt(pair,16)));

async function derive(pin,salt){
 const material=await crypto.subtle.importKey("raw",encoder.encode(pin),"PBKDF2",false,["deriveBits"]);
 return crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt,iterations:ITERATIONS},material,256);
}
export async function createPrivacyCredential(pin){
 if(!/^\d{6}$/.test(String(pin)))throw new Error("Use a six-digit PIN.");
 if(!globalThis.crypto?.subtle)throw new Error("This browser does not support the secure local PIN feature.");
 const salt=crypto.getRandomValues(new Uint8Array(16));
 return {salt:hex(salt),hash:hex(await derive(String(pin),salt)),iterations:ITERATIONS,version:1};
}
export async function verifyPrivacyCredential(pin,credential){
 if(!credential?.salt||!credential?.hash||!/^\\d{6}$/.test(String(pin))||!globalThis.crypto?.subtle)return false;
 try{
  if(typeof credential.salt!=="string"||!/^(?:[0-9a-f]{2}){16}$/i.test(credential.salt))return false;
  if(typeof credential.hash!=="string"||!/^(?:[0-9a-f]{2}){32}$/i.test(credential.hash))return false;
  if(credential.version!==1||credential.iterations!==ITERATIONS)return false;
  const actual=hex(await derive(String(pin),bytes(credential.salt)));
  if(actual.length!==credential.hash.length)return false;
  let difference=0;
  for(let i=0;i<actual.length;i++)difference|=actual.charCodeAt(i)^credential.hash.charCodeAt(i);
  return difference===0;
 }catch{
  return false;
 }
}
