// A render process owns one lean ABAP runtime. Plain data crosses the pipe;
// ABAP instances and module caches stay here, away from a full L1/test host.
import {createInterface} from 'node:readline';
import {builtEngine} from './dsl-engine.mjs';
import {runsAs} from './osd-main.mjs';

export async function renderTemplate({template, data, partials = {}, name = 'main', escape = 'none', profile}) {
  const abap = await builtEngine();
  const box = value => new abap.types.String().set(value);
  const json = await abap.Classes.ZCL_AJSON.parse({iv_json: box(JSON.stringify(data))});
  const table = new abap.types.Table(new abap.types.Structure({name: box(''), template: box('')}));
  for (const [name, template] of Object.entries(partials)) {
    table.append(new abap.types.Structure({name: box(name), template: box(template)}));
  }
  let result;
  try {
    result = await abap.Classes.ZCL_OSD_TPL.render({iv_template: box(template), ii_data: json,
      it_partials: table, iv_name: box(name), iv_escape: box(escape)});
  } catch (error) {
    if (error.text?.get) throw new Error(error.text.get(), {cause: error});
    throw error;
  }
  const text = (await abap.Classes.ZCL_OSD_TPL.to_string({is_result: result})).get();
  const trace = result.get().trace.array().map(entry => ({
    contributors: entry.get().contributors.array().map(c => ({invocation: c.get().invocation.get(),
      template: c.get().template.get(), template_line: c.get().template_line.get(), path: c.get().path.get()})),
    template: entry.get().template.get(), line: entry.get().line.get(),
    template_line: entry.get().template_line.get(), path: entry.get().path.get(),
  }));
  const findings = profile ? (await abap.Classes.ZCL_OSD_DSL_PROFILE.check({
    iv_profile: box(profile), iv_strict: new abap.types.Character(1).set(''), is_result: result, io_model: json,
  })).array().map(f => Object.fromEntries(Object.entries(f.get()).map(([k, v]) => [k, v.get()]))) : undefined;
  return {text, trace, ...(findings ? {findings} : {})};
}

export async function main() {
  const lines = createInterface({input: process.stdin, crlfDelay: Infinity});
  // Runtime/compiler diagnostics must never enter the response stream.
  console.log = (...args) => console.error(...args);
  for await (const line of lines) {
    let id;
    try {
      const request = JSON.parse(line);
      id = request.id;
      process.stdout.write(JSON.stringify({id, result: await renderTemplate(request.args)}) + '\n');
    } catch (error) {
      process.stdout.write(JSON.stringify({id, error: error.message}) + '\n');
    }
  }
}
if (runsAs('dsl-engine-worker.mjs')) await main();
