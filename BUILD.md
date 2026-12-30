# Build and verify Cursor Clip

## Native application

Use macOS13 or later with Xcode command-line tools and Bun. In a clean clone:

```sh
bun install --frozen-lockfile
bun run typecheck
bun run test
bun run build
bun run verify
```

The default build packages Swift `CursorClip`, signs it locally, and writes DMG/ZIP metadata under `native/artifacts`. The application bundle itself stays in an owned temporary build directory. Both `bun build.ts` and `bun run dmg` are compatibility aliases for this native builder.

Verification uses synthetic data only. The early-boundary probe creates a marked native clone and a unique named pasteboard; it does not open the app normally or use the general clipboard. A logged-in macOS session is needed for that probe. Optional `bun run verify:integration` exercises a disposable paste target and visibly opens synthetic fixture windows; it is separate from ordinary unit tests. Do not point fixture tools at private data.

## Encrypted legacy migration

The optional [migration utility guide](tools/legacy-migration/README.md) explains building a signed helper and matching native app. Native CDHash pinning remains enforced. The helper uses official safeStorage operations through anonymous pipes; it does not reimplement or bypass encryption. Keep original encrypted files and backups before adoption. Actual private-data adoption and original permission prompts remain untested.

## Website

```sh
bun run site:build
bun site/serve.ts
```

The static website remains a separate tool under `site/`. Existing `site/release.json` continues to describe the already published release; source version2.0.0 does not publish or replace it. No site deployment or new GitHub release is performed by a native build.
