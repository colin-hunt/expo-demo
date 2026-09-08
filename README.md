# Proof captures for colin-hunt/expo-demo#53

Base commit `26265298b5b13b6bedb0f430590b58cdd5d913ef`, iOS, EAS cloud simulator.
Simulator run: https://expo.dev/accounts/cloin/projects/expo-demo/simulator-sessions/01a08087-8058-7c84-b434-ceae2251fd07

Method: one session, one reused development-client build
(`5ae3c037-5b66-4813-b292-ae3aa635b309`, fingerprint `0f42717a`). The triage
replay ran twice against the same binary — `before-*` on the unfixed tree,
`after-*` on the fixed tree pushed over Fast Refresh. Precondition throughout:
system appearance **Dark**, in-app Theme set to **Light**.

| File | Shows |
|---|---|
| `before-01` / `after-01` | Trips home, Theme still "System" |
| `before-02` / `after-02` | Settings screen, Theme still "System" (correctly dark) |
| `before-03` / `after-03` | Theme picker menu open |
| `before-04` / `after-04` | **Decisive** — Settings after selecting Light with the system dark |
| `before-05` / `after-05` | Trips tab, the JS-drawn control for the same moment |
| `after-06` | Mirror case: system Light + app Dark |
| `reset-to-system`, `reset-confirm-system-dark` | Fixed tree returning control to the system appearance |

`decisive-before.png` / `decisive-after.png` are copies of the `04` pair.

Not merged. Referenced from the pull request for #53.
