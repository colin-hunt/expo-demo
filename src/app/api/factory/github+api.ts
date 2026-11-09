// POST /api/factory/github
//
// The doorbell for the project board. A GitHub organization webhook posts
// every change to an item on the "Baggins factory" project here. When a
// person drags an issue to "Ready", this route starts the work workflow on
// `main`, with the issue's node id as the `issue` input. .eas/scripts/
// factory.mjs resolves the node id, takes the card, and does every GitHub
// write from there. This route writes nothing to GitHub and holds no GitHub
// token.
//
// Why a webhook and not a GitHub Action: project item events exist only as an
// organization webhook, and GitHub Actions has no trigger for them.
//
// Environment, set as "sensitive" variables on the EAS environment that the
// web deploy uses (secrets cannot be deployed to EAS Hosting):
//   FACTORY_WEBHOOK_SECRET   the secret typed into the webhook's settings
//   FACTORY_EXPO_TOKEN       an Expo robot user's access token, Developer
//                            role on the project, so it can only run workflows
//   FACTORY_PROJECT_NODE_ID  the project's node id (PVT_…); events for any
//                            other project are ignored
//
// Every request is answered 200 so GitHub shows it as delivered; the body says
// what happened. Only a bad signature is 401, and a GitHub or Expo failure 502.

const APP_ID = '0579b877-aefa-4f74-a6eb-b6470f0ec12b';
const ACCOUNT = 'cloin';
const PROJECT = 'expo-demo';
const GIT_REF = 'main';
const EXPO_GRAPHQL = 'https://api.expo.dev/graphql';

// Column name on the board -> workflow it starts. Any other column is a
// human move that starts nothing. The agent never writes this column itself,
// so a card can only land here by a drag.
// The file name is relative to .eas/workflows/, as the Expo API expects it.
// @ref LLP 0002#the-three-flows — only a drag to Ready starts a run
const COLUMNS: Record<string, string> = {
  Ready: 'work.yml',
};

// A delivery older than this is a replay or a very late retry. Deliveries are
// signed, so this only limits what a captured request can do.
const MAX_AGE_MS = 10 * 60 * 1000;

type Payload = {
  action?: string;
  changes?: { field_value?: { field_type?: string; field_name?: string; to?: { name?: string } } };
  projects_v2_item?: {
    project_node_id?: string;
    content_node_id?: string;
    content_type?: string;
    updated_at?: string;
  };
  sender?: { login?: string; type?: string };
};

const reply = (status: number, body: Record<string, unknown>) =>
  Response.json(body, { status, headers: { 'cache-control': 'no-store' } });

export async function POST(request: Request) {
  const secret = process.env.FACTORY_WEBHOOK_SECRET;
  const token = process.env.FACTORY_EXPO_TOKEN;
  const projectNodeId = process.env.FACTORY_PROJECT_NODE_ID;
  if (!secret || !token || !projectNodeId) {
    return reply(500, { error: 'FACTORY_WEBHOOK_SECRET, FACTORY_EXPO_TOKEN and FACTORY_PROJECT_NODE_ID must be set' });
  }

  const body = await request.text();
  if (!(await signatureMatches(secret, body, request.headers.get('x-hub-signature-256')))) {
    return reply(401, { error: 'signature mismatch' });
  }

  const event = request.headers.get('x-github-event');
  if (event === 'ping') return reply(200, { ok: true, pong: true });
  if (event !== 'projects_v2_item') return reply(200, { ignored: `event ${event}` });

  let payload: Payload;
  try {
    payload = JSON.parse(body);
  } catch {
    return reply(200, { ignored: 'body is not JSON' });
  }

  const item = payload.projects_v2_item ?? {};
  const change = payload.changes?.field_value;
  const column = change?.to?.name;
  const ignored = (reason: string) => reply(200, { ignored: reason, delivery: request.headers.get('x-github-delivery') });

  if (payload.action !== 'edited') return ignored(`action ${payload.action}`);
  if (item.project_node_id !== projectNodeId) return ignored('another project');
  if (change?.field_type !== 'single_select') return ignored(`field type ${change?.field_type}`);
  if (change.field_name && change.field_name !== 'Status') return ignored(`field ${change.field_name}`);
  if (!column) return ignored('no new column in the payload');
  if (item.content_type !== 'Issue') return ignored(`content type ${item.content_type}`);
  if (!item.content_node_id) return ignored('no content node id');
  if (payload.sender?.type !== 'User') return ignored(`sender ${payload.sender?.login} is a ${payload.sender?.type}`);
  const age = Date.now() - Date.parse(item.updated_at ?? '');
  if (!(age < MAX_AGE_MS)) return ignored('delivery is older than 10 minutes');
  const workflow = COLUMNS[column];
  if (!workflow) return ignored(`column "${column}" starts nothing`);

  try {
    const revision = await expo<{ workflowRevision: { getOrCreateWorkflowRevisionFromGitRef: { id: string } } }>(
      token,
      `mutation($appId: ID!, $fileName: String!, $gitRef: String!) {
        workflowRevision { getOrCreateWorkflowRevisionFromGitRef(appId: $appId, fileName: $fileName, gitRef: $gitRef) { id } }
      }`,
      { appId: APP_ID, fileName: workflow, gitRef: GIT_REF }
    );
    const run = await expo<{ workflowRun: { createWorkflowRunFromGitRef: { id: string } } }>(
      token,
      `mutation($revisionId: ID!, $gitRef: String!, $inputs: JSONObject) {
        workflowRun { createWorkflowRunFromGitRef(workflowRevisionId: $revisionId, gitRef: $gitRef, inputs: $inputs) { id } }
      }`,
      {
        revisionId: revision.workflowRevision.getOrCreateWorkflowRevisionFromGitRef.id,
        gitRef: GIT_REF,
        inputs: { issue: item.content_node_id },
      }
    );
    const id = run.workflowRun.createWorkflowRunFromGitRef.id;
    return reply(202, {
      started: workflow,
      column,
      issue: item.content_node_id,
      by: payload.sender?.login,
      run: `https://expo.dev/accounts/${ACCOUNT}/projects/${PROJECT}/workflows/${id}`,
    });
  } catch (error) {
    return reply(502, { error: error instanceof Error ? error.message : String(error) });
  }
}

export function GET() {
  return reply(405, { error: 'POST only; this is a GitHub webhook receiver' });
}

async function expo<T>(token: string, query: string, variables: Record<string, unknown>): Promise<T> {
  const res = await fetch(EXPO_GRAPHQL, {
    method: 'POST',
    headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
    body: JSON.stringify({ query, variables }),
  });
  const json = (await res.json().catch(() => null)) as { data?: T; errors?: { message: string }[] } | null;
  if (!res.ok || !json?.data || json.errors?.length) {
    throw new Error(`Expo API ${res.status}: ${json?.errors?.map((e) => e.message).join('; ') || 'no data'}`);
  }
  return json.data;
}

// GitHub signs the raw body with HMAC-SHA256 and sends `sha256=<hex>`.
async function signatureMatches(secret: string, body: string, header: string | null): Promise<boolean> {
  if (!header?.startsWith('sha256=')) return false;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)));
  const expected = Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('');
  const given = header.slice('sha256='.length);
  // Constant time, so the comparison leaks nothing about the expected value.
  if (given.length !== expected.length) return false;
  let diff = 0;
  for (let i = 0; i < expected.length; i++) diff |= expected.charCodeAt(i) ^ given.charCodeAt(i);
  return diff === 0;
}
