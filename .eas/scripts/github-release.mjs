#!/usr/bin/env node
// The record of a new store binary: a GitHub release named vX.Y.Z on the
// commit it was built from, which also creates the git tag. Run by the "Tag
// Release" job of main-deploy-mobile.yml after the binary was submitted.
// Nothing triggers on the tag; it is a bookmark for "what shipped as 1.5.0",
// and the starting point of a hotfix branch (`git switch -c release/1.5.x v1.5.0`).
//
// Needs GH_TOKEN (contents: write) and GITHUB_REPO from the job's EAS
// environment. No dependencies: Node's own fetch.
//
//   node .eas/scripts/github-release.mjs <version> <sha> [notes-file]
//
// Idempotent: a tag that already exists on this commit is left alone (and
// gets its missing release); a tag on another commit fails the job, so a
// re-run of an old run never moves a tag or hides a version clash.

import fs from 'node:fs';

const GH_TOKEN = process.env.GH_TOKEN;
const GITHUB_REPO = process.env.GITHUB_REPO;

function fail(message) {
  console.error(message);
  process.exit(1);
}

async function gh(method, route, body) {
  const res = await fetch(`https://api.github.com/repos/${GITHUB_REPO}${route}`, {
    method,
    headers: {
      authorization: `Bearer ${GH_TOKEN}`,
      accept: 'application/vnd.github+json',
      'x-github-api-version': '2022-11-28',
      ...(body ? { 'content-type': 'application/json' } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`${method} ${route}: ${res.status} ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

async function main() {
  const [version, sha, notesFile] = process.argv.slice(2);
  if (!GH_TOKEN || !GITHUB_REPO) fail('GH_TOKEN and GITHUB_REPO must be set.');
  if (!/^\d+\.\d+\.\d+$/.test(version ?? '')) fail(`not a version: "${version}"`);
  if (!/^[0-9a-f]{40}$/.test(sha ?? '')) fail(`not a commit sha: "${sha}"`);
  const tag = `v${version}`;
  const notes = notesFile && fs.existsSync(notesFile) ? fs.readFileSync(notesFile, 'utf8').trim() : '';

  const existingTag = await gh('GET', `/git/ref/tags/${tag}`);
  if (existingTag) {
    const tagged = existingTag.object.type === 'tag'
      ? (await gh('GET', `/git/tags/${existingTag.object.sha}`)).object.sha
      : existingTag.object.sha;
    if (tagged !== sha) fail(`tag ${tag} already exists on ${tagged}, not on ${sha}; not moving it`);
    const existingRelease = await gh('GET', `/releases/tags/${tag}`);
    if (existingRelease) {
      console.log(`${tag} already released: ${existingRelease.html_url}`);
      return;
    }
  }

  const release = await gh('POST', '/releases', {
    tag_name: tag,
    target_commitish: sha,
    name: tag,
    body: notes || 'Bug fixes and improvements.',
    draft: false,
    prerelease: false,
  });
  console.log(`${tag} released at ${sha.slice(0, 7)}: ${release.html_url}`);
}

main().catch((e) => fail(e.message ?? String(e)));
