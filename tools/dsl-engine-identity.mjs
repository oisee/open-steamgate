#!/usr/bin/env node
// Run under osd-heavy. Capture with --full before/after an engine change,
// capture without it for the lean path, then diff -r the two directories.
import {execFileSync} from 'node:child_process';
import {existsSync, mkdirSync, writeFileSync} from 'node:fs';
import {registerHooks} from 'node:module';
import {dirname, join, resolve} from 'node:path';
import {pathToFileURL} from 'node:url';

const [destination, ...flags] = process.argv.slice(2);
if (!destination || flags.some(f => f !== '--full')) throw new Error('usage: dsl-engine-identity.mjs <empty-snapshot-dir> [--full]');
if (existsSync(destination)) throw new Error(`${destination}: snapshot must not exist`);
if (flags.includes('--full')) {
  // Redirect only the renderers' engine import, in this process. This keeps
  // the old bootstrap available as an independent byte-identity oracle.
  const engine = pathToFileURL(resolve('tools/dsl-engine.mjs')).href;
  const init = pathToFileURL(resolve('output/init.mjs')).href;
  const client = pathToFileURL(resolve('tools/dsl-engine-client.mjs')).href;
  const renderer = pathToFileURL(resolve('tools/dsl-engine-worker.mjs')).href;
  registerHooks({load(url, context, next) {
    if (url === client) return {format: 'module', shortCircuit: true, source: `export {renderTemplate} from ${JSON.stringify(renderer)};`};
    if (url !== engine) return next(url, context);
    return {format: 'module', shortCircuit: true, source: `
      let boot;
      export function builtEngine() {
        return boot ??= (async () => {
          const {initializeABAP} = await import(${JSON.stringify(init)});
          await initializeABAP();
          return globalThis.abap;
        })();
      }
      export {builtEngine as fullEngine};`};
  }});
}
const {compileRule, renderRule} = await import('./dsl-l2.mjs');
const {compileSet, renderSet} = await import('./dsl-l3.mjs');
const {packSet} = await import('./dsl-l3-pack.mjs');
const tracked = new Set(execFileSync('git', ['ls-files', '-z', '--', 'src', 'packs'], {encoding: 'utf8'}).split('\0').filter(Boolean));
const sources = [...tracked].filter(f => /\.l[23]\.yaml$/.test(f)).sort();
const inventory = [];
mkdirSync(destination, {recursive: true});
for (const source of sources) {
  const l3 = source.endsWith('.l3.yaml');
  const model = l3 ? compileSet(source, {out: dirname(source)}) : compileRule(source, {out: dirname(source)});
  const {files} = await (l3 ? renderSet(model) : renderRule(model));
  if (!Object.keys(files).some(f => tracked.has(join(dirname(source), f)))) continue;
  const target = join(destination, source);
  for (const [name, content] of Object.entries(files)) {
    const path = join(target, name);
    mkdirSync(dirname(path), {recursive: true});
    writeFileSync(path, content);
  }
  if (l3) {
    // Same logical stage on both runs: the unit manifest records this path.
    const stage = resolve('.local/dsl-engine-identity-stage', source);
    await packSet(source, {stage, out: join(target, 'set.zip')});
  }
  inventory.push({source, files: Object.keys(files).sort(), zip: l3});
  console.error(`captured ${source}: ${Object.keys(files).length} files${l3 ? ' + zip/manifest' : ''}`);
}
writeFileSync(join(destination, 'inventory.json'), JSON.stringify(inventory, null, 2) + '\n');
console.log(`captured ${inventory.length} sources; compare with: diff -r <baseline> ${destination}`);
