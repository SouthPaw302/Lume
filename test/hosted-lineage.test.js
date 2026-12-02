"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {generate,select,seal,seedFor}=require("../src/evolution/hosted-lineage");
const {evaluate}=require("../src/evolution/hosted-replay");
const {compare}=require("../src/evolution/hosted-model-judge");
test("lineage gives a child a real incumbent seed and rejects a mismatched parent",()=>{
 const first=generate("snake",1,"1",{incumbents:{}});
 const parent={id:first.manifest.id,candidate:first.candidate,origin_generation:1,ancestry:[]};
 const next=generate("snake",2,"2",{incumbents:{snake:parent}});
 assert.equal(next.manifest.seed,seedFor(2,"snake",parent));
 assert.deepEqual(next.manifest.parent_lineage,[parent.id]);
 assert.throws(()=>evaluate(next.manifest,next.candidate,"snake",2,"2"));
 const row=evaluate(next.manifest,next.candidate,"snake",2,"2",parent);
 const state=select({incumbents:{snake:parent},run_id:"1"},seal({generation:2,run_id:"2",rows:[row]}),{snake:{preference:"incumbent"}},{});
 assert.deepEqual(state.incumbents.snake,parent);
 assert.equal(state.promotion_authorized,false);
});
test("model comparisons reject inconsistent order choices",async()=>{
 let answers=["B","A"];
 assert.equal((await compare(async()=>answers.shift(),null,{mutation:{}})).preference,"challenger");
 answers=["A","A"];
 assert.equal((await compare(async()=>answers.shift(),null,{mutation:{}})).preference,"inconclusive");
});
