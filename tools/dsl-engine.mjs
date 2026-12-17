import {dirname, join, resolve} from 'node:path';
import {hosted} from './osd-host.mjs';
import {pathToFileURL} from 'node:url';

let leanBoot, fullBoot, leanRuntime;
export function builtEngine() {
  if (fullBoot || (!leanBoot && globalThis.abap) || (leanRuntime && globalThis.abap !== leanRuntime)) {
    throw new Error('DSL lean and full engines need separate processes; use the render client for L2/L3');
  }
  return leanBoot ??= (async () => {
    const {prepareLeanEngine} = await import('./dsl-lean-engine.mjs');
    const {folder} = await prepareLeanEngine();
    // Interpreted Bun needs the same URL decoding as bin/osd's host plugin.
    if (typeof Bun !== 'undefined' && !hosted()) Bun.plugin({
      name: 'dsl-engine-urls',
      setup(build) {
        build.onResolve({filter: /%(23|25)/}, args => ({path: resolve(dirname(args.importer), decodeURIComponent(args.path))}));
      },
    });
    await import(pathToFileURL(join(folder, 'init.mjs')).href);
    leanRuntime = globalThis.abap;
    return leanRuntime;
  })();
}

// L1 consumes a built generation and database. It must not start a source
// host whose build could replace a serving system's selected generation.
export function fullEngine() {
  if (leanBoot) throw new Error('DSL full and lean engines need separate processes');
  if (globalThis.abap?.context?.databaseConnections?.DEFAULT) return Promise.resolve(globalThis.abap);
  return fullBoot ??= (async () => {
    const {initializeABAP} = await import('../output/init.mjs');
    await initializeABAP();
    return globalThis.abap;
  })();
}
