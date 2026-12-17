// Bootstrap audit (output/init.mjs and the transpiler's Initialization):
// init creates runtime.ABAP, invokes test/setup.mjs with database DDL/seed
// rows, then imports DDIC, interfaces and class pools in constructor order.
// Rendering needs the runtime's types, statements, context and built-in sy
// fields (subrc/tabix/index), plus the closure's DDIC registrations and class
// constructors. runtime.ABAP supplies context/sy itself; no host identity,
// database, seed rows, packs or test/setup hooks are needed. Message handling
// uses abap.MSAG; any statically referenced message classes travel through
// abaplint's message references. The closure also includes unused Gateway/L1
// methods: PROFILE -> TRACE -> JSON/MPC. Their dynamic SQL is not executed by
// initialization or rendering. The source metadata providers they reference
// are generated in memory by the existing generators, without needing gen/.
//
// Class modules use globalThis.abap and ES module identity. A full and lean
// runtime cannot safely be swapped in one JS realm. Render clients therefore
// use a dedicated process (dsl-engine-worker); L1 keeps its full process.
import {createHash} from 'node:crypto';
import {existsSync, mkdirSync, mkdtempSync, readFileSync, renameSync, rmSync, writeFileSync} from 'node:fs';
import {join, resolve} from 'node:path';
import {selectedModules, listFiles, readAll, loadLibs, outputFiles} from './osd-transpile.mjs';
import {assertToolchain} from './osd-transpiler.mjs';
import {registryClass as ddicRegistry, ddicInfo} from './osd-ddic-info-registry.mjs';
import {registryClass as textRegistry, textPools} from './osd-textpool-registry.mjs';

const ROOTS = ['ZCL_OSD_TPL', 'ZCL_AJSON', 'ZCL_OSD_DSL_PROFILE'];
const digest = value => createHash('sha256').update(value).digest('hex');

// Scope references, as in osd-warm's dependency index, supplemented by DDIC
// and message references. Track actual registry lookups too: abaplint caches
// declaration types outside SyntaxLogic's references (e.g. TYPE-POOL ABAP).
function closureOf(reg, core) {
  const pending = ROOTS.map(name => {
    const obj = reg.getObject('CLAS', name);
    if (!obj) throw new Error(`DSL engine root missing: ${name}`);
    return obj;
  });
  const owner = new Map();
  for (const obj of reg.getObjects()) for (const file of obj.getFiles()) owner.set(file.getFilename(), obj);
  const wanted = new Set();
  const lookup = reg.getObject;
  reg.getObject = function (...args) {
    const found = lookup.apply(this, args);
    if (found) pending.push(found);
    return found;
  };
  try {
    while (pending.length) {
      const obj = pending.pop();
      if (wanted.has(obj)) continue;
      wanted.add(obj);
      if (obj instanceof core.ABAPObject) {
        const top = new core.SyntaxLogic(reg, obj).run().spaghetti?.getTop();
        const stack = top ? [top] : [];
        while (stack.length) {
          const node = stack.pop();
          for (const ref of node.getData().references) {
            const dependency = owner.get(ref.resolved?.getFilename?.());
            if (dependency) pending.push(dependency);
          }
          stack.push(...node.getChildren());
        }
      } else obj.parseType?.(reg);
      for (const ref of reg.getDDICReferences().listUsing(obj)) if (ref.object) pending.push(ref.object);
      for (const file of obj.getFiles()) for (const ref of reg.getMSAGReferences().listByFilename(file.getFilename())) {
        const message = reg.getObject('MSAG', ref.messageClass);
        if (message) pending.push(message);
      }
    }
  } finally { reg.getObject = lookup; }
  return [...wanted];
}

function validCache(folder, manifest) {
  try {
    return manifest.modules.every(([name, hash]) => digest(readFileSync(join(folder, name))) === hash);
  } catch { return false; }
}

/** Prepare only; callers may inspect cacheHit without creating a runtime. */
export async function prepareLeanEngine({root = process.env.OSD_ROOT ?? process.cwd(), cacheDir} = {}) {
  root = resolve(root);
  cacheDir = resolve(cacheDir ?? join(root, 'build/dsl-engine'));
  const loaded = selectedModules(root);
  const identity = assertToolchain(root, loaded);
  const {core, Transpiler, plugin, validationConfig, version} = loaded;
  const configured = JSON.parse(readFileSync(join(root, 'abap_transpile.json'), 'utf8'));
  // The engine is repository tooling, independent of tenant layers and packs.
  // Read raw sources: lowering unrelated RAP/job code requires a full build.
  const config = {...configured, input_folder: ['src'],
    exclude_filter: [...(configured.exclude_filter ?? []), '\\.clas\\.testclasses\\.abap$']};
  const sources = await readAll(listFiles(root, config).wanted, root);
  const libs = await loadLibs(root, config);
  const providers = [
    {filename: 'zcl_osd_ddic_info_registry.clas.abap', contents: ddicRegistry(ddicInfo([join(root, 'src')]))},
    {filename: 'zcl_osd_textpool_registry.clas.abap', contents: textRegistry(textPools([join(root, 'src')]))},
  ];
  const inputs = new Map([...libs, ...sources, ...providers].map(f => [f.filename, f]));
  const options = {...configured.options, setup: undefined, skip: [], only: undefined, ignoreSourceMap: true};
  const candidates = digest(JSON.stringify([...inputs.keys()].sort()));
  const policy = JSON.stringify({format: 1, roots: ROOTS, identity, version, options});
  const keyOf = names => digest(policy + names.map(name => JSON.stringify([name, inputs.get(name).contents])).join(''));
  mkdirSync(cacheDir, {recursive: true});
  let previous;
  try { previous = JSON.parse(readFileSync(join(cacheDir, 'latest.json'), 'utf8')); } catch { /* first build */ }
  if (previous?.candidates === candidates && previous.inputs.every(name => inputs.has(name)) && previous.key === keyOf(previous.inputs)) {
    const folder = join(cacheDir, previous.key);
    if (validCache(folder, previous)) return {folder, cacheHit: true, ...previous};
  }
  const registry = new core.Registry(new core.Config(JSON.stringify(validationConfig)));
  for (const f of [...sources, ...providers]) registry.addFile(new core.MemoryFile(f.filename, f.contents));
  for (const f of libs) registry.addDependency(new core.MemoryFile(f.filename, f.contents));
  registry.parse();
  const objects = closureOf(registry, core);
  const names = [...new Set(objects.flatMap(obj => obj.getFiles().map(f => f.getFilename())))].sort();
  const key = keyOf(names);
  const folder = join(cacheDir, key);
  let manifest;
  try { manifest = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')); } catch { /* miss */ }
  if (manifest?.key === key && validCache(folder, manifest)) {
    manifest = {...manifest, candidates};
    writeFileSync(join(cacheDir, 'latest.json'), JSON.stringify(manifest));
    return {folder, cacheHit: true, ...manifest};
  }
  const lean = new core.Registry();
  for (const name of names) lean.addFile(new core.MemoryFile(name, inputs.get(name).contents));
  // Validate/transpile the closure alone: unrelated objects cannot break it.
  const output = await new Transpiler(options, plugin).run(lean);
  const scratch = mkdtempSync(join(cacheDir, '.compile-'));
  try {
    const modules = outputFiles(output, {}, scratch, []).filter(f => !['_init.mjs', '_top.mjs'].some(n => f.path === join(scratch, n)));
    for (const file of modules) writeFileSync(file.path, file.contents);
    manifest = {key, candidates, inputs: names, objects: objects.map(o => `${o.getType()} ${o.getName()}`).sort(),
      modules: modules.map(f => [f.path.slice(scratch.length + 1), digest(f.contents)])};
    writeFileSync(join(scratch, 'manifest.json'), JSON.stringify(manifest, null, 2));
    if (existsSync(folder)) {
      let existing;
      try { existing = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8')); } catch { /* damaged cache */ }
      if (!existing || !validCache(folder, existing)) rmSync(folder, {recursive: true, force: true});
    }
    try { renameSync(scratch, folder); } catch (error) {
      if (!['EEXIST', 'ENOTEMPTY'].includes(error.code)) throw error;
      const winner = JSON.parse(readFileSync(join(folder, 'manifest.json'), 'utf8'));
      if (!validCache(folder, winner)) throw error;
    }
    // Atomic hint replacement; complete content-addressed folders are authoritative.
    const hint = join(cacheDir, `.latest-${process.pid}-${key}.json`);
    writeFileSync(hint, JSON.stringify(manifest));
    renameSync(hint, join(cacheDir, 'latest.json'));
    return {folder, cacheHit: false, ...manifest};
  } finally { rmSync(scratch, {recursive: true, force: true}); }
}
