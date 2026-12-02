# Collaborative Browser Extension

A browser extension prototype for collaborative browsing: shared cursors, drawings, chat, and text-selection highlights on any web page. Built for Chrome (MV3) and Firefox (MV2) from one TypeScript source tree.

Created as part of a bachelor thesis in the course [Communication, Knowledge, Media](https://www.fh-ooe.at/en/campus-hagenberg/studiengaenge/bachelor/kommunikation-wissen-medien/) at the [University of Applied Sciences Upper Austria](https://www.fh-ooe.at/en/).

> **Backend note:** the prototype needs a Firebase project with anonymous prototype rules. Configure it through `VITE_FIREBASE_*` (see below) and publish the checked-in [firestore.rules](firestore.rules). These rules are public and intended for local testing only.

## Features

- Create a session and share its ID, or join an existing session
- See other users' cursors and follow or jump to them
- Draw, move, resize, label, and delete translucent notes
- Follow someone's scroll position, with pause/resume
- Chat with formatted messages, links, join/leave events and unread badges
- Share text selections with per-user highlight colors
- Guided create/join/profile sheets and a People / Notes / Chat panel

## Interface

![Collaborative session on Wikipedia](docs/assets/screenshots/session-people.png)

*Ada and Grace in a session on the Wikipedia article "Collaborative editing": shared cursor, author-colored note, People/Notes/Chat tabs and the floating annotation palette. Wikipedia content is CC BY-SA.*

![Guided session setup](docs/assets/screenshots/setup-sheet.png)

*The guided session sheet replaces browser prompts: name and color, then an invite link. More views: [notes](docs/assets/screenshots/session-notes.png), [chat](docs/assets/screenshots/session-chat.png), [popup](docs/assets/screenshots/popup.png).*

## Requirements

- Node.js >= 22.12
- pnpm 10
- Chrome/Chromium or Firefox >= 115

## Setup

```bash
pnpm install
```

### Firebase

The extension reads its Firebase config from `VITE_FIREBASE_*` environment variables at build time. `src/firebase-config.ts` only maps those variables; no project values are committed.

1. Create a Firebase project and a Firestore database.
2. Copy `env.example` to `.env.local` and fill in the values from **Project settings → General → Your apps → Web app → SDK setup and configuration**:

```bash
cp env.example .env.local
```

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
4. Keep `.env.local` out of git. For releases, add the same six names as repository secrets (`VITE_FIREBASE_API_KEY`, `VITE_FIREBASE_AUTH_DOMAIN`, `VITE_FIREBASE_PROJECT_ID`, `VITE_FIREBASE_STORAGE_BUCKET`, `VITE_FIREBASE_MESSAGING_SENDER_ID`, `VITE_FIREBASE_APP_ID`); the release workflow injects them into `pnpm build`.

The config is compiled into the background bundle, so rebuild and reload the extension after changing `.env.local`.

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

## Release

CI (`.github/workflows/ci.yaml`) runs on every push and pull request: install, typecheck, build both targets, then the Playwright suite.

A tag matching `v*.*.*` triggers `.github/workflows/release.yaml`. It repeats the checks, packages the extension, and creates a GitHub release with `dist-chrome.zip`, `dist-firefox.zip`, and `dist.zip`. Tags containing `-alpha`, `-beta`, or `-rc` are published as pre-releases.

```bash
pnpm release:artifacts      # local build + all three zips
pnpm version:patch          # bump + commit + tag (also minor/major)
git push --follow-tags      # push the commit and tag
```

See [docs/runbooks/release.md](docs/runbooks/release.md) for the full process and failure checklist.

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
