---
name: apple-health
description: Log one body weight in the Apple Health app on iPhone and prove it saved exactly once. Use when the task asks to add, record or check a weight entry in Health, including for a past date or time.
keywords: [health, apple health, weight, body mass, log weight, body measurements, ios, duplicate]
platform: ios
bundle_id: com.apple.Health
author: rohangandotra18
---

# Log one weight in Apple Health

Use only for an explicit request about a weight entry. You need a number and a unit; ask if either is missing. The date and time default to now. Health data is private: report only the entry you were asked about, never other readings.

If a notification or other permission prompt covers the app, stop and ask the user which answer they want. Leave setup offers such as Medical ID alone.

## iOS 26.5: there is no Browse tab, and a first run gates everything

Checked on an iPhone 17 Pro Simulator running iOS 26.5, English UK, signed out, with no weight logged. Nothing was written.

The tab bar has three buttons, `UIA.Health.Tab.Summary`, `UIA.Health.Tab.Sharing` and `UIA.Health.Tab.Search`. There is no `UIA.Health.Tab.Browse`: that selector reports not found. `UIA.Health.Tab.Search` is the one that opens `Health Categories` with `Activity`, `Body Measurements` and the rest, so it is the entry point below, and the back button inside a category is named `Search` rather than `Browse`.

A first run puts a full screen onboarding over the app, in several steps: `UIA.Health.BuddyOnboarding.WelcomeScreen`, then `PrivacyScreen`, then `NotificationScreen`, each with its own `...ContinueButton`. Clear it before anything else, because the Summary screen and the whole tab bar stay in the tree behind it with working ids. A tap addressed to `UIA.Health.Tab.Search` while onboarding is up reports ok and names that id back, and advances the onboarding instead. Take a snapshot and look for a `BuddyOnboarding` id before trusting any tab tap.

`NotificationScreen` carries a `Trends` switch that is already on, and its Continue raises the system notification prompt, during which the foreground app reads as `com.apple.springboard`. That prompt is the user's to answer. Declining it returns to `NotificationScreen` with an alert whose buttons are `UIA.Health.BuddyOnboarding.NotificationScreen.CancelAction`, labelled `OK`, and `...SettingsAction`, which leaves the app. Tap the cancel action and continue. The system decline label carries a curly apostrophe, so a selector typed with a straight one is not found.

Signed out, Summary also shows a `UIA.Health.DismissibleCloudSyncStatus` card about data not syncing. It is informational; leave it.

The ids below hold on this version. With no data logged, Weight is `UIA.Health.Category.NoData.HKQuantityTypeIdentifierBodyMass` under a `UIA.Health.NoDataAvailable` heading, and `Body Mass Index` and `Lean Body Mass` are indeed separate rows beside it.

## Open Weight

1. Tap `Browse` (id `UIA.Health.Tab.Browse`). If a detail page is showing, tap the back button (id `BackButton`) until `Health Categories` appears. If Search was left open there is no back button, so tap `Close` (id `UIA.Health.Search.SearchBar.CancelButton`) first.
2. Tap `Body Measurements`. Do not rely on Search: with no weight logged yet it can show an empty page for `Weight`.
3. Open the Weight row. It changes once data exists:
   - No data yet: label `Weight`, id `UIA.Health.Category.NoData.HKQuantityTypeIdentifierBodyMass`, in the list under `No Data Available`.
   - Has data: label such as `Weight, 7:30 AM, 150.5 lbs`, sometimes with `Average`, id `UIA.Health.Snippet.HKQuantityTypeIdentifierBodyMass`, near the top.
   `Body Mass Index` and `Lean Body Mass` are different rows.

## Check before writing

1. On the Weight page, scroll to `Unit` and read its value: `lbs`, `kg` or `st`. If it differs from the requested unit, convert the number and tell the user. Do not change the setting, because it changes how every past entry is shown.
2. Tap `Show All Data`. Each row reads `value, date at time, source`, such as `150.5, Dec 28 at 1:29 AM, Health`. The unit is the heading above the rows. The space before `AM` or `PM` is a narrow one, so normalize whitespace before comparing.
3. If a row already has the requested value, date and time, report it and stop. If the same value is there for that day at another time, ask before adding.
4. Go back to the Weight page.

## Add the entry

1. Tap the plus button by its id, `UIA.Health.BarItem.Add.Button`. Its text reads `Add Data Add Data`, so an exact text match on `Add Data` fails.
2. The form opens over the Weight page, which stays in the tree behind it. Use only the form: `Cancel`, `Add`, `Date Picker`, `Time Picker` and the one text field. The id `UIA.Health.AddData.View` is shared by several of these, so do not tap by it.
3. For another date, tap `Date Picker` and then the full day label, such as `Sunday, December 27`. For another time, tap `Time Picker` and set each wheel to its row, such as `7`, `30`, `AM`. Close each picker by tapping the `Weight` heading, because it covers the value field.
4. Fill the text field with the number only. Check the unit label beside it, the value, the date and the time.
5. Tap `Add` (id `UIA.Health.AddData.Add`) once. With no value the form stays open and nothing is saved.

## Verify

1. Open `Show All Data` again and count the rows with your value, date and time. Exactly one means success.
2. Never verify with the large number on the Weight page. With several entries it is an `AVERAGE` for the period shown, and can be a weight nobody entered.
3. Health accepts exact duplicates without a warning. If the result is unclear, read the list again. Do not tap `Add` again.

## Remove an entry

Ask the user first, even for an entry you just made. In `Show All Data`, swipe that row left and tap the button labeled `trash` inside the same row. It deletes at once, with no confirmation. Swiping also shows `Delete All` at the top left: never tap it. Read the list again and confirm only that row is gone.
