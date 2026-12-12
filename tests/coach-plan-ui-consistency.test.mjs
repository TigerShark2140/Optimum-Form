import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
const read=path=>readFile(new URL(path,import.meta.url),"utf8");

test("Optimum Form identifies Coach Plan as a manual ChatGPT file import",async()=>{
 const [app,index,coach]=await Promise.all([
  read("../src/app.js"),read("../index.html"),read("../src/modules/ai-coach.js")
 ]);
 assert.match(index,/ChatGPT Coach Plan/);
 assert.match(app,/"ai-coach":"ChatGPT Coach Plan"/);
 assert.match(app,/renderAiCoach,main,"ChatGPT Coach Plan"/);
 assert.match(coach,/Manual one-way import/);
 assert.match(coach,/does not contain a chat window or connect to an AI service/);
 assert.doesNotMatch(index,/AI Personal Coach|secure AI connection|data-sharing choices/i);
});
