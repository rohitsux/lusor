---
name: apple-contacts
description: Find one person in Apple Contacts on iPhone and read their details, such as a phone number, an email address or a postal address. Use when a task needs someone's contact details from the phone itself rather than from a messaging or mail app.
keywords: [contacts, apple contacts, address book, ios, phone number, email address, contact card, look up a contact]
platform: ios
bundle_id: com.apple.MobileAddressBook
author: rohitsux
---

# Apple Contacts

Tested on an iPhone 17 Pro Simulator, iOS 26.5, English UK, signed out of iCloud, with the sample contacts that ship on a Simulator. Not tested: creating, editing or deleting a contact, groups, a signed in account, linked contacts, and a physical iPhone. Read the screen before relying on a step here.

## Ask before acting

- Reading a card is not permission to use it. `Message`, `Call`, `Mail` and the video button all reach out to the person. Report what you found and let the user start the contact.
- Ask before `Edit`, before deleting, and before changing a default label or a photo. None of that is needed to answer a question about someone's details.
- Contacts are private. Report only the person the task names, and only the field it asks for. Do not list other people you passed on the way.

## Finding the person

The app opens on the list, sorted by surname under single letter headings, with a `Section index` down the side. Almost nothing here carries an identifier: only `BackButton`, the `Toolbar` and `Dictate` do, so work from labels and refs.

A row is the person's display name, such as `John Appleseed`, and tapping it opens the card.

Search needs care, because two lists are on screen at once. The matches sit in a container named `Search results`, under a heading `Top Name Matches`: searching `bell` put `Kate Bell` there. At the same time the full alphabetical list stays in the tree unfiltered, ahead of it, so `John Appleseed`, `Anna Haro` and `Daniel Higgins Jr.` were all still listed while that search was open. Read the match from inside `Search results`. An agent that takes the first row it comes across gets whoever is first alphabetically instead of the person it searched for.

## Reading the card

Every detail row is one string of label, a comma, then the value:

    mobile, 88855 55512
    home, 88855 51212
    work, John-Appleseed@mac.com
    work, 3494 Kuhl Avenue Atlanta GA 30303

So a person can have several numbers that differ only by their label. If the task just says "their number" and there is more than one, ask which rather than taking the first. Read the value out of the row's own name; there is no separate element holding it.

`Contact Photo & Poster` is a row like any other and is not a detail.

## Creating one, and the trap in the editor

`Add` is a button at the bottom right of the list, not in the bar at the top. The sheet it opens is named `New Contact` and has `Done` and a lowercase `close`, and its text fields carry the human field names as identifiers: `First name`, `Last name` and `Company`. `add phone` and `add email` are rows, each with its own insert button.

`Done` saves and opens the new contact's card rather than returning to the list, so verify there and use the back button if the list is what you need.

The trap is further down that editor. A row that has not been scrolled into view is reported as a plain text element with a frame at the origin, `[0, 0, width, height]`, rather than where it would sit. Tapping one by ref reports ok and sends the tap to the top left corner of the screen, so nothing happens and nothing says so. Scrolling the same row into view turns it into a cell with a real frame:

    before scrolling   StaticText  "add to list"      [0, 0, 286, 21]
    after scrolling    Cell        "add to list"      [20, 867, 362, 51]
    before scrolling   StaticText  "Delete Contact"   [0, 0, 330, 25]
    after scrolling    Cell        "Delete Contact"   [20, 750, 362, 55]

So treat a frame at the origin as a row that is not on screen yet, not as something to tap.

## Deleting
Ask first; this is not reversible from the app. Scroll `Delete Contact` into view, tap the cell, and a confirmation appears carrying a button with the same name. Two elements then share that name, so confirm by ref rather than by a text selector.

## The back button reports itself as covered
On a card, the button back to the list is reported `occluded by` the toolbar it sits in, because the toolbar is later in the tree and contains the button's centre. It is not covered: tapping it by ref returns to the list normally. Ignore that marker here rather than looking for another way out.
