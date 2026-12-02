# Collaborative Browser Extension

A browser extension prototype for collaborative browsing: shared cursors, drawings, chat, and text-selection highlights on any web page. Built for Chrome (MV3) and Firefox (MV2) from one TypeScript source tree.

Created as part of a bachelor thesis in the course [Communication, Knowledge, Media](https://www.fh-ooe.at/en/campus-hagenberg/studiengaenge/bachelor/kommunikation-wissen-medien/) at the [University of Applied Sciences Upper Austria](https://www.fh-ooe.at/en/).

> **Backend note:** the prototype expects a Firebase project whose Firestore rules allow the session model. The project config committed in this repo contains placeholders. The previously shared Firebase project now rejects anonymous reads/writes with `PERMISSION_DENIED`, so create your own project (or use the PocketBase adapter plan) before expecting live sessions.

## Features

- Create a session and share its ID, or join an existing session
- See other users' cursors and follow or jump to them
- Draw, move, resize, label, and delete shapes
- Chat with formatted messages and links
- Share text selections with per-user highlight colors
- Toggle the sidebar and persist settings per browser profile

## Requirements

- Node.js >= 22.12
- pnpm 10
- Chrome/Chromium or Firefox >= 115

## Setup

```bash
pnpm install
```

### Firebase

The extension reads its config from `src/firebase-config.ts`. The committed file contains placeholders so the project builds out of the box:

1. Create a Firebase project and a Firestore database.
2. Add a web app and copy its config into `src/firebase-config.ts`.
3. Publish prototype Firestore rules. The checked-in [firestore.rules](firestore.rules) is the exact rule set used for local testing:

```js
rules_version = '2';
service cloud.firestore {
  match /databases/{database}/documents {
    match /sessions/{sessionId} {
      allow read, write: if true;

      match /{document=**} {
        allow read, write: if true;
      }
    }
  }
}
```

The original project used a time-boxed rule (`request.time < timestamp.date(2023, 10, 8)`) which expired and produced `PERMISSION_DENIED`; replace it with the rules above for a local test. They are unauthenticated and public — use them only while testing, never for a deployed app.
4. Keep the real config local. Commits redact the API key; do not rely on a key being present in git.

## Development and build

```bash
pnpm dev            # Chrome watch build
pnpm dev:firefox    # Firefox watch build
pnpm build          # both targets
pnpm build:chrome   # dist/chrome (MV3)
pnpm build:firefox  # dist/firefox (MV2)
pnpm check-types    # vue-tsc
pnpm test:e2e       # builds both targets, runs Playwright
```

Load `dist/chrome` or `dist/firefox` as an unpacked/temporary extension. After a rebuild, reload the extension and refresh the page. There is no HMR for content scripts.

## Testing

The Playwright suite validates both manifests and loads `dist/chrome` headlessly. It asserts the shadow-hosted sidebar, untouched page inputs, and the popup, and fails if the suite touches Firestore. The default suite does not create a session.

A live two-profile session check needs a Firebase project that accepts anonymous writes; see the backend note above.

## Architecture

See [docs/features/extension-architecture.md](docs/features/extension-architecture.md) for the build targets, runtime contexts, store/storage contract, background service, shadow-DOM isolation, coordinate model, security notes, and known limitations.

## Known limitations

- No authentication, retention policy, or safe Firestore rules; session IDs are bearer tokens.
- One user document per browser profile, so two tabs overwrite each other's cursor.
- Closing a tab leaves the user document until an explicit leave.
- Inactive tabs do not catch up on missed updates.
- MV3 may suspend the background worker; watchers rehydrate on the next command but can miss updates in between.
- Selection highlighting only covers text inside a single text node.
- Messages are not scoped to a page URL.

## Author

The author of this extension is [Jakob Osterberger](https://jkoster.com). Special thanks to supervisor [FH-Prof. DI (FH) Dr. Johannes Schönböck](https://pure.fh-ooe.at/de/persons/johannes-sch%C3%B6nb%C3%B6ck) for his support and guidance.

The accompanying bachelor thesis describes the original prototype and its evaluation.
