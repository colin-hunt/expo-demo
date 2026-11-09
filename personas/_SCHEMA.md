# Persona schema

A persona is data, not a prompt. One YAML file per persona, and the filename
stem is the persona id: `first-timer.yaml` is the persona the swarm runs as
`first-timer`.

The swarm is `.eas/workflows/persona-swarm.yml`. It runs every persona listed
there in parallel against one build, each in its own EAS Simulator session,
driven by Claude Code on an EAS agent job, following `prompts/persona-test.md`. Adding a persona is
two edits: a file here, and a job in the workflow.

Keep a persona to behaviour and knowledge. Do not write demographic colour that
does not change a decision on screen. "Retired, 68" tells the driver nothing;
`reading: skips` and `tech_literacy: low` tell it what to do at every step.

## Required keys

### `id` (string)

Must equal the filename stem.

### `label` (string)

Human-readable name for reports. One short noun phrase.

### `knowledge_level` (enum: `blind` | `listing` | `briefed` | `expert`)

The knowledge dial, and the reason this test exists. It bounds what the lead
is permitted to put in the driver's brief:

| Level | The brief may contain |
|---|---|
| `blind` | The goal in plain user language, with no app terminology, no feature names, no screen or route names. Nothing else about the app. |
| `listing` | The above, plus whatever the app's own store listing says. The lead fills `knows` at run time from the repo's store metadata. |
| `briefed` | The above, plus one sentence on what the app is for, the kind of thing an app-store subtitle says. Still no feature list. |
| `expert` | The above, plus the app's feature list and vocabulary. |

`blind` and `listing` both require an **empty** `knows` in the file. For
`listing` that is not because the persona knows nothing; it is because what it
knows is not knowable until run time, when the lead reads the store metadata.

### `knows` (list of strings)

Explicit facts this persona has been told, in the persona's own words. Empty for
`blind` and `listing`. This is the fine-grained control: to test whether a
feature is discoverable, leave it out; to test whether it is usable once found,
put it in.

Each entry must be something a person could plausibly have been told, not an
implementation detail.

### `believes` (list of strings)

Assumptions the persona carries in, which may be wrong. Usually habits
transferred from a different app: "the plus button in the corner is how you add
things", "swiping left deletes". Mental-model mismatch is where most real
friction lives, and this is how you plant it deliberately.

The driver acts on these until the screen contradicts them, and every
contradiction is a friction event.

### `goal` (string, or the literal `derive`)

What the persona came to do, phrased the way *they* would say it. "Figure out
what to pack", not "create a trip". App terminology in a `blind` persona's goal
defeats the whole run.

`derive` means the lead writes the goal from the app's own description at run
time, following the briefing rules for the persona's `knowledge_level`. Prefer
an explicit goal: it is the run's independent variable, and five runs are only
comparable across commits if the goal did not drift.

### `tech_literacy` (enum: `low` | `medium` | `high`)

How the persona behaves under friction, not how clever it is:

- `low`: does not guess. Taps only what plainly says what it does. Reads an
  unexpected screen as "I broke it". Does not use back-navigation to recover
  and does not clear an error by retrying.
- `medium`: will try one alternative when blocked, uses back and the tab bar
  to recover, tolerates one unexplained screen.
- `high`: probes systematically, expects settings to exist and looks for them,
  recognises conventions from other apps, recovers from most dead ends.

### `reading` (enum: `skips` | `skims` | `reads`)

- `skips`: dismisses onboarding, modals, and permission rationale without
  reading. Acts on icons and position. This finds the friction most teams never
  see, because the team has read the copy.
- `skims`: reads headings and button labels only. Ignores body text.
- `reads`: reads everything before tapping, including fine print.

### `patience` (map)

- `actions` (int): hard cap on device actions before the run must abandon.
  Makes give-up measurable instead of a matter of mood.
- `dead_ends` (int): abandon after this many consecutive friction events with
  no forward progress.

### `never` (list of strings)

Hard refusals. The driver must not do these even to complete the goal. If the
app requires one, the run stops with a `wall` friction event and reports it.
That is the most valuable finding a persona produces, because it is a real
person leaving.

Write them as observable actions: "create an account", "grant notification
permission on first ask", "enter a payment method".

### `voice` (string)

One sentence on how the persona narrates. Affects the prose reaction quotes
only. The structured log stays factual regardless.

## Optional keys

### `device_context` (list of strings)

Conditions to hold during the run, e.g. "one-handed, thumb reach only",
"relies on the accessibility label because the icon is unreadable". Only list
what the driver can actually honour with the device verbs available. A persona
that relies on the accessibility tree's names instead of the screenshot inverts
the driver's normal rule, and must say so here explicitly.

### `entry_state` (enum: `cold-install` | `signed-in`, default `cold-install`)

`cold-install` is the natural state of a fresh simulator session and needs no
setup. `signed-in` needs seeded credentials, which the swarm does not provide;
a persona that requires it stops with `blocked-by-environment`.

### `notes` (string)

What this persona is for, and what it is not for. Written for the human
choosing which personas to run, not for the driver. Never passed to the driver.
