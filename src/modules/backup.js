import { STORE_NAMES, getAllRecords, restoreRecords, validateRestoreRecords } from "../core/database.js";
const ITERATIONS=310000, MAX_BACKUP_FILE_BYTES=25*1024*1024, encoder=new TextEncoder(), decoder=new TextDecoder();
const toHex=bytes=>Array.from(bytes,value=>value.toString(16).padStart(2,"0")).join("");
const fromHex=value=>{if(typeof value!=="string"||value.length%2||!/^[0-9a-f]+$/i.test(value))throw new Error("Backup file is invalid.");return new Uint8Array(value.match(/.{2}/g).map(pair=>parseInt(pair,16)));};
async function deriveKey(passphrase,salt){
 if(typeof passphrase!=="string"||passphrase.length<12)throw new Error("Use a backup passphrase of at least 12 characters.");
 if(!globalThis.crypto?.subtle)throw new Error("Secure encryption is not supported in this browser.");
 const material=await globalThis.crypto.subtle.importKey("raw",encoder.encode(passphrase),"PBKDF2",false,["deriveKey"]);
 return globalThis.crypto.subtle.deriveKey({name:"PBKDF2",hash:"SHA-256",salt,iterations:ITERATIONS},material,{name:"AES-GCM",length:256},false,["encrypt","decrypt"]);
}
export async function encryptAppBackup(payload,passphrase){
 if(!globalThis.crypto?.subtle||typeof globalThis.crypto.getRandomValues!=="function")throw new Error("Secure encryption is unavailable. Open Optimum Form from its HTTPS address in Safari, then try again.");
 const plaintext=encoder.encode(JSON.stringify(payload));
 if(plaintext.byteLength*2+1024>MAX_BACKUP_FILE_BYTES)throw new Error("This backup would exceed the 25 MB file limit. Remove some older progress photos or records before creating it.");
 const salt=globalThis.crypto.getRandomValues(new Uint8Array(16)),iv=globalThis.crypto.getRandomValues(new Uint8Array(12)),key=await deriveKey(passphrase,salt);
 const ciphertext=await globalThis.crypto.subtle.encrypt({name:"AES-GCM",iv},key,plaintext);
 const envelope={format:"optimum-form-app-backup",version:1,kdf:"PBKDF2-SHA-256",iterations:ITERATIONS,cipher:"AES-256-GCM",salt:toHex(salt),iv:toHex(iv),ciphertext:toHex(new Uint8Array(ciphertext)),createdAt:new Date().toISOString()};
 if(encoder.encode(JSON.stringify(envelope)).byteLength>MAX_BACKUP_FILE_BYTES)throw new Error("This backup would exceed the 25 MB file limit. Remove some older progress photos or records before creating it.");
 return envelope;
}
export async function decryptAppBackup(envelope,passphrase){
 let serialized;
 try{serialized=JSON.stringify(envelope);}catch{throw new Error("Backup file is invalid.");}
 if(typeof serialized!=="string"||encoder.encode(serialized).byteLength>MAX_BACKUP_FILE_BYTES)throw new Error("This backup is larger than the 25 MB safety limit.");
 if(!envelope||envelope.format!=="optimum-form-app-backup"||envelope.version!==1||envelope.kdf!=="PBKDF2-SHA-256"||envelope.iterations!==ITERATIONS||envelope.cipher!=="AES-256-GCM")throw new Error("This is not a supported Optimum Form backup file.");
 try{
  const salt=fromHex(envelope.salt),iv=fromHex(envelope.iv),ciphertext=fromHex(envelope.ciphertext);
  if(salt.length!==16||iv.length!==12||ciphertext.length<16)throw new Error("Backup metadata is invalid.");
  const key=await deriveKey(passphrase,salt),plaintext=await globalThis.crypto.subtle.decrypt({name:"AES-GCM",iv},key,ciphertext),payload=JSON.parse(decoder.decode(plaintext));
  if(payload?.app!=="Optimum Form"||payload?.version!==1||!payload.records||typeof payload.records!=="object")throw new Error("Backup contents are invalid.");
  try{payload.records=validateRestoreRecords(payload.records);}catch{throw new Error("Backup records are invalid.");}
  return payload;
 }catch(error){if(["Backup contents are invalid.","Backup records are invalid."].includes(error.message))throw error;throw new Error("Unable to decrypt this backup. Check the passphrase and file.");}
}
export function summarizeBackupContents(recordsByStore){
 const counts=Object.fromEntries(STORE_NAMES.map(name=>[name,Array.isArray(recordsByStore?.[name])?recordsByStore[name].length:0]));
 return {counts,total:Object.values(counts).reduce((sum,count)=>sum+count,0)};
}
async function collectBackupRecords(){
 const entries=await Promise.all(STORE_NAMES.map(async name=>[name,await getAllRecords(name)])),records=Object.fromEntries(entries);
 records.settings=records.settings.filter(record=>!["edging-privacy","photo-library-privacy"].includes(record.id));return validateRestoreRecords(records);
}
export function renderBackup(root){
 if(!root)return;
 root.innerHTML=`<section class="settings-group backup-centre"><h3>Backup & Restore</h3>
 <p class="muted small-copy">Create an encrypted backup of your Optimum Form records and save it to the Files app. Includes workouts, schedules, nutrition, progress, settings and Personal Training records.</p>
 <p class="muted small-copy">AES-256-GCM encryption protects the backup. Your six-digit Personal Training and Photo Library privacy PINs are device-specific and are never exported or replaced. Backup files are limited to 25 MB so every exported file can be restored by this app.</p>
 <label class="backup-field">Backup passphrase<input id="app-backup-passphrase" type="password" minlength="12" autocomplete="new-password" placeholder="At least 12 characters"></label>
 <label class="backup-field">Confirm backup passphrase<input id="app-backup-passphrase-confirm" type="password" minlength="12" autocomplete="new-password" placeholder="Re-enter the same passphrase"></label>
 <button class="button primary" id="app-backup-export" type="button">Create encrypted backup</button><div class="backup-divider"></div>
 <label class="backup-field">Choose backup file<input id="app-backup-file" type="file" accept=".json,application/json"></label>
 <label class="backup-field">Restore method<select id="app-backup-mode"><option value="merge">Merge — keep existing records</option><option value="replace">Replace — restore backup contents</option></select></label>
 <button class="button secondary" id="app-backup-import" type="button">Restore backup</button>
 <p class="muted small-copy">Merge skips records whose IDs already exist. Replace clears app records before restoring the backup, but preserves this device's Personal Training privacy lock. Keep your passphrase safe; it cannot be recovered.</p>
 <p class="backup-status" id="app-backup-status" role="status" aria-live="polite">Backup files are encrypted before they leave this device.</p></section>`;
 const passphrase=root.querySelector("#app-backup-passphrase"),passphraseConfirm=root.querySelector("#app-backup-passphrase-confirm"),fileInput=root.querySelector("#app-backup-file"),status=root.querySelector("#app-backup-status"),exportButton=root.querySelector("#app-backup-export"),importButton=root.querySelector("#app-backup-import");
 exportButton.addEventListener("click",async()=>{
  exportButton.disabled=true;
  try{
   if(passphrase.value!==passphraseConfirm.value)throw new Error("The passphrases do not match. Re-enter them before creating your backup.");
   status.textContent="Preparing encrypted backup…";
   const payload={app:"Optimum Form",version:1,createdAt:new Date().toISOString(),records:await collectBackupRecords()},envelope=await encryptAppBackup(payload,passphrase.value);
   const blob=new Blob([JSON.stringify(envelope)],{type:"application/json"}),url=URL.createObjectURL(blob),link=document.createElement("a");
   link.href=url;link.download="optimum-form-backup-"+new Date().toISOString().slice(0,10)+".json";document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),60000);
   status.textContent="Encrypted backup download requested. Check your browser Downloads (or Files on iPhone/iPad) to confirm the file was saved.";
  }catch(error){status.textContent=error.message||"Could not create the backup.";}finally{passphrase.value="";passphraseConfirm.value="";exportButton.disabled=false;}
 });
 importButton.addEventListener("click",async()=>{
  const file=fileInput.files?.[0];if(!file){passphrase.value="";passphraseConfirm.value="";status.textContent="Choose a backup file first. The passphrase was cleared.";return;}
  if(file.size>MAX_BACKUP_FILE_BYTES){passphrase.value="";passphraseConfirm.value="";fileInput.value="";status.textContent="This backup is larger than the 25 MB safety limit. The selected file and passphrase were cleared.";return;}
  const mode=root.querySelector("#app-backup-mode").value;
  importButton.disabled=true;
  try{
   status.textContent="Reading and decrypting backup…";
   const payload=await decryptAppBackup(JSON.parse(await file.text()),passphrase.value);
   const preview=summarizeBackupContents(payload.records);
   const detail=STORE_NAMES.map(name=>name+": "+preview.counts[name]).join("\n");
   const created=payload.createdAt?new Date(payload.createdAt):null;
   const createdLabel=created&&!Number.isNaN(created.getTime())?created.toLocaleString():"date not recorded";
   status.textContent="Backup verified · "+preview.total+" records · Created "+createdLabel+". "+detail.replaceAll("\n"," · ");
   if(mode==="replace"&&!window.confirm("Verified backup: "+preview.total+" records.\nCreated: "+createdLabel+".\n\n"+detail+"\n\nReplace all current Optimum Form records with this backup? This cannot be undone. The current device's Personal Training privacy lock will be preserved."))return;
   const result=await restoreRecords(payload.records,mode);
   status.textContent=mode==="merge"?"Backup merged. "+result.inserted+" new records added; "+result.skipped+" existing records skipped.":"Backup restored. "+result.inserted+" records restored. Device privacy lock preserved.";
  }catch(error){status.textContent=error.message||"Could not restore this backup.";}finally{passphrase.value="";passphraseConfirm.value="";fileInput.value="";importButton.disabled=false;}
 });
}
