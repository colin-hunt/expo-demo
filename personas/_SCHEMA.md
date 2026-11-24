# Persona format

A persona is one YAML file in this folder. The file name is its id:
`first-timer.yaml` runs as `first-timer`. Files that start with `_` are not
personas.

A persona is data. `.eas/persona/render.mjs` checks it and turns it into the
agent's prompt; the agent never sees this file, the YAML, or anything about
the app beyond what `knowledge_level` allows.

Write behaviour, not biography. "Retired, 68" changes no decision on screen;
`reading: skips` changes every one.

## Keys

| Key | Type | What it controls |
| --- | --- | --- |
| `label` | string | The persona's name in reports. |
| `knowledge_level` | `blind` \| `briefed` \| `expert` | What the persona is told about the app (below). |
| `knows` | list | Facts about the app the persona was told, in their own words. Must be empty for `blind`. Leave a feature out to test whether it is found; put it in to test whether it is usable. |
| `believes` | list | Assumptions they bring, which may be wrong, usually habits from other apps. Each contradiction on screen is a finding. |
| `goal` | string | What they came to do, in their words. No feature or screen names. |
| `tech_literacy` | `low` \| `medium` \| `high` | How they behave when stuck (below). |
| `reading` | `skips` \| `skims` \| `reads` | How they treat text on screen (below). |
| `patience.actions` | integer | Most actions before they give up. |
| `patience.dead_ends` | integer | Give up after this many actions in a row with no progress. |
| `never` | list | Things they refuse to do, as actions: "create an account". If the app requires one, the run ends as `wall`. |
| `voice` | string | How they talk in the report's quotes. |
| `perceives` | `screen` \| `names` | Optional, default `screen`. `names`: they find controls only by their accessibility name, and an unnamed control does not exist for them. |
| `device_context` | list | Optional. Conditions to hold during the run, such as "one-handed". |
| `notes` | string | Optional. Why this persona exists, for the person choosing which to run. Never sent to the agent. |

## knowledge_level

What the agent is told about the app comes from `_app.yaml`, which is the
only app-specific file:

| Level | The agent is told |
| --- | --- |
| `blind` | Nothing. |
| `briefed` | `purpose`: one sentence on what the app is for. |
| `expert` | `purpose` and `vocabulary`: the app's features and their names. |

## tech_literacy

- `low`: does not guess. Taps only what plainly says what it does. Reads an
  unexpected screen as "I broke it". Does not go back to recover or retry an
  error.
- `medium`: tries one alternative when blocked, uses back and the tab bar to
  recover, tolerates one unexplained screen.
- `high`: probes systematically, looks for settings, recognises conventions
  from other apps, recovers from most dead ends.

## reading

- `skips`: dismisses onboarding, dialogs and permission explanations unread.
  Acts on icons and position.
- `skims`: reads headings and button labels only.
- `reads`: reads everything before tapping.
