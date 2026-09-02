Open a pull request on GitHub that adds the Claude Code EAS workflow and its prompt files to the repository.

The GH_TOKEN environment variable is set. Use the `gh` CLI for GitHub. Run `gh auth setup-git` once so git can push with the same token. Set `git config user.name "Claude Code"` and `git config user.email "noreply@anthropic.com"` in the clone.

1. Clone the repository with `gh repo clone colin-hunt/expo-demo /tmp/repo`.
2. In the clone, create the branch `claude/eas-claude-workflow` from `main`. If that branch already exists on the remote, check it out instead.
3. Copy these files from the current working directory into the same paths in the clone: `.eas/workflows/claude.yml`, `prompts/hello.md`, `prompts/simulator-session.md`, `prompts/open-pr.md`.
4. Stage only those four files. Commit with the message "Add Claude Code EAS workflow and prompts". Push the branch.
5. If no pull request is open from that branch, run `gh pr create` against `main`. The title is "Add Claude Code EAS workflow". The body explains the workflow, the prompt input, and each prompt file in a few sentences. Do not merge.
6. Create the `out` directory in the current working directory and write `{"pr_url": "<url>", "branch": "claude/eas-claude-workflow"}` to `out/result.json`.
7. Reply with the pull request URL.

Never push to `main`. Do not edit any other files.
