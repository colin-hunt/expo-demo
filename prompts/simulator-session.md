Start a remote EAS simulator session, confirm it is running, stop it, and record the session for a later workflow.

Use the `eas` CLI. If `eas` is not on PATH, run `npx --yes eas-cli` in its place. Before any `eas` command, run `export EXPO_TOKEN="$EXPO_SIMULATOR_TOKEN"` so the CLI authenticates with a token that can create simulator sessions. Run `npm install` first if the CLI fails to read app.config.ts. Pass `--json --non-interactive` to every command and parse the JSON output.

1. Set NAME to `claude-$__WORKFLOW_JOB_ID`.
2. Start the session: `eas simulator -p ios --name "$NAME" --tag claude --out-config-type env --json --non-interactive`. Save the `id` field from the JSON output.
3. Confirm the session: `eas simulator:list --json --non-interactive --name "$NAME" --limit 1`. Report the `status` field.
4. Stop the session: `eas simulator:stop --id <id> --json --non-interactive`. Confirm that the returned status is STOPPED.
5. Run the list command from step 3 again. Create the `out` directory and write the single session object from the `sessions` array to `out/result.json`. Do not write the `remoteConfig` object or any token to any file or to your reply.
6. Reply with the session id, the status after stop, and the deviceRunSessionUrl.

Do not edit any other files.
