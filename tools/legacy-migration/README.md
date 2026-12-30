# Optional encrypted-history migration utility

This small one-time safeStorage bridge exists only to import or recover data produced by old Cursor Clip versions. It has no app UI, history manager, clipboard capture, renderer or preload script. It is not included in the default native build or dependencies.

From the repository root:

```sh
bun install --cwd tools/legacy-migration --frozen-lockfile
bun tools/legacy-migration/node_modules/electron/install.js
bun run build:legacy-migration
bun run test:legacy-migration
```

The explicit build creates the separate helper plus a matching Swift app with the helper's strict CDHash pin. Use that matching pair; an arbitrary Electron executable is not accepted. The optional test uses only a disposable synthetic directory and `--use-mock-keychain`; plaintext fixture data passes through anonymous pipes, while persisted history remains encrypted.

For actual adoption, quit the old app, retain its encrypted data backup, and choose the matching helper through the native app's migration/recovery menu. Original permission prompts and actual private-data adoption remain untested. The default app never loads Electron in normal use.
