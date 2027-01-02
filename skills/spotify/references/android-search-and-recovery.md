# Android Search and Recovery Flows

Use this guide on Spotify for Android (SM-G973F, 9.0.64.608) when multi-step search, filter chips, mini-player states, or back navigation hit stale trees, overlays, or swipe loops.

## Accessibility and Tree Quirks

- Bottom navigation exposes 5 tabs: Home, Search, Your Library, Premium, Create. Re-check the active tab label after back navigation before scrolling.
- Mini-player accessibility labels can concatenate track text with Connect to a device and Play or Pause controls; verify playback state from the control state rather than text alone.
- Cold and warm scrapes can return a single screen read with reachedEnd: true while still oscillating on opposing swipe deltas (-1734>0 and 1734>0). Stop scrolling after one reversal and re-read the current view.

## Multi-Step Search and Filter Chips

1. Tap Search by label, wait for the search input focus to settle, and type before submitting.
2. Confirm result section headers render before tapping Songs, Artists, Albums, Playlists, or Podcasts chips.
3. If a promo sheet or overlay intercepts taps, dismiss by explicit label or close control, then re-scrape once before retrying.

## Recovery and Gates

- If back navigation lands on an unexpected screen, re-verify the active bottom-bar tab before issuing another swipe.
- Ask for user confirmation before signing in, switching playback devices, editing playlists, or starting trials.

## Android 15 (Spotify 9.2.6) notes

Verified read-only on a real phone (Samsung SM-S9310, Android 15, Spotify 9.2.6.2785, signed in; see `verification.json`):

- The 5 bottom navigation tabs expose descriptions `"Home, Tab 1 of 5"`, `"Search, Tab 2 of 5"`, `"Your Library, Tab 3 of 5"`, `"Premium, Tab 4 of 5"`, and `"Create, Tab 5 of 5"` inside `com.spotify.music:id/navigation_bar`.
- The mini player (`com.spotify.music:id/now_playing_bar_layout`) exposes separate child controls: `track_info_view_title`, `track_info_view_subtitle`, `"Connect to a device. Opens the devices menu"`, `add_to_button`, and `com.spotify.music:id/play_pause_button` (`desc: "Play"` or `"Pause"`).
- On Search results, the `Content filters` strip (`All`, `Artists`, `Songs`, `Videos`, `Profiles`, `Playlists`) adds a `"Clear filter selection"` button beside the active chip (such as `Songs`). Pressing Back from filtered results returns to the Search landing screen (`"What do you want to listen to?"`) with the 5-tab bar visible.
