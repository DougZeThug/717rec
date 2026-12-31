# Accessibility

## Summary

This document owns how 717rec behaves for somebody using a keyboard, a screen
reader, a reduced-motion setting, or a screen they cannot read at low contrast.
Every other document carries one "Accessibility" paragraph; this is the shared
behaviour behind them.

The picture is uneven and it is worth stating plainly at the top. **Structure is
good**: real labels, real buttons, a skip link, route announcements, focus moved
on navigation, and an accessibility scan that blocks merges. **Change is weaker**:
almost nothing that changes on its own is announced. A reduced-motion setting is
now honoured throughout, and the navigation menu now behaves properly for a
keyboard and a screen reader; both used to be gaps.

**Sections dropped.** This document drops the five named phases (**arrive**,
**leave without changing anything**, **begin editing**, **while editing**,
**submit**) and the **Modifiers** table. Accessibility is a property of every
interaction rather than one of its own, and its modifier axis — assistive
technology — is the subject of the whole document rather than a row in a table.
The state diagram, the full interrupt list, and the cross-cutting list are kept.

## The simple case

Somebody arrives with a keyboard. The first Tab reveals a "Skip to main content"
link that is invisible until it is focused. Tab again and they are in the top
bar. Every control has a visible focus ring: two pixels, offset from the control,
in the theme's ring colour.

They activate a navigation link. The page changes. A visually hidden live region
says "Schedule page", and focus moves to the page's main content area, so the
next Tab lands inside the new page rather than back at the top of the browser.
The new page opens at the top, so what is announced and what is on screen agree.

They open a dialog. Focus goes into it, Escape closes it, and focus returns.
Every dialog, dropdown, popover, and select in the app behaves this way, because
they all come from the same component library.

## Landmarks and headings

**One main, and it is the skip link's target.** `App.tsx` renders a single
`<main id="main-content">` around every route. The live-scoring page and the
authorisation-consent page each used to open their own `<main>` inside it,
giving those two pages two main landmarks; both are plain sections now.

**Both navigation landmarks are named.** The header bar announces as "Primary"
and the phone's bottom tab bar as "Main sections", so a screen reader can tell
them apart in a landmark list instead of hearing "navigation" twice. A team
page's section bar is named "Team details section navigation".

**Every page has exactly one first-level heading.** Some had none: the schedule
and the live-scoring page had no heading at all, the standings had one only on a
wide screen, and the sign-in card, the profile setup card, the insights header
and the page-not-found screen all started at a lower level. Where a page shows
its title, that title is now the heading; where it does not — the schedule,
whose night band shows the date instead, and live scoring — the heading is
spoken but not drawn.

That holds for **every state of a page**, not only the one where everything
loaded. Live scoring is the page with the most of them: it can be waiting for the
match, telling the reader the match does not exist, that it could not be loaded,
that live scoring is switched off, or that the teams are not set yet. Each of
those names the page too — the empty-state cards raise their own title to the
first level, and the waiting state carries a heading that is spoken but not
drawn. Only the success state used to have one, so a link followed straight to a
missing match said nothing at all.

An automated scan blocks a merge that reintroduces any of this: it checks for
duplicate or nested main landmarks, unnamed duplicate landmarks, and a missing
first-level heading, on thirteen routes — twelve public pages, plus live scoring
for a match that does not exist. Skipped heading _levels_ inside a page are a
separate, unfinished piece of work and are not in that gate.

## Keyboard

**What works.** A skip link, first in tab order, jumping to the main content. A
visible focus ring on everything focusable. Every score button, filter, and menu
item reachable by Tab. Dialogs, dropdown menus, popovers, selects, and the bottom
drawer all trap focus, close on Escape, and restore focus afterwards.

**The one shortcut.** Cmd/Ctrl+K opens a command palette that jumps to a
page or to a team by name. It exists only on a screen 768 pixels or wider,
because the component that listens for the key is not rendered below that; see
[`on-a-phone.md`](on-a-phone.md). There are no other keyboard shortcuts anywhere.
The palette is a dialog and is named "Search" for a screen reader, though nothing
about that name is drawn on screen.

**The hamburger menu is a disclosure, not a dialog.** It is a panel that expands
under the top bar and covers nothing, so it behaves the way a disclosure should:

- the button carries `aria-expanded` and names the panel it controls,
- focus moves to the first link when the panel opens,
- Escape closes it and returns focus to the button,
- and it closes on a route change.

Focus is deliberately **not** trapped. Tab walks through the panel and on into
the page, which is correct for a panel that does not cover the page. A focus trap
belongs to a modal.

## Screen readers

**Route changes are announced.** A hidden polite live region names the new page —
"Standings page", "Schedule page" — on every navigation. The very first page load
is deliberately silent so a screen reader is not interrupted mid-sentence.

**Focus follows.** Focus moves to the main content on a normal navigation. On
browser back or forward it goes back to the link the reader pressed to leave that
page (a team on the Schedule, say), once the page has drawn that link again; the
page waits up to three seconds for it. It does this only while nothing else holds
focus, and it never scrolls, so the page's own scroll restoration decides what is on
screen. If the reader left by a button, not a link, or the link is gone, focus is
not moved. The announcement happens either way.

**Loading is announced.** Every spinner is a polite status region carrying its
own message: "Loading page...", "Loading match...", "Checking access...".

**Errors are announced.** The shared error bar announces itself assertively.
Toasts are announced by the component library.

**Nothing else is.** This is the pattern that matters most and it repeats in
every feature document:

- An empty state replacing a loading state is ordinary content. A page moving
  from "Loading teams" to "No teams" says nothing, so a reader cannot tell a
  slow list from an empty one.
- Data changing under the user is silent. The app shows stale numbers while it
  refetches, and the moment a number changes there is no announcement. See
  [`foundations/saving-and-freshness.md`](../foundations/saving-and-freshness.md).
- Anything arriving over a realtime channel is silent: a live score, a new
  message on the board, a new notification in the bell. The number or the list
  simply changes.
- A screen replacing itself is silent. The contact form becoming a success panel,
  a live match becoming read-only, a game-won banner appearing over the round
  input — a reader is moved to entirely new content with no signal.

**Structure.** 107 controls carry explicit labels and 14 pieces of text exist only
for screen readers. Decorative icons are hidden. Skeleton placeholders carry no
status role at all, so a page that shows a grey outline of its content while
loading is silent to a reader even though the same page's spinner would not be.

## Motion

The app animates a great deal: a fade on every route change, ten named keyframe
animations, entrance animations on empty states, headings and cards, a shimmer on
every skeleton placeholder, a spinning loader, a sliding toast and an expanding
menu.

**A reduced-motion setting reaches all of them.** A user who has asked their
operating system to reduce motion gets a still app: no route fade, no entrance
animations, no sliding toast, and scrolling that jumps to its
destination rather than gliding.

**Spinners and skeletons keep moving, on purpose.** A spinner is how the user
knows the app is still working, and a skeleton pulses its opacity rather than
moving. Stopping either would take away information rather than motion.

> _Technical note:_ three mechanisms are needed, because no one of them reaches
> everything. A stylesheet covers the CSS animations and transitions; a
> framer-motion setting covers the components that animate through inline
> styles; and a React hook covers what neither can — the scroll calls that
> choose their behaviour in code.

## Large text

**At double text size a phone still shows the controls of the main pages.**
When the root text size grows (checked at 200% on 320 and 390 pixel phones):

- **The top bar wraps to two rows.** The logo stays on the first row; the
  icon buttons (and Sign in) go to the second, on the right, still 44 pixels
  square. The open phone menu leaves room for the taller bar, so its last
  link stays on screen.
- **The bottom tab labels stop growing** at about 13 to 16 pixels, so the four
  words do not run into each other. The same four pages are in the phone menu,
  where their names grow in full. The small status tags (FINAL, POSTPONED on
  the Schedule) also stay at 12 pixels.
- **The Standings top lines wrap**: the help button, the "Updated" time, the
  "More stats" link and each control move under the one before, not off the
  screen.
- **The giant TEAMS title grows** until it would not fit: about a third of
  the screen width (109 pixels on a 320 pixel phone, the full 128 on a 390
  pixel phone). Longer titles (PLAYOFFS, SEASON HISTORY) use the long-title
  size, up to 19% of the screen width at double text size (61 pixels on a 320
  pixel phone, 72 on a 390 pixel one; 72 on both until 2026-12-23), and wrap at a space if they
  need to.
- **A Teams list card** puts its text under the logo, at full width, and each
  figure's value goes under its label. A last-season record, shown alone on its
  line, keeps its value beside its label.

- **The words in this list are never cut (2026-12-30).** Checked at 150% and
  200% on 320 and 390 pixel phones:
  - The buttons of the Join, sign-in, password, contact and score forms wrap their
    words and grow.
  - On Home the "Thursday nights" stamp goes under the logo when there is no room
    beside it, and the link of a section ("View all") goes under its title. A
    member's team name is printed whole.
  - The footer puts "Contact us" under the mail address, with no dot between them.
  - On the Schedule, **Change date** goes under the label. The date stays on one line
    between its arrows, so it grows less than the other text (to about 160%).
  - In live scoring the winner and the points are whole before Save Round
    ([enter a round](../live-scoring/enter-a-round.md#while-editing)). Team names in the
    scoreboard, the match header, the "throwing" labels and the round history take as
    many lines as they need.
  - The quick links on Help and the chosen topic on the Contact form show all their words.

At normal text size these rules change nothing, with two exceptions. On a 320 pixel
phone a long team name above a score grid takes two lines instead of ending in "…". In
live scoring a long team name takes a second line in the four places named above.

**Known gaps** at large text:

- The signed-in user menu (the pop-up under the profile button) is wider than a 390
  pixel phone at double text size.
- A long player's name on a thrower button ends in "…", also at normal text size.
- A long team name on a Top Teams card is cut after two lines.

> _Technical note:_ these are container queries measured in rem (the nav and
> the Standings header), `min()` caps on the tab label and the page title, a
> `max()` floor on the open menu's height, and a flex wrap on the List card. A container query in rem follows the real root
> text size, which a screen-width media query does not. Tested in Chromium by
> doubling the root font size; real phone text settings (iPhone Dynamic Type,
> Android font size) are not tested.

## Contrast and themes

There are two themes: light and dark. One button in the top bar switches between
them. A seasonal winter theme was retired on 2026-12-14.

**The app defaults to dark and does not follow the operating system.** System
preference is switched off deliberately, so a device set to light mode opens
717rec in dark mode until somebody presses the toggle. The choice is then
remembered in the browser.

**A browser that last used the retired winter theme opens in dark**, silently,
on its next visit.

**Secondary text is slate-600 in the light theme.** It was slate-500, which
measured 4.34-4.48:1 against the card and page backgrounds — under the 4.5:1
minimum — on the standings, the schedule and the teams list. The dark theme is
unaffected; it is light text on a dark ground.

**Colour comes from the theme, not from the component.** Screens used to write
each colour twice by hand, once for light and once for dark, which is how the
contrast above went unnoticed for so long: nobody checked the light half, and
the dark half did nothing at all under the winter theme. Every screen now names
the _role_ — "this is muted text", "this is a border" — and the theme supplies
the value. Three more contrast failures fell out of that: a power score with no
data read 2.57:1 on a white card, and two greys read 4.83:1. A scan of the six
main pages reports no contrast failures in either theme, and that scan runs on
every change.

**A link inside a sentence is underlined, not merely coloured.** The three
in-text links — the home page's "Use the Contact page", the contact page's two —
and the sign-in card's Login and Sign up controls share one style. Underlining
them at rest is what separates them from the muted text they sit in; in the dark
theme they also lighten, because the app's primary blue is the same value in
both themes and sits at 3.84:1 on a near-black card.

**Blue text on a pale blue tint has its own shade.** Eleven places put the
primary blue as text on a 10 per cent primary tint: the "Live score this match"
and "Watch live" buttons on a match card, the
active admin section in the sidebar and in the phone Sections menu, the admin
help step numbers, the blind draw "signed up" count, the playoff seed badges, the
history edit rank badges, the playoff score editor's game badges and the shared
toggle's active pill. As text the fill colour measured 4.24 to 4.49:1 there in the
light theme and 3.29 to 3.61:1 in the dark theme, under 4.5:1. They now use a
text-only shade (`text-primary-text`): a slightly deeper blue in light (5.1 to
5.4:1 on white; 4.9:1 at worst, on a light-grey surface), the lighter blue the
dark links already use in dark (6.7:1 or better). Buttons and other blue fills
keep the brand blue. Measured 2026-11-09 in headless
Chromium with fake data; three of the twelve were not on screen with that data
and were measured by placing their markup on a real page. The home page's
"Score live", the twelfth, went on 2026-12-16: the home match card now has an
orange **Score** button with ink text.

**Coloured figures in an opened history season were corrected.** The Win% and
Game% figures and the champion's crown now read at 4.5:1 or better. The figures
use four colours by value, green from 75 percent, blue from 60, orange from 40 and
red below: darker shades in the light theme, lighter shades in the dark theme
(one step darker again in light since 2026-12-19, to reach 4.5:1 on the cream
paper). The
crown is dark amber in the light theme and yellow in the dark theme.
The ratios were measured when the change was made. The SOS figure and the power
score dial in the same cards keep colours shared with other pages and were not
part of that change. The shared SOS colours take a darker shade in the light
theme since 2026-11-11 and reach 4.5:1 too (on the cream paper and a paper
card, in both themes, since 2026-12-19), as do the shared Win % colours on
the standings and team pages; see
[`stats/standings-and-rankings.md`](../stats/standings-and-rankings.md#interactions-with-other-systems).
See
[`history/past-seasons.md`](../history/past-seasons.md#interactions-with-other-systems).

Nothing in the product responds to a high-contrast or forced-colours setting.

## The interaction, event by event

The interaction is one route change, from the point of view of somebody who
cannot see the screen.

```mermaid
stateDiagram-v2
    [*] --> first_load : the app opens
    first_load --> reading : nothing announced, focus untouched (deliberate)
    reading --> navigated : a link is activated
    navigated --> announced : "<page> page" said politely
    announced --> focused : focus moves to the main content
    focused --> reading : the next Tab is inside the new page
    reading --> popped : browser back or forward
    popped --> announced_only : announced
    announced_only --> refocused : focus goes back to the link pressed to leave
    announced_only --> reading : no link was pressed, focus is not moved
    refocused --> reading
```

After a link the new page opens at the top, where focus has moved. On the way the
position passes through two in-between values; it is not shown to be a glide.
After Back or Forward nothing resets the scroll. The browser may put the
page back, and five pages (`/schedule`, `/teams`, `/stats`, `/history`, `/insights`) also put it
back themselves. They jump to the saved spot, hold it for up to three seconds, and
stop as soon as the reader scrolls with a wheel, a touch, a key press or a mouse
press. Scrolling that sends none of those, such as find-in-page opened from the browser
menu, a screen reader or voice control, may not be seen as the reader taking over,
so the page can be pulled back against such scrolling while the restore runs (see the
last paragraph of this document). How the restore works is in
[navigation](../foundations/navigation.md#arrive). Either way, the part of the page
on screen and the element focused can disagree.

## Cancel and interrupt

| Event                                                       | Before the first edit                                                                                                                                                                                                                                                                                                                                                                                                  | While editing or submitting                                                                                                   |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| Escape, or a Cancel button                                  | Escape closes any dialog, menu, popover, or select and returns focus to whatever opened it. It closes the hamburger menu too, and returns focus to the hamburger button.                                                                                                                                                                                                                                               | Escape closes the dialog and abandons what was in it. It does not abort a request already sent.                               |
| In-app navigation away, or switching tab within the page    | A link to another page is announced, focus moves to its main content, and the page opens at the top, so a sighted user and a reader are looking at the same place. Switching a tab within the page does none of these: nothing is announced, focus is not moved, and the scroll position is kept. Pressing Tab afterwards moves focus into the tab panel, and the browser scrolls the panel into view if it is hidden. | Work is discarded with no warning and nothing is announced about the loss.                                                    |
| Browser back or forward                                     | The new page is announced. Focus goes back to the link the reader pressed to leave that page, once it is drawn again; if the reader left by a button, focus is not moved and the next Tab continues from wherever it was.                                                                                                                                                                                              | Same, and the discarded work is silent.                                                                                       |
| Reload, or the tab closed                                   | The first load after a reload announces nothing and moves no focus, by design. The reader starts at the top of the document.                                                                                                                                                                                                                                                                                           | Nothing is announced about a write that may or may not have landed.                                                           |
| Network lost mid-request                                    | Silent. Nothing announces going offline, because nothing detects it.                                                                                                                                                                                                                                                                                                                                                   | The failure toast is announced. It says the feature failed, never that the connection did.                                    |
| The request fails or times out                              | A page that falls back to an empty state announces nothing. A page that shows the shared error bar announces it assertively.                                                                                                                                                                                                                                                                                           | One toast, announced once. A second failure replaces the first and the first is never heard.                                  |
| The session expires                                         | Silent.                                                                                                                                                                                                                                                                                                                                                                                                                | The refused write's toast is announced with the feature's ordinary wording. Nothing says the session ended.                   |
| The same record changed in another tab, or by another user  | Silent everywhere. On live scoring the score moves with no announcement; elsewhere nothing arrives at all.                                                                                                                                                                                                                                                                                                             | Silent.                                                                                                                       |
| Browser autofill or a password manager writes into the form | A filled field reads correctly, because every field has a real label. The contact form's hidden bot trap is removed from tab order and hidden from readers, so it is never reached by keyboard or voice.                                                                                                                                                                                                               | Same. Validation still does not run until submit.                                                                             |
| The window loses focus                                      | Nothing.                                                                                                                                                                                                                                                                                                                                                                                                               | Returning refetches stale data and numbers change with no announcement — the single most common silent change in the product. |

After any interrupt, nothing is announced about what was lost. The app has one
live region for route names and nothing that reports state.

## What is tested, and what is not

An accessibility scan runs in continuous integration as a **required** check. It
uses axe against WCAG 2 level A and AA, with **no rules silenced** — the list of
exemptions is empty. It covers six public routes — home, teams, standings,
history, playoffs, help — and three tabs of the admin dashboard: timeslots,
scores, and teams. A Lighthouse run on four pages — home, `/schedule`, `/stats`
and one team's page — also blocks merges below an accessibility score of 0.9.

Since 2026-12-30 the browser tests also scan Help, Contact and Sign in at phone width, in light and dark
(`e2e/first-steps.spec.ts`).

Everything else gets no axe scan. That includes `/schedule` and a team's own
page (Lighthouse checks those two, with a smaller rule set), `/compare`, `/insights`, `/message-board`, `/my-team`,
`/setup-profile`, `/oauth/consent`, the page-not-found screen, and **the whole
of live scoring** — the one surface used under pressure, on a phone, by two
people at once.

## Interactions with other systems

**Permissions and roles.** A control a role may not use is absent rather than
disabled, so it is equally invisible to everyone. Being refused a guarded route
moves the user to another page with no announcement. See
[`permissions.md`](permissions.md).

**Season scoping.** No difference.

**Validation and error display.** Field errors are tied to their fields, so a
reader hears the message when it moves to the field. They appear only after a
failed submit, never as the user types.

**Unsaved changes.** No warning exists for anybody.

**Optimistic updates and rollback.** A value changing back is not announced.

**Realtime.** A live score arriving is not announced.

**Offline.** Not announced, not detected. See
[`errors-and-offline.md`](errors-and-offline.md).

**Toasts and notifications.** Announced, one at a time, and a replaced toast is
lost before it is finished.

**URL state.** Nothing about accessibility is in the URL and no preference
survives a link.

**On a phone.** Touch targets are set to 44 pixels on live scoring, on the
hamburger button, on the history recap strip, on the history team-name links
(the Champions panel included, since its rows were spaced apart) and on nearly all of the
admin console (select boxes, tabs, switches, checkboxes, close crosses and small
buttons included).
See [`on-a-phone.md`](on-a-phone.md#touch-and-reach).

**Accessibility.** This document is the definition.

**Side effects the user can notice.** None. No accessibility choice is recorded
or sent anywhere.

## Edge cases

- **Reduced motion stops spinners and skeletons short of stopping.** Everything
  else stills, but a spinner keeps turning and a skeleton keeps pulsing, because
  freezing them would remove the only sign that the app is working.
- **The app opens in dark mode on a device set to light**, because system
  preference is switched off.
- **Back and forward move focus only to the link the reader pressed to leave the
  page**, also after a reload on the page in between (2026-12-29). When the reader left by a
  button, focus is not moved.
- **Skeleton placeholders are silent** while spinners are announced, so whether a
  reader is told the page is loading depends on which placeholder that page uses.
- **The hamburger menu does not trap focus.** That is deliberate: it is a
  disclosure that covers nothing, not a modal.
- **Nothing announces that a page finished loading and found nothing.**
- **The whole of live scoring is outside the accessibility scan.**
- **The scan's own comment points at a workflow file that does not exist.** The
  scan really runs inside the main build; the note in the test is stale.

## Open questions and verification

- Resolved: **reduced motion was effectively unimplemented.** Only the bracket
  viewer responded, and its stylesheet is lazily imported, so even that rule was
  not in the main bundle. It was treated as a bug
  ([B-22](../bug-triage.md#b-22-reduced-motion-is-honoured-in-one-stylesheet-and-ignored-everywhere-else)).
  Three mechanisms now cover it: a global stylesheet block, a framer-motion
  setting, and a hook for the scroll calls.
- Resolved: **the hamburger menu's keyboard and screen-reader behaviour.** It was
  treated as a bug
  ([B-23](../bug-triage.md#b-23-the-mobile-menu-is-not-a-dialog)). It is fixed as
  a _disclosure_ rather than the dialog that entry proposed: the panel expands in
  place and covers nothing, so `aria-expanded` with `aria-controls` is the right
  pattern and a focus trap is not. Still read from the component rather than
  tried with a reader.
- Resolved: **two places carried meaning in colour alone.** The winner on a
  completed match card was emerald text and nothing else, and the profile page's
  name-availability tick and warning were unlabelled icons. Both were treated as
  a bug ([B-29](../bug-triage.md#b-29-results-are-distinguished-by-colour-alone-in-two-places)).
  The card now carries a "Won" tag beside the winning team's name, and the
  profile field carries a line of text saying whether the name is available.
  Still read from the components rather than tried with a reader.
- **The command palette shortcut contradicts a foundation.**
  [`foundations/navigation.md`](../foundations/navigation.md) says no global
  keyboard shortcut exists. Cmd/Ctrl+K does, on any screen 768 pixels or wider,
  and it suppresses the browser's own use of that key. The foundation is the
  document that needs the correction.
- Not confirmed by hand: whether toasts are actually announced, and whether a
  replaced toast is re-announced or silently swapped.
- Not confirmed by hand: whether the route announcement is heard in practice, or
  arrives too early because the page is still loading.
- Resolved: **pages without a first-level heading, and two pages with a second
  main landmark.** Both are covered by the scan described under
  [Landmarks and headings](#landmarks-and-headings).
- Not confirmed by hand: whether heading _levels_ run in order within a page.
  Several pages skip from h1 to h3; the scan deliberately leaves that rule out
  until they are fixed.
- Not confirmed by hand: contrast ratios beyond the muted text, the in-text
  links and the history standings colours corrected above. The Lighthouse floor of
  0.9 leaves room for contrast failures on unscanned pages.
- Not confirmed by hand: whether the reduced-motion behaviour is right in every
  case by eye. The snowfall and the page transitions were checked; the ~155 files
  that animate were not each looked at.
- Assumption: the component library's dialogs, menus, and selects behave
  accessibly out of the box. They are used unmodified, but none was tested with a
  reader.

Verified against `717rec` commit `ea5c8f4`, except the reduced-motion, the
hamburger-menu and the colour-alone behaviour above, all changed after that
commit — see
[B-22](../bug-triage.md#b-22-reduced-motion-is-honoured-in-one-stylesheet-and-ignored-everywhere-else),
[B-23](../bug-triage.md#b-23-the-mobile-menu-is-not-a-dialog) and
[B-29](../bug-triage.md#b-29-results-are-distinguished-by-colour-alone-in-two-places)
— and the first-level headings, changed after it too, alongside UX audit items
X-08 and Q12, and written from the change and its tests rather than a fresh pass
over the running app.
The scroll behaviour changed after that commit: a link now opens the new page at the top ([B-14](../bug-triage.md#b-14-scroll-position-carries-across-every-in-app-navigation)). It was measured in a real browser against fake data on 2026-11-05; see [navigation](../foundations/navigation.md#open-questions-and-verification).
The restore of the scroll position on Back changed again on this branch (not yet live), as part of the same follow-up ([B-14](../bug-triage.md#b-14-scroll-position-carries-across-every-in-app-navigation)). The passage on route changes and focus describes it. It was measured by script only, in headless Chromium against fake data, on 2026-11-06; no person has run it by hand. In the same run the position after a link read 900, 111, 25, 0 frame by frame, and the same with reduced motion on; the cause was not isolated. Find-in-page opened from the browser menu (Ctrl or Cmd+F is expected to send a key press, which stops the restore), a screen reader and voice control were not tried; from the code, the page can be pulled back against them while the restore runs.
The 44-pixel touch targets in the admin console changed after that commit too (the admin phone polish). So did the 44-pixel history recap strip and the history standings colours (the History phone polish). The 44-pixel tap area of the history team-name links was added after it too. The tap-size fixes (commits `96b6036` to `8626e6c`) widened the 44-pixel list to nearly all of the admin console; they were measured in a real browser against fake data, not on a real phone (the remove-signup, hero card remove and reaction picker buttons are pinned by tests only).
The text-only shade for blue text on a blue tint came in the Wave 2 phone polish
(2026-11-09), measured as described in its paragraph.
The Large text section came after that commit too. It was checked on
2026-12-22 at commit `c09b2e5` (PR 1907), in headless Chromium against fake
data, by doubling the root font size. No real phone was used. The passage on words
that are not cut was measured the same way on 2026-12-30, and is pinned by
`e2e/large-text.spec.ts`.
