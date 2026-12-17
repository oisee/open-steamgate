import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {resolve} from 'node:path';
import {toolCommand} from './osd-host.mjs';

let worker, sequence = 0;
const pending = new Map();
function references(child, active) {
  for (const handle of [child, child.stdin, child.stdout]) handle[active ? 'ref' : 'unref']?.();
}
function start() {
  const root = resolve(process.env.OSD_ROOT ?? process.cwd());
  const [cmd, ...args] = toolCommand(resolve(root, 'tools/dsl-engine-worker.mjs'));
  const child = spawn(cmd, args, {cwd: root, env: process.env, stdio: ['pipe', 'pipe', 'inherit']});
  const lines = createInterface({input: child.stdout, crlfDelay: Infinity});
  const fail = error => {
    if (worker === child) worker = undefined;
    for (const request of pending.values()) request.reject(error);
    pending.clear();
    child.kill();
  };
  lines.on('line', line => {
    try {
      const response = JSON.parse(line);
      const request = pending.get(response.id);
      if (!request) throw new Error('unexpected DSL engine response');
      pending.delete(response.id);
      if (response.error) request.reject(new Error(response.error)); else request.resolve(response.result);
      if (!pending.size) references(child, false);
    } catch (error) { fail(error); }
  });
  child.on('error', fail);
  child.stdin.on('error', fail);
  child.on('exit', (code, signal) => {
    lines.close();
    if (worker === child) fail(new Error(`DSL engine exited (${signal ?? code})`));
  });
  return child;
}

// Keep the process alive only while a render is pending. On parent exit its
// stdin closes and the worker exits, including when a CLI has no explicit close.
export function renderTemplate(args) {
  worker ??= start();
  references(worker, true);
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    pending.set(id, {resolve, reject});
    worker.stdin.write(JSON.stringify({id, args}) + '\n');
  });
}
