# Changing one setting on iPhone, and proving it changed

Use this on iPhone when a task asks to turn a setting on or off, rather than only to read one. Observed on an iPhone 17 Pro Simulator running iOS 26.5 in English UK. Other devices, versions and locales may differ. Read [ios-settings.md](ios-settings.md) first for how the pages are named and navigated.

Change only the setting the task names. Read its value before you touch it, so you can put it back if something goes wrong, and read it again afterwards rather than trusting the result of the tap.

## Three of the four elements in a switch row do nothing
A switch row produces four elements in this order: a cell named with a build identifier, a switch carrying the human label and the value, a button repeating that label, and a bare switch with the same value and no label. Only the last one works.

Tapping the cell, the labelled switch or the button each returned ok and left the value exactly as it was. Tapping the bare unlabelled switch at the end of the row is what flips it. On the Accessibility Motion page:

- `cell "REDUCE_MOTION"`, tapped: value stayed 0
- `switch "Reduce Motion" value="0"`, tapped: value stayed 0
- `button "Reduce Motion"`, tapped: value stayed 0
- the unlabelled `switch` after them, tapped: value became 1

The same held on a second row on that page, where the labelled `Auto-Play Animated Images` switch did nothing and the unlabelled one after it toggled. Nothing in the ok tells you which of the four you hit, so take the ref of the bare switch from a snapshot and confirm the new value before moving on.

## Read the value back from the labelled switch
Both switches in the row carry the value and both update together, so read the new state from the labelled one, where you can see which setting it belongs to. The cell keeps its build identifier whatever the switch does, so it never shows the state.

To put a setting back, tap the same bare switch again and read the value a second time.

## Do not verify from the row on the page above
A parent row sometimes carries its own state and sometimes does not, so it cannot be used as proof. With Reduce Motion turned on, the Accessibility page still listed the row as `Motion`, with no mention of it, while other rows on the same page do carry a value in their name, such as `Hover Text, Off`. Open the page the setting lives on and read the switch.

## The change survives leaving the page
Turning Reduce Motion on, going back to Accessibility and opening Motion again showed it still on, so returning to a page is a fair way to check a change rather than a reason to doubt it. That also means a setting changed by mistake stays changed until it is put back.

## iOS 27.3 differences
Verified on iPhone 16 running iOS 27.3.0 on `Settings > Accessibility > Motion` (`Reduce Motion`, cleanly reverted to `0`; see `verification.json`):

- The core tap trap still holds: tapping the row or label area leaves `Reduce Motion` unchanged at `0`, while tapping the right-hand switch thumb flips it to `1`.
- The four-element row shape (`cell`, labelled `switch`, `button`, trailing bare `switch`) appears in WebDriverAgent/XCUITest trees. In flattened native accessibility trees on iOS 27.3, a switch row can appear as a single element (`id="REDUCE_MOTION"`, `label="Reduce Motion"`, `val="0"`) whose bounding box spans the full row while its activation point sits on the right-hand toggle thumb. When only one full-row element is exposed, tap the switch thumb on the right side rather than the row center.
- Turning `Reduce Motion` on inserts two new rows directly below it (`Prefer Cross-Fade Transitions` and its description), shifting all lower refs on the page. Take a fresh snapshot after any toggle before tapping another row.
- Parent-row omission and persistence both hold: `Accessibility` still shows bare `Motion` with no state value, reopening `Motion` confirms `Reduce Motion` stays at `1`, and toggling back to `0` collapses the two inserted rows.
