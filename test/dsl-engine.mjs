import assert from 'node:assert/strict';
import {spawnSync} from 'node:child_process';
import {cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, statSync, symlinkSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join, resolve} from 'node:path';

// Real sources and toolchain, with neither a full generation nor generated
// registries. A separate process for each boot also exercises the disk cache.
describe('DSL lean engine', function () {
  this.timeout(180000);
  let root;
  before(() => {
    root = mkdtempSync(join(tmpdir(), 'dsl-lean-engine-'));
    assert.equal(spawnSync('git', ['init', '--quiet', root]).status, 0);
    cpSync('tools', join(root, 'tools'), {recursive: true});
    cpSync('src', join(root, 'src'), {recursive: true});
    symlinkSync(resolve('recipes'), join(root, 'recipes'));
    for (const dir of ['node_modules', '.local/lars']) {
      mkdirSync(join(root, dir, '..'), {recursive: true});
      symlinkSync(resolve(dir), join(root, dir));
    }
    for (const file of ['abap_transpile.json', 'libs.lock.json', 'package.json']) cpSync(file, join(root, file));
    writeFileSync(join(root, 'sample.tpl'), 'hello {{name}}');
  });
  after(() => rmSync(root, {recursive: true, force: true}));
  function run(script, env = {}) {
    const child = spawnSync(process.execPath, ['--input-type=module', '-e', script], {
      cwd: root, encoding: 'utf8', timeout: 170000,
      env: {...process.env, OSD_ROOT: root, ...env}, maxBuffer: 5e6,
    });
    assert.equal(child.status, 0, child.stderr || child.error?.message);
    return JSON.parse(child.stdout.trim());
  }
  const boot = `
    import assert from 'node:assert/strict';
    import {prepareLeanEngine} from './tools/dsl-lean-engine.mjs';
    import {builtEngine, fullEngine} from './tools/dsl-engine.mjs';
    import {renderRecipe} from './tools/dsl-abap.mjs';
    const info = await prepareLeanEngine();
    const abap = await builtEngine();
    assert.equal(abap.context.databaseConnections.DEFAULT, undefined);
    assert.equal(await builtEngine(), abap);
    assert.throws(() => fullEngine(), /separate processes/);
    const rendered = await renderRecipe({name:'fleet'}, 'sample.tpl', {profile:'abap'});
    assert.equal(rendered.text, 'hello fleet');
    assert.deepEqual(rendered.findings, []);
    assert.equal(abap.context.databaseConnections.DEFAULT, undefined);
    console.log(JSON.stringify({key:info.key, hit:info.cacheHit, objects:info.objects, folder:info.folder}));
  `;

  it('boots and renders without output/, gen/, packs or a database; the next boot reuses the cache', () => {
    assert(!existsSync(join(root, 'output')));
    assert(!existsSync(join(root, 'gen')));
    const cold = run(boot);
    assert.equal(cold.hit, false);
    assert(cold.objects.includes('CLAS ZCL_OSD_TPL'));
    assert(!cold.objects.some(o => /ZVDB_100_VEC|ZCL_VDB/.test(o)));
    const init = join(cold.folder, 'init.mjs');
    const modified = statSync(init).mtimeMs;
    const warm = run(boot);
    assert.equal(warm.hit, true);
    assert.equal(warm.key, cold.key);
    assert.equal(statSync(init).mtimeMs, modified, 'warm boot must not rewrite modules');
    assert(!existsSync(join(root, '.local/db')));
    assert(!existsSync(join(root, 'build/live')));
  });

  it('invalidates a changed closure input', () => {
    const before = JSON.parse(readFileSync(join(root, 'build/dsl-engine/latest.json'))).key;
    const source = join(root, 'src/tpl/zcl_osd_tpl.clas.abap');
    writeFileSync(source, readFileSync(source, 'utf8') + '\n* cache invalidation probe\n');
    const changed = run(boot);
    assert.equal(changed.hit, false);
    assert.notEqual(changed.key, before);
  });

  it('generates with an optional pack selected even when the built schema lacks zvdb_100_vec', () => {
    mkdirSync(join(root, 'output'));
    // This is the failing full-boot seam: an optional pack query against a
    // schema built without that pack. Let SQLite produce the real error if
    // any renderer accidentally resolves output/init.mjs again.
    writeFileSync(join(root, 'output/init.mjs'), `
      import runtime from '@abaplint/runtime';
      import {SQLiteDatabaseClient} from '@abaplint/database-sqlite';
      globalThis.abap = new runtime.ABAP();
      const db = new SQLiteDatabaseClient();
      await db.connect();
      await db.select({select: 'SELECT * FROM zvdb_100_vec'});
    `);
    const control = spawnSync(process.execPath, ['--input-type=module', '-e', "await import('./output/init.mjs')"],
      {cwd: root, encoding: 'utf8', env: {...process.env, OSD_ROOT: root}});
    assert.notEqual(control.status, 0);
    assert.match(control.stderr, /no such table: zvdb_100_vec/);
    const result = run(`
      import assert from 'node:assert/strict';
      import {renderRecipe} from './tools/dsl-abap.mjs';
      import {renderRule, compileRule} from './tools/dsl-l2.mjs';
      import {packSet} from './tools/dsl-l3-pack.mjs';
      const parent = globalThis.abap = {fullHostSentinel:true};
      assert.equal((await renderRecipe({name:'fleet'}, 'sample.tpl')).text, 'hello fleet');
      const {files} = await renderRule(compileRule('src/l2demo/maintenance_ship.l2.yaml'));
      assert(files['zcl_l2_maintenance_ship.clas.abap'].includes('CLASS'));
      const plan = await packSet('src/l2demo/fleet.l3.yaml', {list:true});
      assert(plan.files.size > 0);
      assert.equal(globalThis.abap, parent, 'render process must preserve the full host');
      console.log(JSON.stringify({generated:Object.keys(files).length}));
    `, {OSD_WEB_PACKS: 'zvdb'});
    assert(result.generated >= 5);
    assert(!existsSync(join(root, '.local/db')));
  });
});
