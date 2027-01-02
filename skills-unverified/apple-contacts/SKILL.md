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

## The back button reports itself as covered
On a card, the button back to the list is reported `occluded by` the toolbar it sits in, because the toolbar is later in the tree and contains the button's centre. It is not covered: tapping it by ref returns to the list normally. Ignore that marker here rather than looking for another way out.
