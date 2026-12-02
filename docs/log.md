# Decision log

## 2026-12-02

* **Decision**: modernize in one full pass — Vite 8 dual-target, strict TS, all components on Composition API, reference architecture — so old idioms do not survive; see [the architecture](/features/extension-architecture.md).
* **Decision**: the backend adapter waits for [extension modernization](/features/extension-architecture.md) to finish, instead of running alongside it — the adapter would otherwise be rewritten twice, once per toolchain and once per service layer.
* **Decision**: keep the Firebase project config out of version control (committed placeholders, real key local). The original time-boxed rules expired in 2023; [firestore.rules](../firestore.rules) is now the anonymous prototype rule set.
* **Decision**: keep Firestore and add PocketBase behind one session-scoped backend adapter, rather than branching inside the Firestore module or porting outright — see [the plan](/plans/02-backend-adapter.md). It keeps the working deployed path for comparison and gives the sync layer a single testable seam.
