# File icon themes

In Settings → Editor → Appearance, choose **Import folder** and select an extracted
pack root. For example, download [Monospace Icons for Orca](https://github.com/faisalmuhammad/orca-monospace-icons/tree/v1.0.5)
and choose the folder containing the icons directory. No Orca installation is needed.
The original artwork is by Keksi. The pack remains separately distributed with its notices.

The picker switches between installed packs and Default independently of color mode.
Importing the same name replaces the local copy. Remove deletes that copy only.
This prototype stores selections and assets in localStorage for this client, subject
to its quota. It does not watch files or sync packs through a remote host.

Place theme.json at the root or at icons/theme.json. All paths start at the pack root.

```json
{
  "schemaVersion": 1,
  "name": "Example",
  "icons": {"file": "file.svg", "folder": "folder.svg", "folder-open": "open.svg"},
  "fileNames": {"package.json": "node.svg"},
  "fileExtensions": {"ts": "typescript.svg", "spec.ts": "test.svg"}
}
```

Name defaults to the folder name. Only the generic file mapping is required.
Matching ignores case and uses exact filename, longest suffix, then generic file.
Only local SVGs are read, as image data. Limits are 64 KiB per manifest or SVG,
1 MiB total SVG data, 512 unique images and 2,048 mappings.

## Manual verification

Compare Default with an imported pack in Explorer, Quick Open, file tabs with
local paths, agent file listings and Source Control. Check Git status still shows.
Rename a file, expand a folder, change color mode and restart. Confirm the choice
persists. Remove the pack and confirm the original icons return.
