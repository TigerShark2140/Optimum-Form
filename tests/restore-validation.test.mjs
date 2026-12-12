import test from "node:test";
import assert from "node:assert/strict";
import { STORE_NAMES, validateRestoreRecords } from "../src/core/database.js";

const validRecords=()=>Object.fromEntries(STORE_NAMES.map(name=>[name,[{id:name+"-record",value:1}]]));
test("restore validation requires every known store and rejects unknown stores",()=>{
 const missing=validRecords();delete missing[STORE_NAMES[0]];
 assert.throws(()=>validateRestoreRecords(missing),/incomplete|invalid/i);
 const extra=validRecords();extra.unexpected=[];
 assert.throws(()=>validateRestoreRecords(extra),/incomplete|invalid/i);
});
test("restore validation rejects duplicate, blank, non-string and unsafe record IDs",()=>{
 for(const records of [
  [{id:"same"},{id:"same"}],
  [{id:""}],
  [{id:7}],
  [null],
  [[]],
  [new Date()]
 ]){
  const payload=validRecords();payload[STORE_NAMES[0]]=records;
  assert.throws(()=>validateRestoreRecords(payload),/invalid/i);
 }
});
test("restore validation accepts ordinary and null-prototype records without mutating input",()=>{
 const payload=validRecords(),safe=Object.assign(Object.create(null),{id:"safe-record",value:0});
 payload[STORE_NAMES[0]]=[safe];
 const normalized=validateRestoreRecords(payload);
 assert.equal(normalized[STORE_NAMES[0]][0].id,"safe-record");
 assert.equal(normalized[STORE_NAMES[0]][0].value,0);
 assert.equal(payload[STORE_NAMES[0]][0],safe);
});
test("restore validation strips device-only photo privacy credentials",()=>{
 const payload=validRecords();payload.settings.push({id:"photo-library-privacy",hash:"device-only"});
 const normalized=validateRestoreRecords(payload);
 assert.equal(normalized.settings.some(record=>record.id==="photo-library-privacy"),false);
});
