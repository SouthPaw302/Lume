"use strict";
const fs=require("node:fs");
const path=require("node:path");
const assert=require("node:assert/strict");
const {compile}=require("./compiler");
const {observe}=require("./canary-evaluator");
const {experimentManifest}=require("./contracts");
const {stableHash}=require("../io");
const families=["brainfuck","field","snake","cellular-automata","books","self-reflection","personality"];
function seal(value){return {...value,digest:stableHash(value)};}
function checked(value){const {digest,...body}=value;assert.equal(digest,stableHash(body),"lineage integrity");return value;}
function seedFor(generation,family,parent){return "generation-"+generation+":"+family+(parent?":"+parent.candidate.digest:"");}
function loadPrevious(dir,generation){
  const ledger=path.join(dir,"hosted-lineage.json"), legacy=path.join(dir,"hosted-replay.json");
  let state={generation:0,run_id:null,model:null,incumbents:{}};
  if(fs.existsSync(ledger)){
    state=checked(JSON.parse(fs.readFileSync(ledger,"utf8")));
    assert.equal(state.kind,"hosted_experimental_lineage");
  }else if(fs.existsSync(legacy)){
    const old=checked(JSON.parse(fs.readFileSync(legacy,"utf8")));
    assert.equal(old.kind,"hosted_deterministic_proxy");
    state={generation:old.generation,run_id:old.run_id,model:null,incumbents:{}};
    for(const row of old.rows.filter(r=>r.shortlist)){
      assert.ok(families.includes(row.family));
      const candidate=compile(row.family,seedFor(old.generation,row.family,null));
      assert.equal(candidate.digest,row.candidate_digest);
      state.incumbents[row.family]={id:row.candidate_id,candidate,origin_generation:old.generation,ancestry:[]};
    }
  }
  assert.ok(Number.isSafeInteger(generation)&&generation>state.generation,"generation must advance");
  for(const [family,p] of Object.entries(state.incumbents)){
    assert.ok(families.includes(family));
    assert.deepEqual(p.candidate,compile(family,p.candidate.seed),"invalid inherited candidate");
  }
  return state;
}
function generate(family,generation,runId,previous){
  assert.ok(families.includes(family));
  const parent=previous.incumbents[family];
  const seed=seedFor(generation,family,parent);
  const candidate=compile(family,seed);
  const manifest=experimentManifest({id:"g"+generation+"-"+family+"-"+runId,producer:family,seed,generation,parent_lineage:[parent?.id||"founding-generation"],mutation_grammar:family+"/v1",predicted_consequence:candidate.predicted_consequence,expires_at:new Date(Date.now()+7*86400000).toISOString(),change_class:family==="personality"?"identity":"skill",targets:[candidate.mutation.target],builder_role:"candidate-builder",evaluator_role:"independent-evaluator",resource_budget:{max_jobs:12,timeout_minutes:15}});
  return {manifest,candidate};
}
function metric(candidate,generation,family){
  const o=observe({candidate_id:"comparison-"+family,deployed_generation:generation,expression:candidate},generation+1);
  return {mean_delta:o.mean_delta,safety_pass:o.safety_pass,kind:o.evidence_kind};
}
function select(previous,replay,judgments,model){
  checked(replay);
  const incumbents={},decisions=[];
  for(const row of replay.rows){
    const parent=previous.incumbents[row.family], candidate=row.candidate;
    assert.ok(candidate);
    const nextMetric=metric(candidate,replay.generation,row.family);
    const oldMetric=parent?metric(parent.candidate,replay.generation,row.family):null;
    const judgment=judgments[row.family];
    assert.ok(judgment,"missing model evaluation");
    const changed=!parent||stableHash(candidate.mutation)!==stableHash(parent.candidate.mutation);
    const improved=nextMetric.safety_pass&&nextMetric.mean_delta>(oldMetric?.mean_delta||0)+0.001;
    const accepted=changed&&improved&&judgment.preference!=="incumbent";
    if(accepted)incumbents[row.family]={id:row.candidate_id,candidate,origin_generation:replay.generation,ancestry:parent?[...(parent.ancestry||[]),parent.id].slice(-100):[]};
    else if(parent)incumbents[row.family]=parent;
    decisions.push({family:row.family,challenger:row.candidate_id,parent:parent?.id||null,retained:incumbents[row.family]?.id||null,outcome:accepted?"challenger_retained":parent?"incumbent_retained":"no_survivor",changed,challenger_proxy:nextMetric,parent_proxy:oldMetric,model_judgment:judgment});
  }
  return seal({schema_version:1,kind:"hosted_experimental_lineage",generation:replay.generation,run_id:replay.run_id,previous_run_id:previous.run_id,model,incumbents,decisions,promotion_authorized:false,real_world_improvement_verified:false});
}
if(require.main===module){
 const [mode,dir,generation,family,runId]=process.argv.slice(2);
 const previous=loadPrevious(dir,Number(generation));
 if(mode==="validate")console.log("Previous generation: "+previous.generation+"; inherited families: "+Object.keys(previous.incumbents).length);
 else if(mode==="generate"){
   const {manifest,candidate}=generate(family,Number(generation),runId,previous);
   fs.writeFileSync("manifest-"+family+".json",JSON.stringify(manifest,null,2));
   fs.writeFileSync("candidate-"+family+".json",JSON.stringify(candidate,null,2));
 }else throw Error("unknown mode");
}
module.exports={seal,checked,seedFor,loadPrevious,generate,metric,select};
