---
name: apple-photos
description: Find and open one photo in the Apple Photos app on iPhone, and report how many photos a library holds or when a photo was taken. Use when a task names a photo on the phone itself rather than in a messaging, cloud or gallery app.
keywords: [photos, apple photos, ios, library, camera roll, open a photo, photo date, how many photos, delete photo]
platform: ios
bundle_id: com.apple.mobileslideshow
author: rohitsux
---

# Apple Photos

Tested on an iPhone 17 Pro Simulator, iOS 26.5, English UK, signed out of iCloud, with the eight sample photos a Simulator ships with. Not tested: albums and Collections, Search, editing, sharing, importing, a signed in account, video, and a physical iPhone. Read the screen before relying on a step here.

## Ask before acting

- `Delete` sits on the open photo beside `Share` and `Edit`, one tap away and with nothing in the row marking it apart. Never tap it unless the task names that exact photo and the user has approved deleting it.
- `Share` sends the photo out of the phone. Report what you found and let the user share it.
- Photos are private. Report only the photo the task asks about, and do not describe others you passed.

## First run

A `What's New in Photos` sheet covers the library, with a single `Continue`. Tapping it raised the system notification prompt, which belongs to the user: report it rather than answering. The library underneath stays in the tree while the sheet is up, so check for `Continue` before trusting a tap on the grid or the tab bar.

## The library

`Library` shows the count as its own text, such as `8 Photos`, which answers "how many" without opening anything.

Each photo in the grid is an image whose name is the word `Photo`, then its date, then its time, as in `Photo, 14 August 2026, 7:47 PM`. There is no filename and no index, so that name is the only handle you have. Be aware that the grid also has a container whose own name is every photo's name joined into one long string; read the individual images, not that.

The tab bar is `Library`, `Collections` and `Search`, with the active one carrying `selected`.

## The date in the grid is not the date on the photo

This is the one that will produce a wrong answer. Opening each of the eight sample photos and comparing the grid name with the date and time shown on the photo's own page, six of the eight differed:

    grid                        photo page
    10 October 2009, 2:39 AM    10 October 2009 2:39 AM     same
    13 March 2011, 5:47 AM      12 March 2011 4:17 PM
    09 August 2012, 12:22 AM    8 August 2012 6:52 PM
    09 August 2012, 2:59 AM     8 August 2012 9:29 PM
    09 August 2012, 3:25 AM     8 August 2012 9:55 PM
    31 March 2018, 12:44 AM     30 March 2018 12:14 PM
    24 June 2026, 6:38 AM       23 June 2026 8:08 PM
    14 August 2026, 7:47 PM     14 August 2026 7:47 PM      same

The differences are whole and half hours, which is consistent with each photo carrying the time zone it was taken in, but this guide has not confirmed the cause. What matters is the consequence: when a task names the day a photo was taken, do not look for that day in the grid names. Open photos and read the date on the page, and when you report a date say which of the two you read.

## Search, and why it is not the way to find a photo here

The `Search` tab does not expose a search field the way other apps do. There is no element with the `search` role: the input is an unnamed text element that carries focus, sitting behind a placeholder reading `Search your library`. Taking the ref of an element by its role, which works in Settings, Maps and Files, finds nothing here. Take the focused text element instead.

Once a term is typed the two result tabs carry their own counts, as `Photos (0)` and `Collections (0)`, with the active one marked selected, so the number of matches is readable without counting rows.

On a Simulator the answer is always zero. Searching `August` returned `No Results` with `Photos (0)`, on a library holding five photos dated in August, and the app says why: `Photos is analysing your library to provide accurate search results.` A banner reading `Some Results May Not Appear` is on the tab before you type anything.

So a `No Results` here is not evidence that a photo is absent. Use the library grid and the dates on the photos themselves, and if a task depends on search, say that the library is still being indexed rather than reporting nothing found.

## Opening a photo

Tap the image by its grid name. The open photo has `Back`, `More`, `Share`, `Info`, `Edit` and `Delete`, and its own date and time as two separate text elements at the top. `Back` returns to the grid.
