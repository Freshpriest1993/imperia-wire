# IW-027 — Windows desktop preview

Build on Windows x64 with Node.js 22 or 24 and npm. Initial dependency installation/build requires internet. No runtime Python, Node, or server required after packaging.

```powershell
npm.cmd install
npm.cmd test
npm.cmd start
```

Once tested, close the preview and run `npm.cmd run build:win`. Optional `npm.cmd run build:portable` creates a portable executable. Artifacts appear under `dist-desktop/`. These are unsigned development builds; verify before public distribution. The default Electron icon is a placeholder.

The desktop app uses `imperia://app/` and its own browser profile under `%APPDATA%\ROTWORKS Software\IMPERIA WIRE`. Existing localhost projects, templates and community collections do not migrate automatically. Export projects/packs from localhost and import in the desktop app. Portable builds share the same desktop profile on the same Windows account.

## Test checklist

From the repository root, run `npm.cmd test` to check desktop routes and the installed ECAP-001 WAV files. Run `npm.cmd run test:eam` for the Electron playback, terminal effects, project, PNG and WebM checks. The latter opens a test window with a temporary profile and takes about a minute. Keep it visible until it closes.

- Launch while localhost is stopped. Confirm catalog, PNG emblem, typography and preview.
- Import a saved project and community pack; restart and check stored collections/templates.
- Check original mechanical audio, optional soundtrack and normal transmission.
- Export TXT, PNG, project JSON, community pack JSON and WebM; check save dialogs and actual files.
- Test 720p/30fps crisis mode and traditional mode; check media duration, audio, classifications.
- Install NSIS build, launch from Start menu, repeat exports without developer tools.
- Check attribution and redistribution rights for bundled assets before public release.

Do not commit `node_modules` or `dist-desktop`; commit package-lock.json when generated. No automatic publishing or updater is configured.
