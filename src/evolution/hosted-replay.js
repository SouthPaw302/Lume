"use strict";
const fs = require("node:fs");
const path = require("node:path");
const assert = require("node:assert/strict");
const { compile } = require("./compiler");
const { observe } = require("./canary-evaluator");
const { evidenceBundle } = require("./contracts");
const { stableHash } = require("../io");
const { seedFor, loadPrevious } = require("./hosted-lineage");

const families = ["brainfuck", "field", "snake", "cellular-automata", "books", "self-reflection", "personality"];
function evaluate(manifest, candidate, family, generation, runId, parent = null) {
  const { digest, ...fields } = manifest;
  assert.equal(digest, stableHash(fields), "manifest integrity");
  assert.equal(manifest.id, "g"+generation+"-"+family+"-"+runId);
  assert.equal(manifest.producer, family);
  assert.equal(manifest.seed, seedFor(generation,family,parent));
  assert.deepEqual(manifest.parent_lineage,[parent?.id||"founding-generation"]);
  assert.equal(manifest.evaluator_generation, Math.max(0,generation-1));
  assert.notEqual(manifest.builder_role, manifest.evaluator_role);
  assert.deepEqual(candidate, compile(family,manifest.seed), "candidate failed deterministic replay");
  const observation = observe({candidate_id: manifest.id, deployed_generation:generation, expression:candidate}, generation+1);
  return { family, candidate_id:manifest.id, candidate_digest:candidate.digest, candidate,
    shortlist: observation.safety_pass && observation.mean_delta > 0,
    evidence: evidenceBundle({candidate_id:manifest.id, builder_id:manifest.builder_role, evaluator_id:manifest.evaluator_role,
      baseline:{kind:"deterministic_fixture_baseline"}, candidate:{digest:candidate.digest},
      deterministic_metrics:{replay_pass:true,safety_pass:observation.safety_pass,mean_delta:observation.mean_delta,evidence_kind:observation.evidence_kind},
      provenance_hashes:[manifest.digest,candidate.digest], transfer_results:observation.results}) };
}
function replay(root,generation,runId,previous = {incumbents:{}}) {
  assert.ok(Number.isSafeInteger(generation) && generation>0,"invalid generation");
  const rows=families.map(family=>{
    const dir=path.join(root,"candidate-"+family+"-"+runId);
    const read=name=>JSON.parse(fs.readFileSync(path.join(dir,name),"utf8"));
    return evaluate(read("manifest-"+family+".json"),read("candidate-"+family+".json"),family,generation,runId,previous.incumbents[family]);
  });
  const result={schema_version:1,kind:"hosted_deterministic_proxy",generation,run_id:runId, promotion_authorized:false, independent_model_evaluation:false, rows};
  return {...result,digest:stableHash(result)};
}
if(require.main===module) {
  const [root,generation,runId,out,priorDir]=process.argv.slice(2);
  const result=replay(root,Number(generation),runId,priorDir?loadPrevious(priorDir,Number(generation)):undefined);
  fs.writeFileSync(out,JSON.stringify(result,null,2)+"\n");
  console.log("Replayed "+result.rows.length+" candidates; "+result.rows.filter(row=>row.shortlist).length+" proxy proposals; no promotion authorized.");
}
module.exports={evaluate,replay,families};
