# Safari's own settings on iPhone

Use this on iPhone when a task reads or changes something about Safari rather than about a page: the tab layout, downloads, per-site permissions, or clearing history. Observed on an iPhone 17 Pro Simulator running iOS 26.5 in English UK, signed out of iCloud. Read [ios-settings.md](../../settings/references/ios-settings.md) for how Settings pages behave in general, and [ios-changing-a-setting.md](../../settings/references/ios-changing-a-setting.md) before toggling anything.

## Getting there
Settings, then `Apps`, then `Safari`. The `Apps` list is alphabetical with a `Section index` beside it, and `Safari` is well below the fold, so scroll before deciding it is missing. The back button on the Safari page is named `Apps`.

## The tab layout is readable, and worth reading first
Under `Tabs` the three layouts are buttons, not plain text, and the active one carries `selected`:

    [e18] button "Bottom"
    [e19] button "Top"
    [e20] button "Compact" selected

That answers the question [ios-safari.md](ios-safari.md) leaves open about which controls the bottom bar has. On the tested device `Compact` was selected, which is the layout where the bar holds Back, "Page Menu", "Address", "refresh" and "More" with no separate tab switcher. Read this setting when the bar is not what a guide led you to expect, rather than guessing from the controls.

`Landscape Tab Bar` sits in the same section as an ordinary switch.

## Rows that carry their value, and rows that hide it
Several rows put the current setting in the name after a comma, so a snapshot reads them without opening anything: `Downloads, On My iPhone` and `Default Browser App, Safari`. Others give nothing away and have to be opened: `Page Zoom`, `Request Desktop Website`, `Reader`, `Camera`, `Microphone` and `Location` are all plain rows with a chevron.

`Camera`, `Microphone` and `Location` are per-site permission defaults. Treat them as permissions: report what they say and leave them alone unless the task names one.

## Switch rows behave as they do everywhere else in Settings
A switch here is the same four elements as on any other Settings page, with the cell named by a build identifier such as `SHOW_TAB_BAR` or `WARN_ABOUT_FRAUDULENT_WEBSITES` rather than by the words on screen. Only the unlabelled switch at the end of the row toggles; the cell, the labelled switch and the button all report ok and change nothing.

## One row to be careful of
`Clear History and Website Data` sits in the same flat list as the harmless rows, with nothing in the row to mark it as destructive. It is not a way to remove one page from history, and it signs the browser out of sites. Never tap it to satisfy a task about a single entry, and ask before using it at all.

`Import` and `Export` sit directly above it and move browsing data in and out of the app.
