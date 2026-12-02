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

test("legacy replay bootstraps a verified incumbent and prevents generation rollback",()=>{
 const fs=require("node:fs"),os=require("node:os"),path=require("node:path");
 const {loadPrevious}=require("../src/evolution/hosted-lineage");
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"lume-lineage-"));
 try{
  const first=generate("snake",136,"old",{incumbents:{}});
  fs.writeFileSync(path.join(dir,"hosted-replay.json"),JSON.stringify(seal({kind:"hosted_deterministic_proxy",generation:136,run_id:"old",rows:[{family:"snake",shortlist:true,candidate_id:first.manifest.id,candidate_digest:first.candidate.digest}]})));
  const state=loadPrevious(dir,137);
  assert.deepEqual(state.incumbents.snake.candidate,first.candidate);
  assert.throws(()=>loadPrevious(dir,136),/generation must advance/);
  const ledger=seal({kind:"hosted_experimental_lineage",generation:137,run_id:"new",model:null,incumbents:state.incumbents});
  fs.writeFileSync(path.join(dir,"hosted-lineage.json"),JSON.stringify(ledger));
  assert.deepEqual(loadPrevious(dir,138).incumbents,state.incumbents);
  fs.writeFileSync(path.join(dir,"hosted-lineage.json"),JSON.stringify({...ledger,generation:99}));
  assert.throws(()=>loadPrevious(dir,138),/lineage integrity/);
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});
