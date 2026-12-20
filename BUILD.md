# Release acceptance

The released app is a compact, local clipboard history utility with a matching download page.

| Requirement | Verification |
|---|---|
| Retain history for 30 days | `bun test history.test.ts` |
| Delete individual items persistently | `bun test history.test.ts` |
| Preserve automatic-paste preference | `bun test settings.test.ts` |
| Keep the popup on screen | `bun test history.test.ts` |
| Readable palette and controls | `bun test design.test.ts` plus native screenshot inspection |
| Bottom-right toggle shares menu state | Native popup and menu interaction |
| Package installable DMG | Mount, inspect app and Applications link, verify signature |
| Describe release honestly | macOS/architecture/signing requirements visible on site and release |

The menu bar app stays running when its popup closes. Disabled automatic paste must still restore clipboard content without posting paste events. Website and release artifacts must contain no clipboard history, credentials, machine-specific personal paths or development environment instructions.
