# Move a Companion database to Windows

The browser and the [desktop preview](README.md) keep separate databases. You can keep using both. Edits in one stay there until you transfer another file.

1. In the browser, open **Settings → Databases** and choose **Download** on the slot you want to move. Keep this JSON file somewhere private. It can include Account data and Pull history.
2. In the Windows app, choose **Upload** on an empty slot. The slot number in the dialog is the destination, even when another slot is in use. Choose a file, drop it on the dialog or paste its JSON.
3. Check the preview for missing gear, replacements and rejected entries. Press **Esc** to cancel. Choose **Update database** to save, then **Switch** to use that slot. Check your squads, plans and Saved builds before discarding any downloads.
4. Repeat for each account in a separate slot. To take desktop edits back to the browser, download the desktop slot and review it in an empty browser slot.

Use a **Companion download** for plans, squads, Saved builds and their links to individual pieces of gear. A [ZZZ-Fetcher JSON file](https://github.com/hiranaka99/ZZZ-Fetcher/blob/3c3fb79d30716e7f4408cf49a3220b0399fd3240/src/export.rs#L68-L80) brings game inventory and any included Account data. Fetcher has no record of plans or builds you made in Companion. Older files without Account data leave stored Account data alone.

Uploading into a populated slot merges data. **Delete gear that is not in the file** can remove gear and leave empty positions in Saved builds. Download the destination first. See [upload options](../../docs/user-guide.md#settings) for details.

Account links, Live Import preferences and MCP pairing credentials stay in their original profile. Review the verified account and destination again before linking on desktop. MCP pairing is available only in a local browser on `localhost` or `127.0.0.1`. Never transfer a browser profile or pairing link.

## Recover a slot

- **Saved copy → Restore** replaces the entire slot with its state before the last upload, restore or deletion. A populated slot normally becomes the next Saved copy, so you can restore again to undo. A slot with only default entries keeps its existing copy. Restore removes any account link. Turn off Live Import first if it manages the slot.
- **Download pre-sync backup** on the slot in use saves the database from before [mirroring](../../docs/live-import.md#restore-the-pre-sync-backup). Upload that file to an empty slot to inspect it. Upload and Restore leave this backup alone. Download it before deleting the slot or linking again with mirroring.
- **If storage is full**, cancel any offer to continue without a copy. Accepting that offer discards the older Saved copy and leaves no undo. Download the current slot and any Pre-sync backup, free space and retry. Keep the original file until the new database opens correctly after restarting.

## Verify the packaged preview

Follow the [build prerequisites](README.md#build-and-launch), install Playwright Chromium as described there and run from the workspace root with other desktop instances closed.

```powershell
yarn desktop:build
$env:ZZZ_WASM = '1'
yarn nx run zzz-frontend:build:production
yarn playwright test -c apps/zzz-frontend/e2e/windows.config.mts database.windows.mts
```

The [Windows tests](../zzz-frontend/e2e/database.windows.mts) use disposable profiles, a synthetic browser database and intercepted Fetcher messages. They save JSON downloads under `dist/e2e-windows` and compare every exported field except the last edit time, sorting ID-keyed collections while preserving IDs and ordered lists. The quota check fills only the disposable origin's WebView2 storage.

On Windows 11 build 26300 with WebView2 159.0.4402.78, the transfer, replacement, quota failure and Pre-sync recovery checks passed. Playwright supplies the file chooser selection, HTML drop and paste-field text.

In a separate offline Windows Sandbox run, choosing the synthetic browser download through the native Open dialog showed the squads, plans and Account data in the preview. Canceling left the destination empty. Dragging from Explorer, pasting JSON from the system clipboard, Windows 10 and a physically full disk remain unverified.
