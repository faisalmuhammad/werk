# File icon themes

In the desktop app, go to **Settings → Editor → Appearance → File icon theme**
and choose **Add your own**. Put one folder per pack in the directory that opens.
Select its preview to apply it independently of the color theme. Select Default
to restore Werk's icons.

## Try Monospace Icons

With the default Werk home, run the following command on macOS or Linux.

```sh
git clone --depth 1 --branch v1.0.5 https://github.com/faisalmuhammad/orca-monospace-icons.git ~/.n8n-werk/icon-themes/monospace
```

Alternatively, unpack the [Monospace Icons release](https://github.com/faisalmuhammad/orca-monospace-icons/tree/v1.0.5)
into that directory. Keep the pack root, including its icons subfolder.
The original artwork is by Keksi. The pack is distributed separately with its notices.

The desktop host watches the directory and saves the selected folder name in
`.selected.json` there. Renaming or removing the selected folder falls back to
Default. Restoring it restores the choice. If recursive watching is unavailable,
refocus the window after an edit. Packs from the earlier browser-storage prototype
need to be installed in the folder. Remote-only clients keep Werk's built-in icons.

## Pack format

Place theme.json at the pack root or at icons/theme.json. All paths start at
the pack root. The name defaults to the folder name.

```json
{
  "schemaVersion": 1,
  "name": "Example",
  "icons": {
    "file": "file.svg",
    "folder": "folder.svg",
    "folder-open": "open.svg"
  },
  "fileNames": {"package.json": "node.svg"},
  "fileExtensions": {"ts": "typescript.svg", "spec.ts": "test.svg"}
}
```

Only the generic file mapping is required. Matching ignores case and uses exact
filename, longest suffix, then generic file. Use static SVGs with explicit closing
tags. The loader rejects links, external paths, scripts, event attributes and
several unsupported SVG elements. Images render through img elements.

The host scans up to 32 non-hidden pack folders in name order. Limits are 64 KiB
per manifest or SVG, 1 MiB per pack of SVGs, 4 MiB across a scan, 512 unique images
and 2,048 mappings per pack.

## Manual verification

Compare Default with Monospace in Explorer, Quick Open, local file tabs, file
mentions, attachments, agent file listings and Source Control. Check Git status
still shows. Rename a file, expand a folder, change color mode and restart.
Edit an SVG, remove the selected pack and restore it while the app is running.
