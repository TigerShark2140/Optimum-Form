import test from "node:test";
import assert from "node:assert/strict";
import { webcrypto } from "node:crypto";
import { encryptAppBackup, decryptAppBackup } from "../src/modules/backup.js";
Object.defineProperty(globalThis,"crypto",{value:webcrypto,configurable:true});
const records={
 settings:[{id:"profile",value:{units:"metric"}}],
 workouts:[{id:"workout-1",sets:[{reps:8}]}],
 schedule:[],nutrition:[],kegel:[],edging:[],
 progress:[{id:"measurement-1",value:0},{id:"photo-1",kind:"progress-photo",dataUrl:"data:image/jpeg;base64,QUJD"}]
};
test("encrypted Original backups round-trip and reject wrong passphrases, tampering and foreign app payloads",async()=>{
 const passphrase="a sufficiently long test passphrase";
 const payload={app:"Optimum Form",version:1,createdAt:"2026-12-11T12:00:00.000Z",records};
 const envelope=await encryptAppBackup(payload,passphrase);
 const restored=await decryptAppBackup(envelope,passphrase);
 assert.equal(restored.app,"Optimum Form");
 assert.deepEqual(restored.records,records);
 await assert.rejects(()=>decryptAppBackup(envelope,"a different sufficiently long passphrase"),/Unable to decrypt/);
 const tampered={...envelope,ciphertext:(envelope.ciphertext[0]==="0"?"1":"0")+envelope.ciphertext.slice(1)};
 await assert.rejects(()=>decryptAppBackup(tampered,passphrase),/Unable to decrypt/);
 const foreign=await encryptAppBackup({...payload,app:"Optimum Form HER"},passphrase);
 await assert.rejects(()=>decryptAppBackup(foreign,passphrase),/Backup contents are invalid/);
 await assert.rejects(()=>encryptAppBackup(payload,"short"),/at least 12 characters/);
});
