import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';

const root = path.resolve(import.meta.dirname, '..');
const bundle = fs.readFileSync(path.join(root, 'plugins/dsh-model-fusion/lib/dsh-model-fusion.js'), 'utf8');
// Upstream 0.2.8 picks the subagent API by presence (subagent-seam.ts), so load that
// region together with the transport class.
const legacyRegions = bundle.includes('//#region src/host/subagent-seam.ts');
const start = bundle.indexOf(legacyRegions ? '//#region src/host/subagent-seam.ts' : '// src/host/subagent-seam.ts\n');
const workerStart = bundle.indexOf('var NativeWorkerTransport = class {');
const nextModule = /\n\/\/ src\//g; nextModule.lastIndex = workerStart;
const end = legacyRegions ? bundle.indexOf('//#endregion', workerStart) : (nextModule.exec(bundle)?.index ?? bundle.length);
assert.ok(start >= 0 && end > start);
const Transport = vm.runInNewContext(`${bundle.slice(start, end)}\nNativeWorkerTransport`, {
  SessionId$1: value => value,
  ReasoningEffortId: value => value,
});

test('Fusion creates a reserved local activation with parent delivery and accepts its message id', async () => {
  let spec;
  const parent = { id: 'lead', session: { header: { delegationDepth: 0 } } };
  const ctx = {
    agents: { get: () => undefined },
    subagents: {
      getProvider: () => ({ prepareContinuable() {}, inheritsParentContext: false }),
      async startActivation(value) { spec = value; return { childId: value.childId, messageId: 'accepted-1', result: Promise.resolve({ stopReason: 'completed' }), dispose() {} }; },
    },
  };
  const transport = new Transport(ctx);
  const accepted = await transport.start(parent, {
    childId: 'reserved-worker', label: 'work', brief: 'task',
    route: { provider: 'deepseek', model: 'worker', reasoningEffort: 'medium' },
  }, new AbortController().signal);
  assert.equal(accepted.messageId, 'accepted-1');
  assert.equal(spec.delivery, 'parent');
  assert.equal(spec.childId, 'reserved-worker');
  assert.equal(spec.parent, parent);
  assert.equal(spec.maxDepth, 1);
  assert.equal(spec.prompt[0].text, 'task');
  assert.equal(spec.agentOptions.model, 'worker');
  assert.equal('persona' in spec, false);
  assert.equal('toolFilter' in spec, false);
});

test('Fusion continues the same child and releases only its exact activation', async () => {
  let sent, disposed = 0;
  const parent = { id: 'lead', session: { header: {} } };
  const resident = new Map();
  const ctx = {
    agents: { get: id => resident.get(id) },
    subagents: {
      getProvider: () => ({ prepareContinuable() {}, inheritsParentContext: false }),
      async startActivation(input) {
        resident.set(input.childId, { id: input.childId, session: { header: { parentSession: parent.id } } });
        // A pending result keeps the activation registered until release disposes it.
        return { childId: input.childId, messageId: 'accepted-start', result: new Promise(() => {}),
          async dispose() { disposed++; resident.delete(input.childId); } };
      },
      async sendMessage(...args) { sent = args; return 'accepted-2'; },
    },
  };
  const transport = new Transport(ctx);
  await transport.start(parent, { childId: 'worker', label: 'work', brief: 'task', route: { provider: 'fixture', model: 'worker' } }, new AbortController().signal);
  const accepted = await transport.continue(parent, 'worker', 'feedback', new AbortController().signal);
  assert.equal(accepted.childId, 'worker');
  assert.equal(accepted.messageId, 'accepted-2');
  assert.equal(sent[0], parent);
  assert.equal(sent[1], 'worker');
  assert.equal(sent[2][0].text, 'feedback');
  await transport.release(parent, 'worker');
  assert.equal(disposed, 1);
  assert.equal(resident.has('worker'), false);
});

test('Fusion worker scope keeps the configured tool ceiling after the API migration', () => {
  // DSH 0.2.2 subagents do not inherit the parent Agent scope. The coordinator returns
  // the configured workerTools as an implement-mode Worker's allowlist; the worker scope
  // filters fusion_/run_code out of that set and restricts to the inherited ceiling.
  const coordinator = fs.readFileSync(path.join(root, 'plugins/dsh-model-fusion/src/host/coordinator.ts'), 'utf8');
  const scopes = fs.readFileSync(path.join(root, 'plugins/dsh-model-fusion/src/host/native-scopes.ts'), 'utf8');
  assert.match(coordinator, /if \(role === 'worker'\)[\s\S]*?return \[\.\.\.this\.options\.workerTools\]/);
  assert.match(scopes, /const inherited = \[\.\.\.new Set\(tools\)\]/);
  assert.match(scopes, /stageDisposers\.push\(scope\.tools\.restrict\(\{ allow: inherited \}\)\)/);
  assert.match(bundle, /return \[\.\.\.this\.options\.workerTools\];/);
  assert.match(bundle, /stageDisposers\.push\(scope\.tools\.restrict\(\{ allow: inherited \}\)\);/);
});

test('Fusion tree activation uses flat input and disposes only its exact Worker', async () => {
  const parent = { id: 'lead', session: { header: {} } };
  const resident = new Map([['sibling', { id: 'sibling' }]]);
  let spec, disposed = 0;
  const ctx = {
    agents: { get: id => resident.get(id) },
    subagents: {
      rootOf: () => parent,
      getProvider: () => ({ prepareContinuable() {}, inheritsParentContext: false }),
      async startActivation(input) {
        spec = input;
        resident.set(input.childId, { id: input.childId, session: { header: { parentSession: parent.id } } });
        return { childId: input.childId, messageId: 'accepted-tree', result: new Promise(() => {}),
          async dispose() { disposed++; resident.delete(input.childId); } };
      },
    },
  };
  const transport = new Transport(ctx);
  await transport.start(parent, { childId: 'worker-tree', label: 'work', brief: 'task', route: { provider: 'fixture', model: 'worker' } }, new AbortController().signal);
  assert.equal(spec.parent, parent);
  assert.equal('request' in spec, false);
  assert.equal(spec.prompt[0].text, 'task');
  assert.equal(spec.agentOptions.model, 'worker');
  await transport.release(parent, 'worker-tree');
  assert.equal(disposed, 1);
  assert.equal(resident.has('worker-tree'), false);
  assert.equal(resident.has('sibling'), true);
});
