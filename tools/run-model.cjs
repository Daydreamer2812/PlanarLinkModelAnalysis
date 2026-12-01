#!/usr/bin/env node
'use strict';
/* Headless runner for PlanarLinkModelAnalysis VU1.0. Uses the same source modules as the web
   app; no DOM, external packages, user-code evaluation or duplicated solver. */
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const ROOT = path.resolve(__dirname, '..');
const VERSION = '1.0.0';
const SOURCES = [
  'compat', 'kinematics', 'contact', 'dynamics', 'forward', 'trace',
  'measurements', 'solver-run', 'editor', 'examples/machines',
  'examples/dynamics', 'examples/robots', 'examples/catalog', 'workspace', 'json-workspace'
];
const MODEL_LIMIT = 2e6; // gParseAssemblyJSON text-size limit
const USAGE = `PlanarLinkModelAnalysis VU1.0 · headless analysis (Node.js 18+)
Usage:
  node tools/run-model.cjs --list
  node tools/run-model.cjs --example ID [--out FILE.json] [--csv FILE.csv]
  node tools/run-model.cjs --model FILE.json [--out FILE.json] [--csv FILE.csv]
  node tools/run-model.cjs --help

Exactly one of --example or --model is required to run. Without --out, the
result JSON is written to stdout. Output files must not already exist.
Exit codes: 0 complete (or list/help), 1 invalid input/error, 2 incomplete solve.
An incomplete solve still writes the emitted result and reports coverage.
For a pending branch decision, inspect coverage.branchRequest and rerun with
--branch-choice EVENT_ID:smooth or EVENT_ID:switch (comma-separated for multiple events).`;

function parseArgs(argv) {
  if (argv.length === 0 || (argv.length === 1 && ['--help', '-h'].includes(argv[0]))) return { help: true };
  if (argv.length === 1 && argv[0] === '--list') return { list: true };
  const opt = Object.create(null);
  for (let i = 0; i < argv.length; i++) {
    const tag = argv[i];
    if (!['--example', '--model', '--out', '--csv', '--branch-choice'].includes(tag)) throw Error('Unknown option: ' + tag);
    if (Object.hasOwn(opt, tag)) throw Error('Duplicate option: ' + tag);
    const value = argv[++i];
    if (!value || value.startsWith('--')) throw Error('Missing value for ' + tag);
    opt[tag] = value;
  }
  if (Boolean(opt['--example']) === Boolean(opt['--model'])) throw Error('Specify exactly one of --example or --model.');
  const choices=(opt['--branch-choice']||'').split(',').filter(Boolean).map(s=>{const [eventId,choice,...rest]=s.split(':');if(!eventId||!['smooth','switch'].includes(choice)||rest.length)throw Error('Use --branch-choice EVENT_ID:smooth or EVENT_ID:switch.');return {eventId,choice}});
  if(new Set(choices.map(c=>c.eventId)).size!==choices.length)throw Error('Duplicate branch event choice.');
  return { example: opt['--example'], model: opt['--model'], out: opt['--out'], csv: opt['--csv'], choices };
}
function loadEngine() {
  const context = vm.createContext({}, { name: 'PlanarLinkModelAnalysis headless engine', codeGeneration: { strings: false, wasm: false } });
  for (const module of SOURCES) {
    const filename = path.join(ROOT, 'src', module + '.js');
    vm.runInContext(fs.readFileSync(filename, 'utf8'), context, { filename });
  }
  // Only constant, trusted code reaches vm.runInContext. Model inputs are data
  // (JSON text parsed by the workbench), never concatenated into JavaScript.
  const invoke = source => vm.runInContext(source, context);
  const catalog = invoke('gExampleCatalog.flatMap(([group, description, rows]) => rows.map(([id,name,summary])=>({id,name,group,summary})))');
  const archive = invoke('gBrownFamilies.flatMap(f=>Array.from({length:5},(_,i)=>gBrownCase(f[0],i))).concat(gArchivedClassicIds)');
  return { context, invoke, catalog, archive };
}
function ensureNewOutputs(opt) {
  const outputs = [opt.out, opt.csv].filter(Boolean).map(p => path.resolve(p));
  if (new Set(outputs).size !== outputs.length) throw Error('Choose separate JSON and CSV output files.');
  for (const p of outputs) {
    // lstat catches both existing files and dangling symlinks. The later
    // exclusive-create flag protects against a race between check and write.
    try { fs.lstatSync(p); throw Error('Output already exists; choose a new filename: ' + p); }
    catch (err) { if (err.code !== 'ENOENT') throw err; }
    if (!fs.statSync(path.dirname(p)).isDirectory()) throw Error('Output parent must be a directory: ' + p);
  }
}
const finite = x => Number.isFinite(x) ? x : null;
const BODY_FIELDS = Object.freeze({
  x_m: 'x', y_m: 'y', theta_rad: 'theta', vx_m_s: 'vx', vy_m_s: 'vy', omega_rad_s: 'omega',
  ax_m_s2: 'ax', ay_m_s2: 'ay', alpha_rad_s2: 'alpha',
  com_x_m: 'comX', com_y_m: 'comY', com_vx_m_s: 'comVx', com_vy_m_s: 'comVy',
  com_ax_m_s2: 'comAx', com_ay_m_s2: 'comAy', mass_kg: 'mass', inertia_kg_m2: 'inertia',
  applied_fx_N: 'forceX', applied_fy_N: 'forceY', applied_torque_Nm: 'torque',
  inertia_fx_N: 'inertiaFx', inertia_fy_N: 'inertiaFy', inertia_torque_Nm: 'inertiaTorque'
});
function serializeBody(record, pose, analysisOK) {
  const out = Object.fromEntries(Object.entries(BODY_FIELDS).map(([key, native]) => [key, analysisOK ? finite(record?.[native]) : null]));
  // A valid assembled pose is useful even when dynamics fail. Do not invent
  // velocity, force, or time data for an unsuccessful analysis sample.
  if (pose) Object.assign(out, { x_m: finite(pose[0]), y_m: finite(pose[1]), theta_rad: finite(pose[2]) });
  return out;
}
function calculate(engine, opt) {
  const { context, invoke, catalog, archive } = engine;
  if (opt.example) {
    if (!catalog.some(o => o.id === opt.example) && !archive.includes(opt.example)) throw Error('Unknown example ID: ' + opt.example + '. See --list.');
    context.inputExample = opt.example;
    invoke('globalThis.inputModel = gPreset(inputExample)');
  } else {
    const stat = fs.statSync(opt.model);
    if (!stat.isFile() || stat.size > MODEL_LIMIT * 4 + 3) throw Error('Input must be a regular JSON file within the model text-size limit.');
    context.inputText = fs.readFileSync(opt.model, 'utf8');
    invoke('globalThis.inputModel = gParseAssemblyJSON(inputText)');
  }
  // Use the UI's same check-normalize-check transaction. Gallery presets use
  // gPreset as the UI gallery does, rather than the different JSON templates.
  const model = invoke('gCheck(inputModel); gPhysicsCheck(inputModel); globalThis.model = gNormalize(inputModel); gCheck(model); gPhysicsCheck(model); model');
  context.branchChoices=opt.choices||[];
  const data = invoke('globalThis.run = gConsumeSteps(gRunCalculation(model,branchChoices)); run');
  const { mode, result, physics } = data;
  const bodyIds = Array.from(invoke('gActiveBodies(model).map(b => b.id)'));
  const typeByJoint = new Map(model.joints.map(j => [j.id, j.type]));
  // Convert already-solved body coordinates with the same gPose/GL mapping.
  // No additional solve or estimation of time/kinematics is performed here.
  const poses = invoke('run.result.frames.map(frame => Object.fromEntries(gActiveBodies(model).map(b=>{ const q=gPose(run.result.l,frame.q,b.id);return [b.id,[q[0]*GL/1000,q[1]*GL/1000,q[2]]]})))');
  const frames = Array.from(result.frames, (f, i) => {
    const p = physics?.frames?.[i] ?? null;
    const geometryOK = f.ok === true;
    const analysisOK = p?.ok === true;
    const body = Object.fromEntries(bodyIds.map(id => [id, serializeBody(p?.body?.[id], geometryOK ? poses[i][id] : null, analysisOK)]));
    const inputs = Object.fromEntries(Object.entries(f.inputs || {}).map(([id, value]) => [id, { value: finite(value), unit: typeByJoint.get(id) === 'R' ? 'deg' : 'mm' }]));
    return {
      frame: i + 1,
      time_s: finite(p?.time ?? f.time),
      geometryOk: geometryOK,
      analysisOk: analysisOK,
      valid: geometryOK && analysisOK,
      solutionStatus: f.status ?? (geometryOK ? "regular" : "invalid"),
      positionOnly: f.positionOnly === true,
      closureResidualScaled: finite(f.res),
      physicalDOF: finite(f.dof),
      remainingDOF: finite(f.free),
      pivotRatio: finite(f.pivot),
      iterations: finite(f.iterations),
      inputs,
      body,
      // Preserve the actual feature-specific records, including joint reaction
      // uniqueness flags, controller, contact, transmission and energy fields.
      // Raw physics is an internal, version-specific diagnostic payload.
      physics: p
    };
  });
  let validPrefixFrames = 0;
  for (const f of frames) { if (!f.valid) break; validPrefixFrames++; }
  const validFrames = frames.filter(f => f.valid).length;
  const closureValues = frames.filter(f => f.geometryOk && f.closureResidualScaled !== null).map(f => f.closureResidualScaled);
  const complete = result.complete === true && physics?.complete === true && validFrames === model.drive.steps;
  return {
    schema: 'linkodyne.analysis/1',
    version: VERSION,
    source: opt.example ? { example: opt.example } : { modelFile: path.basename(opt.model) },
    units: {
      modelGeometry: { length: 'mm', angle: 'deg' },
      time: 's', body: 'SI (units in field suffixes)',
      inputs: 'deg for R, mm for P', closureResidualScaled: 'solver-scaled dimensionless',
      nativePhysics: 'Internal payload: SI body states, N/N·m reactions and efforts, J energy, W power; controllerTarget/Error and transmission coordinate fields use documented mm/deg conventions.'
    },
    mode, model,
    coverage: {
      status: complete ? 'complete' : 'incomplete',
      requestedFrames: model.drive.steps, emittedFrames: frames.length,
      validFrames, validPrefixFrames,
      positionOnlyFrames: frames.filter(f => f.positionOnly).length,
      singularEvents: result.singularEvents ?? [],
      branchRequest: result.branchRequest ?? null,
      geometryMessage: result.message ?? '', analysisMessage: physics?.message ?? '',
      maxClosureResidualScaled: closureValues.length ? Math.max(...closureValues) : null
    },
    bodyIds,
    frames
  };
}
function csvEscape(v) {
  if (v === null || v === undefined) return '';
  const s = String(v);
  return /[",\r\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function bodyCSV(report) {
  const fields = Object.keys(BODY_FIELDS);
  const header = ['frame', 'time_s', 'geometry_ok', 'analysis_ok', 'body_id', ...fields, 'solution_status', 'position_only'];
  const rows = [header.join(',')];
  for (const f of report.frames) for (const id of report.bodyIds) {
    rows.push([f.frame, f.time_s, f.geometryOk, f.analysisOk, id, ...fields.map(k => f.body[id][k]), f.solutionStatus, f.positionOnly].map(csvEscape).join(','));
  }
  return rows.join('\n') + '\n';
}
function main(argv) {
  try {
    const opt = parseArgs(argv);
    if (opt.help) { console.log(USAGE); return 0; }
    if (!opt.list) ensureNewOutputs(opt);
    const engine = loadEngine();
    if (opt.list) { for (const row of engine.catalog) console.log(row.id + '\t' + row.name + '\t' + row.group); return 0; }
    const report = calculate(engine, opt);
    const json = JSON.stringify(report, (_, value) => typeof value === 'number' && !Number.isFinite(value) ? null : value, 2) + '\n';
    if (opt.out) fs.writeFileSync(opt.out, json, { encoding: 'utf8', flag: 'wx' });
    else process.stdout.write(json);
    if (opt.csv) fs.writeFileSync(opt.csv, bodyCSV(report), { encoding: 'utf8', flag: 'wx' });
    const c = report.coverage;
    console.error(`${report.mode}: ${c.validFrames}/${c.requestedFrames} valid frames (${c.status}); ${c.emittedFrames} emitted, ${c.validPrefixFrames} valid prefix.`);
    if (c.status !== 'complete') console.error(c.geometryMessage + '\n' + c.analysisMessage);
    return c.status === 'complete' ? 0 : 2;
  } catch (e) {
    console.error('PlanarLinkModelAnalysis: ' + (e?.message || String(e)));
    return 1;
  }
}
if (require.main === module) process.exitCode = main(process.argv.slice(2));
module.exports = { loadEngine };
