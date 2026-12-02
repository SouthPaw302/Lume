"use strict";
const test=require("node:test");
const assert=require("node:assert/strict");
const {compile}=require("../src/evolution/compiler");
const {experimentManifest}=require("../src/evolution/contracts");
const {evaluate,families}=require("../src/evolution/hosted-replay");
test("hosted replay checks actual candidates and rejects tampering",()=>{
  for(const family of families){
    const seed="generation-2:"+family;
    const manifest=experimentManifest({id:"g2-"+family+"-123",producer:family,seed,generation:2,parent_lineage:["founding-generation"],mutation_grammar:family+"/v1",predicted_consequence:"test",expires_at:"2027-01-01",change_class:"skill",builder_role:"builder",evaluator_role:"evaluator"});
    const candidate=compile(family,seed);
    const row=evaluate(manifest,candidate,family,2,"123");
    assert.equal(row.evidence.deterministic_metrics.evidence_kind,"deterministic_transfer_proxy");
    assert.throws(()=>evaluate(manifest,{...candidate,digest:"wrong"},family,2,"123"),/replay/);
    assert.throws(()=>evaluate({...manifest,seed:"changed"},candidate,family,2,"123"),/integrity/);
  }
});
