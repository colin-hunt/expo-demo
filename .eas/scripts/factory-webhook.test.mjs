// Tests for src/app/api/factory/github+api.ts. Node runs the TypeScript route
// directly (type stripping). Expo's API is replaced with a fetch stub.
import { test, beforeEach, afterEach } from 'node:test';
import assert from 'node:assert/strict';
import { createHmac } from 'node:crypto';
import { POST, GET } from '../../src/app/api/factory/github+api.ts';

const SECRET = 'test-secret';
const PROJECT = 'PVT_test_project';
const URL_ = 'https://example.expo.app/api/factory/github';

let calls;
const realFetch = globalThis.fetch;

beforeEach(() => {
  process.env.FACTORY_WEBHOOK_SECRET = SECRET;
  process.env.FACTORY_EXPO_TOKEN = 'robot-token';
  process.env.FACTORY_PROJECT_NODE_ID = PROJECT;
  calls = [];
  globalThis.fetch = async (url, init) => {
    const body = JSON.parse(init.body);
    calls.push({ url, auth: init.headers.authorization, body });
    const data = body.query.includes('getOrCreateWorkflowRevisionFromGitRef')
      ? { workflowRevision: { getOrCreateWorkflowRevisionFromGitRef: { id: 'rev-1' } } }
      : { workflowRun: { createWorkflowRunFromGitRef: { id: 'run-1' } } };
    return new Response(JSON.stringify({ data }), { status: 200 });
  };
});
afterEach(() => {
  globalThis.fetch = realFetch;
});

function payload(overrides = {}) {
  return {
    action: 'edited',
    changes: { field_value: { field_type: 'single_select', field_name: 'Status', to: { name: 'Ready for agent' } } },
    projects_v2_item: {
      project_node_id: PROJECT,
      content_node_id: 'I_kwDOtest',
      content_type: 'Issue',
      updated_at: new Date().toISOString(),
    },
    sender: { login: 'colin-hunt', type: 'User' },
    ...overrides,
  };
}

function request(body, { event = 'projects_v2_item', sign = true, secret = SECRET } = {}) {
  const text = typeof body === 'string' ? body : JSON.stringify(body);
  const headers = { 'content-type': 'application/json', 'x-github-event': event, 'x-github-delivery': 'd-1' };
  if (sign) headers['x-hub-signature-256'] = 'sha256=' + createHmac('sha256', secret).update(text).digest('hex');
  return new Request(URL_, { method: 'POST', headers, body: text });
}

test('a drag into Ready for agent starts issue-fix with the node id', async () => {
  const res = await POST(request(payload()));
  assert.equal(res.status, 202);
  const json = await res.json();
  assert.equal(json.started, '.eas/workflows/issue-fix.yml');
  assert.equal(json.run, 'https://expo.dev/accounts/cloin/projects/expo-demo/workflows/run-1');
  assert.equal(calls.length, 2);
  assert.equal(calls[0].auth, 'Bearer robot-token');
  assert.deepEqual(calls[0].body.variables, { appId: '0579b877-aefa-4f74-a6eb-b6470f0ec12b', fileName: '.eas/workflows/issue-fix.yml', gitRef: 'main' });
  assert.deepEqual(calls[1].body.variables, { revisionId: 'rev-1', gitRef: 'main', inputs: { issue: 'I_kwDOtest' } });
});

test('a drag into Reproducing starts issue-repro', async () => {
  const p = payload();
  p.changes.field_value.to.name = 'Reproducing';
  const res = await POST(request(p));
  assert.equal((await res.json()).started, '.eas/workflows/issue-repro.yml');
});

test('a bad or missing signature is 401 and calls nothing', async () => {
  assert.equal((await POST(request(payload(), { secret: 'wrong' }))).status, 401);
  assert.equal((await POST(request(payload(), { sign: false }))).status, 401);
  assert.equal(calls.length, 0);
});

test('ping is answered', async () => {
  const res = await POST(request({ zen: 'hi' }, { event: 'ping' }));
  assert.equal(res.status, 200);
  assert.equal((await res.json()).pong, true);
});

for (const [name, mutate] of Object.entries({
  'another column': (p) => (p.changes.field_value.to.name = 'In review'),
  'another project': (p) => (p.projects_v2_item.project_node_id = 'PVT_other'),
  'another field': (p) => (p.changes.field_value.field_name = 'Waiting on'),
  'a draft issue': (p) => (p.projects_v2_item.content_type = 'DraftIssue'),
  'a bot sender': (p) => (p.sender = { login: 'github-actions[bot]', type: 'Bot' }),
  'an old delivery': (p) => (p.projects_v2_item.updated_at = new Date(Date.now() - 11 * 60 * 1000).toISOString()),
  'a created action': (p) => (p.action = 'created'),
  'no new value': (p) => delete p.changes.field_value.to,
})) {
  test(`${name} is ignored with 200 and starts nothing`, async () => {
    const p = payload();
    mutate(p);
    const res = await POST(request(p));
    assert.equal(res.status, 200);
    assert.ok((await res.json()).ignored);
    assert.equal(calls.length, 0);
  });
}

test('an Expo API error is 502', async () => {
  globalThis.fetch = async () => new Response(JSON.stringify({ errors: [{ message: 'nope' }] }), { status: 200 });
  const res = await POST(request(payload()));
  assert.equal(res.status, 502);
  assert.match((await res.json()).error, /nope/);
});

test('missing configuration is 500', async () => {
  delete process.env.FACTORY_EXPO_TOKEN;
  assert.equal((await POST(request(payload()))).status, 500);
});

test('GET is 405', () => {
  assert.equal(GET().status, 405);
});
