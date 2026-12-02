# Documentation

* [Extension architecture](features/extension-architecture.md) - How the modernized collaborative browsing extension builds, runs across contexts, syncs sessions, isolates its UI, and verifies itself.
* [Collaboration UX redesign](plans/03-collaboration-ux-redesign.md) - Replace the one-long-sidebar model with a presence HUD, guided session sheet, tabbed panel, annotation toolbar and clearer collaboration states.
* [Release and CI](runbooks/release.md) - How the extension is built, tested and published from a version tag.
* [Backend adapter — Firebase and PocketBase behind one seam](plans/02-backend-adapter.md) - Move all sync I/O behind a session-scoped TypeScript backend adapter after the modernization lands, keep Firestore, and add a self-hosted PocketBase backend with SSE realtime and a service-worker keepalive.
