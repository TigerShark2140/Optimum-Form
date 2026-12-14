const ITERATIONS=310000;
const MAX_BACKUP_FILE_BYTES=25*1024*1024;
const encoder=new TextEncoder();
const decoder=new TextDecoder();
const toHex=value=>Array.from(new Uint8Array(value),byte=>byte.toString(16).padStart(2,"0")).join("");
const fromHex=value=>{
 if(typeof value!=="string"||value.length%2!==0||!/^[0-9a-f]+$/i.test(value))throw new Error("Backup file is invalid.");
 return new Uint8Array(value.match(/.{2}/g).map(pair=>parseInt(pair,16)));
};
async function keyFromPassphrase(passphrase,salt){
 if(typeof passphrase!=="string"||passphrase.length<12)throw new Error("Use a backup passphrase of at least 12 characters.");
 const material=await crypto.subtle.importKey("raw",encoder.encode(passphrase),"PBKDF2",false,["deriveKey"]);
 return crypto.subtle.deriveKey({name:"PBKDF2",hash:"SHA-256",salt,iterations:ITERATIONS},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
export async function encryptEdgingBackup(payload,passphrase){
 if(!globalThis.crypto?.subtle)throw new Error("Secure encryption is not supported in this browser.");
 const plaintext=encoder.encode(JSON.stringify(payload));
 if(plaintext.byteLength*2+1024>MAX_BACKUP_FILE_BYTES)throw new Error("This backup would exceed the 25 MB file limit.");
 const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
 const key=await keyFromPassphrase(passphrase,salt);
 const ciphertext=await crypto.subtle.encrypt({name:"AES-GCM",iv},key,plaintext);
 const envelope={format:"optimum-form-edging-backup",version:1,kdf:"PBKDF2-SHA-256",iterations:ITERATIONS,cipher:"AES-256-GCM",salt:toHex(salt),iv:toHex(iv),ciphertext:toHex(ciphertext),createdAt:new Date().toISOString()};
 if(encoder.encode(JSON.stringify(envelope)).byteLength>MAX_BACKUP_FILE_BYTES)throw new Error("This backup would exceed the 25 MB file limit.");
 return envelope;
}
export async function decryptEdgingBackup(envelope,passphrase){
 let serialized;
 try{serialized=JSON.stringify(envelope);}catch{throw new Error("Backup file is invalid.");}
 if(typeof serialized!=="string"||encoder.encode(serialized).byteLength>MAX_BACKUP_FILE_BYTES)throw new Error("This backup is larger than the 25 MB safety limit.");
 if(!envelope||envelope.format!=="optimum-form-edging-backup"||envelope.version!==1||envelope.kdf!=="PBKDF2-SHA-256"||envelope.cipher!=="AES-256-GCM"||envelope.iterations!==ITERATIONS)throw new Error("This is not a supported Personal Training backup file.");
 if(!globalThis.crypto?.subtle)throw new Error("Secure decryption is not supported in this browser.");
 try{
  const salt=fromHex(envelope.salt),iv=fromHex(envelope.iv),ciphertext=fromHex(envelope.ciphertext);
  if(salt.length!==16||iv.length!==12)throw new Error("Backup metadata is invalid.");
  const key=await keyFromPassphrase(passphrase,salt);
  const plaintext=await crypto.subtle.decrypt({name:"AES-GCM",iv},key,ciphertext);
  const payload=JSON.parse(decoder.decode(plaintext));
  if(payload?.app!=="Optimum Form"||payload?.section!=="Edging"||payload?.version!==1||!Array.isArray(payload.records))throw new Error("Backup contents are invalid.");
  const ids=new Set();
  if(payload.records.some(record=>!record||typeof record!=="object"||Array.isArray(record)||Object.getPrototypeOf(record)!==Object.prototype||typeof record.id!=="string"||!record.id||typeof record.kind!=="string"||!record.kind||ids.has(record.id)||(ids.add(record.id),false)))throw new Error("Backup records are invalid.");
  return payload;
 }catch(error){if(error.message==="Backup contents are invalid."||error.message==="Backup records are invalid.")throw error;throw new Error("Unable to decrypt this backup. Check the passphrase and file.");}
}
