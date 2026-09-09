# Proof captures for #65

Replay captures for the Runtime version info-button crash on issue
[#65](https://github.com/colin-hunt/expo-demo/issues/65), taken at base commit
`ed79e48e363fc2aff9ed0a1a892c01bf4c31bd63`.

Method: one EAS Simulator session on a reused `development-simulator` dev
client, replaying the triage steps before the fix and again after Fast Refresh.
Simulator run: https://expo.dev/accounts/cloin/projects/expo-demo/simulator-sessions/01a08871-4421-7cd1-84d5-5b9e60944a57

`before-*` frames are the unfixed tree, `after-*` the fixed one; the numbers
are the replay verb index. `decisive-before.png` / `decisive-after.png` are
copies of the frame where the failure is legible (verb 4, the ⓘ tap).

Not merged, and not part of the fix diff.
