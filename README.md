# dsh-mathmodel-desktop — DeepSeek Math-Modeling Desktop

A general-purpose coding desktop distribution built on the official `dsh-desktop` Electron shell. “Math-Modeling Desktop” is the distribution name, not a usage restriction. The current release **0.2.2-rc.5** packages the official DeepSeek Harness (`@deepseek-ai/dsh` `0.2.2-rc.5`, all 330 official DSH packages pinned to that version) Web GUI, the `@linxin666/dsh-web-all` `0.4.21` web plugin family, a standalone Node.js runtime (Node 24.20.0 / npm 11.19.0 / pnpm 11.24.0), the dsh host, and a preinstalled profile with the official web bundles, the **dsh-mathmodel** `0.1.2` extension and three locally-advanced fork plugins. No preinstalled Node, npm or dsh CLI is required. [v0.2.2-rc.5](https://github.com/wangzhiguan72-droid/dsh-mathmodel-desktop/releases/tag/v0.2.2-rc.5) is published as the latest release; the default update feed routes older clients through the `0.1.3-bridge.1` data-aware updater before offering `0.2.2-rc.5`.

The three core forks are merged with upstream by absorbing its essence while preserving local advances (suffix `+mathmodel.3`): **Model Fusion** `0.2.12+mathmodel.3` adopts the upstream rc.5 native host (scoped tool restriction, batch execution, named subagent tree, activation lifecycle) and keeps only the client `sessions`/`remote`/`remote.session` injection; **Agent Teams** `0.1.33+mathmodel.3` adopts the upstream lib and named-tree delivery while keeping the strict fail-closed peer matrix and behavior regressions; **Context** `0.93.0+mathmodel.3` adopts upstream-native receiver attribution while keeping the interleaved-registration restore regressions. Other plugins follow upstream directly (Sandbox Auto `0.2.0`, mathmodel `0.1.2`).

English | [中文](README.zh.md)

The working tree has a pre-task capability picker for web tools, Skills, delegation and external image tools, plus Host extension inventory, persistent confirmation snapshots and mutation guards after the first turn; see [implementation and verification](docs/task-capabilities.md).

## Math-modeling capability

Real DeepSeek requests now validate the capability guards and a first cache/cost/quality pilot; see the [measurement report](docs/deepseek-cache-cost-quality-2026-10-15.md) and [code crossover experiment](docs/deepseek-code-cache-cost-quality-2026-10-16.md) for receipts and limitations.

Follow-up [repairs and permission/recovery checks](docs/permissions-recovery-2026-10-16.md) cover credential error redaction, recoverable image-connection changes, benchmark file restrictions, approval denial and cold session recovery.

The bundled plugin `@deepseek-harness/dsh-mathmodel` 0.1.2 (`plugins/dsh-mathmodel`, wired into the profile as a `file:` dependency) provides:

- Manual skill cards (dynamic scan of `~/.dsh-mathmodel/skills/*/mathmodel-card.yml`; confirm writes a draft into the input box, never auto-sends)
- Dependency preflight (Python scientific stack, XeLaTeX, latexmk, Draw.io, Poppler)
- Vision understanding and controlled image generation (credential allowlist, paid-call confirmation, budget/quantity limits, secret redaction)
- The `editable_ppt_image` specialized image pipeline (Codex backend guard)
- Fail-closed version gate: `src/version.js` includes `0.2.2-rc.5` alongside the previously supported RC versions.

## Build

```sh
npm install
npm run prepare-runtime
npm run dist:win         # dist/*.exe (nsis) + *.zip
```

`npm start` runs the app unpackaged against the staged `resources/runtime/` for development.

Wait for runtime staging to finish before packaging. The distributed profile uses `build/profile.cordis.patch.yml`, with hooks and skills resolved under the selected `DSH_HOME`. This build's uninstaller preserves personal Harness data and external skill libraries. Upgrading an existing installation needs separate verification because it invokes the previous uninstaller.

On Windows, `npm run verify:win` launches the unpacked EXE in a temporary home and checks the full profile, first seed, restart, relocation and preserved user patch. Pass a different unpacked directory as an argument. It creates a skill fixture, uses an isolated child environment, preserves diagnostics and clears its authenticated URL on exit. `DSH_DESKTOP_USER_DATA` isolates Electron data during verification; `DSH_DESKTOP_HEADLESS=1` hides the window.

The separate `build-windows-install-fixture.mjs` and `verify-windows-install.mjs` scripts build and verify an NSIS package with a fixed test identity. They check compiler identity and hashes before installing, run the installed EXE, then uninstall and verify preserved data and the existing production installation. See [Git Graph and NSIS verification](docs/windows-git-graph-nsis-followup.md) for commands and results.

See [README.zh.md](README.zh.md) for the full documentation (layout, upgrade path, security model, known limitations).

See [historical rc.3 test and adaptation evidence](docs/test-fixtures-rc3.md) for that release's test scopes and limits. Custom mathmodel/imagegen/editable-ppt presets are user-managed and are not bundled by this plugin.

See [historical Windows rc.3 verification](docs/windows-rc3-verification.md) for that release's full-profile and artifact checks. Current update and rollback evidence is recorded in [desktop update verification](docs/desktop-updates-verification.md).

## Desktop updates (Windows 0.1.1+)

Windows desktop 0.1.2 connected the existing lower-left Harness update button to the desktop updater. When a newer desktop release appears, the button highlights it. The user reviews the version, confirms download, then separately confirms installation and restart; the app downloads, verifies, and replaces the complete desktop package without manual ZIP extraction. Browser and ordinary CLI installations keep their own update behavior. The update settings menu can change the feed or disable startup checks.

The session format changed from V3 to V4 at desktop 0.1.3, so the update route uses a data-aware bridge: `0.1.3-bridge.1` first installs an updater that snapshots the application home and Electron user data before a format change (restoring them with the previous program on failed boot or manual rollback) while retaining the V3 runtime. That bridge remains the base route of the current feed, which now offers `0.2.2-rc.5` (Harness `0.2.2-rc.5`, V4 sessions) as the upgrade target. Each installation still asks for confirmation. A new official Harness release does not itself publish a new desktop package.

Version 0.1.0 had no in-app update entry. Its one-time migration to 0.1.1 used the maintainer's `scripts/bootstrap-installed-desktop.mjs` at that time: the verified ZIP and NSIS package were checked, personal data was backed up, and the complete application was replaced at the existing install path. Isolated failure-recovery and successful-boot trials passed; the personal installation also migrated to 0.1.1 with a healthy GUI. The old program and personal data snapshots remain available. The personal installation later updated from 0.1.1 to 0.1.2 through a full-directory swap and passed boot and GUI checks. The published [v0.1.2 release](https://github.com/wangzhiguan72-droid/dsh-mathmodel-desktop/releases/tag/v0.1.2) replaced the unpublished 0.1.1 candidate. These are historical results; the personal 0.1.3 installation has passed independent verification, and both new releases are publicly available. The maintenance CLI only supports read-only `--check`; its former automatic upgrade and partial rollback commands fail closed. See [verification evidence](docs/desktop-updates-verification.md).

The current release is [v0.2.2-rc.5](https://github.com/wangzhiguan72-droid/dsh-mathmodel-desktop/releases/tag/v0.2.2-rc.5) (latest). The personal installation has passed the rc.5 upgrade and an independent live check: 79 historical sessions readable (0 running), the user `cordis.patch.yml` preserved byte-for-byte and the Fusion ledger intact, with no paid model requests during verification. The release planner verifies the bridge and kernel assets and their routed manifest before publication; the published online manifest was anonymously re-downloaded and confirmed byte-identical to the local bridge-route manifest. See the [0.2.2-rc.5 upgrade record](docs/kernel-0.2.2-rc5-upgrade-2026-12-13.md) and [release checks](docs/desktop-updates-verification.md#发布边界).
