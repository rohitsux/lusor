---
name: apple-files
description: Inspect or unzip a local archive in Apple Files on iPhone. Use for a ZIP preview, extraction, or checking whether an interrupted extraction already finished.
keywords: [apple files, ios, zip, unzip, uncompress, quick look, duplicate]
platform: ios
bundle_id: com.apple.DocumentsApp
author: kapunakap
---

# Inspect or unzip one archive

Use Browse > On My iPhone. Follow the requested path one folder at a time. In List view the arrow expands a folder. Tap the row to enter it. Stop at pickers, shared or cloud locations and permission prompts. Never move, replace, delete or share files to resolve a conflict.

## Getting in, and which view you are in

Checked on an iPhone 17 Pro Simulator running iOS 26.5, English UK, signed out of iCloud.

Signed out there is no location list to choose from: `Browse` opens straight into `On My iPhone`, and the back button on that screen is named `Browse`. On a stock Simulator the only thing in it is an empty `Downloads` folder, so the flows below need files put there first.

Read the view before matching any name. It is a view named `File View` whose value is `Icon Mode` or `List Mode`, and the `More` menu switches it with `Icons` and `List`, each carrying `selected`. Sort order is in the same menu the same way, as `Name, Ascending` and `Kind`.

This matters because a row is named differently in each view. The same empty folder is `Downloads, 0 items` in Icon mode and `Downloads, 11:05 AM - 0 items` in List mode, with the time it was modified in the middle. A selector written against one view is not found in the other, so check `File View` first or take the ref from a fresh snapshot.

In List mode a folder row also carries its own `Collapsed` or `Expanded` value, and the arrow beside it is a `button` named `Forward`. Tapping that arrow flips the value and expands the folder in place without entering it, which is the difference from tapping the row.

## Identify the ZIP

- Wait for one settled File View. Check the back button for the parent and the Actions Menu for the current folder. A transition can expose cells from both folders.
- Match the full name and type. Cell IDs such as `Atlas.zip, zip`, `Atlas, txt` and `Atlas, Folder` distinguish items even when extensions are hidden. Compare names in Unicode NFC. Files can encode the same accent differently in the ZIP and folder names. Stop on ambiguous matches.

## Preview without extracting

A tap extracts the ZIP. To inspect it instead, touch and hold it, choose Quick Look and wait for the summary. For entries, use Preview Content > List. Ignore the original ZIP behind the preview, even if it still appears in the tree. From the list use Cancel, the back button named for the archive, then Quick Look's close button. Stop here for a preview request.

## Extract and recover

1. If a tap might already have landed, go straight to step 3. Otherwise require an explicit extraction request. Check the whole parent folder and remember its path and entries. A ZIP with several files can create a folder beside it. A single file can land there directly under its own name. If the output already exists or you cannot rule out a conflict, stop and ask for a separate empty folder.
2. Tap the exact ZIP once. Wait for progress to finish. Stop on a format error, password prompt or conflict.
3. Return to the same parent and read it again. Discard old refs. A new folder can take the ZIP's place. Compare with the earlier listing. Open a new folder and check the expected entries, or check the new loose file's name and type.
4. Never repeat an uncertain tap. Files can silently create `Atlas 2` or `Only 2.txt`. If the earlier listing is missing, the result is partial or multiple outputs are plausible, report what you can verify and ask before proceeding.
