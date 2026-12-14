import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
const here=dirname(fileURLToPath(import.meta.url));
const read=path=>readFile(resolve(here,path),"utf8");

test("martial arts hub opens dedicated pages for all seven styles",async()=>{
 const module=await read("../src/modules/self-defence.js");
 for(const style of ["Boxing","Kickboxing","Karate","Taekwondo","Judo","Brazilian Jiu-Jitsu","Kung Fu"])assert.ok(module.includes('name:"'+style+'"'),"Missing style: "+style);
 for(const feature of ["function renderStyle(root, style)","Techniques and individual moves","Forms and structured sequences","data-open-style=","data-back-styles","function renderStyle(root, style)","Training progression","Techniques and individual moves","Forms and structured sequences"])assert.ok(module.includes(feature),feature);
});
test("every martial art includes progression, individual techniques and forms or structured sequences",async()=>{
 const module=await read("../src/modules/self-defence.js");
 const data=module.slice(module.indexOf("const disciplines = ["),module.indexOf("const esc"));
 for(const style of ["boxing","kickboxing","karate","taekwondo","judo","bjj","kung-fu"]){
  const start=data.indexOf('id:"'+style+'"');assert.ok(start>=0,"Missing "+style);
  const next=data.indexOf('\n{id:',start+1);const section=data.slice(start,next<0?data.length:next);
  for(const feature of ["progression:","techniques:","forms:"])assert.ok(section.includes(feature),style+" missing "+feature);
 }
});
test("martial arts pages clearly restrict higher-risk practice to supervised instruction",async()=>{
 const module=await read("../src/modules/self-defence.js");
 for(const phrase of ["Do not practise throws, breakfalls, joint locks, submissions, sparring or impact work alone.","Partner practice must be consensual, controlled and directly supervised.","Written guidance cannot replace in-person coaching."])assert.ok(module.includes(phrase));
});

test("each martial arts style renders dedicated offensive, defensive and forms libraries with photo controls",async()=>{
 const module=await read("../src/modules/self-defence.js");
 for(const feature of ["Offensive techniques","Defensive techniques","Hand strikes","Kicks","Throws & flips","Grappling","Blocks & parries","Rolls, breakfalls & evasions","Holds, escapes & protective positions","Practice forms & multi-step sequences","Choose / Record 3–5 sec video","martial-arts-photo","data-ma-open"])assert.ok(module.includes(feature),"Missing feature: "+feature);
});
test("martial arts photos are included in validated local backups",async()=>{
 const database=await read("../src/core/database.js");
 assert.ok(database.includes('"martial-arts-photo"'));
});

test("martial arts technique and form details support looping short local videos",async()=>{
 const module=await read("../src/modules/self-defence.js");
 for(const feature of ["martial-arts-video:","Choose / Record 3–5 sec video","autoplay muted loop playsinline","capture=\"environment\"","approximately 3–5 seconds long","data-ma-video-reset"])assert.ok(module.includes(feature),"Missing feature: "+feature);
});
test("martial arts videos are validated and retained in local backups",async()=>{
 const database=await read("../src/core/database.js");
 assert.ok(database.includes('"martial-arts-video"'));
 assert.ok(database.includes("8500000"));
 assert.ok(database.includes("data:video"));
});
