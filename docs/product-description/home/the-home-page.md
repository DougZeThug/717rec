# The home page

## Summary

The home page is `/`, the address the app opens at and the only page every user
sees. It is not a dashboard in the usual sense: it is a **stack of independent
blocks**, each of which draws itself only when it has something to say. Two
users opening it at the same moment can see very different pages, and the same
user can see a different page an hour later without anything having been changed
by hand.

Almost nothing on it depends on being signed in. A visitor and a player see the
same page apart from two blocks — the band at the top, and
[your next match](your-next-match.md). There is no separate signed-out home page
and no marketing landing page; the route is the same and the difference is the
top band and one card.

## The simple case

A visitor opens the app. A dark blue banner — the recruitment poster — fills the
top of the screen with the 717Rec logo, the name, the line "Where Bags Fly and
Beers Flow", a "Thursday nights" stamp and an orange **Join the League** bar. On
a wide screen **View Standings** and **See Schedule** sit beside the Join bar.
Under "Join the League" the bar says when the next season starts, "Starts Jan 7"
(since 2026-12-24), from the same date as the [Join page](../getting-started/sign-up-for-the-league.md).
A screen reader hears "Join the League, starts January 7". When that day is over
and no new date is set, the line is not there. The bar's height is the same with
and without it.

A player on an approved team gets a compact **member masthead** instead, in the
same dark blue. A thin strip names the season and "Marion Court", then the
player's **own team** is the title: its square logo (or its initials when it has
none) beside its name in large letters. The name is never cut. It has room for two
lines and takes more when it needs them. When its longest word does not fit beside the
logo, the whole name goes under the logo. At normal text size only a very long word does
that, on a narrow phone. The whole title is
one link to that team's page. The address has the name in small letters, with hyphens for
the spaces and no other signs (`/teams/burning-holes-taking-souls`). A screen reader hears
"<team name>, your team". The league's name stays in the top bar. There is no
tagline, no stamp and no Join bar. From 768 pixels wide a bar of two links
follows: **View standings** and **See schedule**. **Changed 2026-12-20:** the
title was the league logo and 717Rec, and the team was a third link in the bar.

Below it the blocks appear one after another as their data arrives, each fading
in a beat behind the last. In a typical week that is: the user's own next match,
whatever cards the league has put up, a wide **League History** bar, the **Team
of the Week**, a **Weekly Recap**, the **Top Teams**, and a **Send us a
message** form at the bottom.

The user scrolls, taps a team, and reads it. Nothing on the home page is
editable except the message form at the very bottom.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> banner : arrive at /
    banner --> filling : blocks load one at a time
    filling --> filling : another block arrives, page grows under the user
    filling --> settled : every block has answered
    settled --> settled : return to the tab, blocks past five minutes refetch
    settled --> [*] : follow a link off the page
```

### Arrive

For a visitor the banner is drawn immediately, before any data. Everything below
it is a skeleton or nothing at all.

The page cannot tell a member from a visitor until the sign-in check and the
membership read have answered. Until then it draws a plain dark blue band the
height of the masthead, with nothing in it, so a member does not see the tall
poster flash and collapse. It does this for a signed-in user whose membership
is still loading, and for a browser that holds a saved sign-in while the check
runs. A browser with no saved sign-in gets the poster at once. The band then
becomes the masthead for an approved team member, and the poster for anyone
else — a pending request, no team, an expired sign-in, or a failed membership
read.

The masthead's season cell reads **Playoffs** while a playoff season is on.
Otherwise it reads the active season's name, plus "· Week 8" (the round of the
player's next league night) when that night is still to come. With no active
season it reads **Off-season**. It does no date sums, and stays blank while the
seasons load.

The blocks, in the fixed order they appear:

| Block              | Shown when                                                                                    | Reads                                                                                                       |
| ------------------ | --------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Banner             | Always: the poster, or the member masthead for an approved team member                        | Nothing for a visitor. The membership; for the masthead, the seasons                                        |
| Your next match    | Signed in, approved membership, at least one match                                            | See [your-next-match.md](your-next-match.md)                                                                |
| League cards       | The league has published at least one                                                         | The published cards, in the order the league set                                                            |
| Between seasons    | No season runs and no playoffs are on, and last season has a champion or a title under review | The season list, and the team results of the last two finished seasons                                      |
| League History bar | Always, on every screen width                                                                 | Nothing; a link to `/history`                                                                               |
| Confirm your team  | A season is open for confirmation **and** the reader has an approved membership               | That season, and the reader's own team                                                                      |
| Team of the Week   | A team's power score rose this week                                                           | Weekly power score trends                                                                                   |
| Weekly Recap       | The league has published an edition, **or** there was an upset, a streak, or a mover          | The active season's newest published edition (off-season: last season's, dated), or the week's results live |
| Pending Scores     | At least one match is waiting for a score                                                     | Up to ten waiting matches                                                                                   |
| Top Teams          | Any team has played, or the load failed                                                       | Every team, sorted by power score                                                                           |
| Send us a message  | Always                                                                                        | The signed-in profile, to prefill                                                                           |

**The Between seasons block (2026-12-23)** sits right above the League History
bar. It prints the same champions headline as
[the offseason edition](../stats/insights.md#the-offseason-edition) of Insights
(one shared rule), then up to three champions: logo, division and name, no
win-loss record. Each name opens its team page; the name of a team whose row is
gone is plain text. The label row names the season ("Fall 2026 champions"). One
link, **Rivalries, records and the title race**, opens `/insights`. It holds its
height while it loads. After a failed read, or with no champion and no title under review, it draws nothing.
A title that the playoff results deny is not in it (2026-12-29): the block names nobody for
it and says "Competitive result under review". That line shows also when no champion is left.

The Weekly Recap block prefers a **published edition** when the league has made
one. A published edition is frozen: it shows what was true at the end of that
week and does not drift as later results come in. It carries a link to its own
page at `/recap/<season>/week-<n>`. With nothing published, the block falls back
to the live reading it has always shown, which is also what unpublishing an
edition restores.

**Which edition is newest (2026-12-19).** The newest by the league's calendar:
the latest season by start date, then the latest week. Before, it was the one
published last, so a correction to an old week (which re-publishes it) put that
old week back on Home.

**A published edition shows only in its own season (2026-12-19).** In a live
season the block shows the active season's newest published edition, and it
stays until the league publishes the next week. An older season's edition is
not shown: the live reading takes its place. The choice looks at the season
only, so the edition stays on Home through the playoffs and when the live
reading fails to load. With no active season (the off-season, or playoffs after
the regular season was archived) the block keeps last season's final edition,
and names the season beside the week ("Week 12 Recap · Summer 2026") instead of
"Published". The same dated form shows if the active season cannot be read.
Before 2026-12-19 the newest edition stayed on Home, from any season, until the
next one was published.

**A quiet week collapses the page to four blocks**: the banner, the history bar,
the top ten, and the message form. Nothing explains the difference, and nothing
holds the space.

The page grows downwards as each block answers, so a user who starts scrolling
immediately is scrolling a page that is still changing height. Five blocks hold
their space while they wait — league cards, your next match, team of the week,
the weekly recap, and the top ten. The other three do not, and appear from
nothing.

Nothing is focused. Nothing is prefilled except the message form at the bottom,
which fills the name and contact from a signed-in profile.

### Leave without changing anything

Nothing is recorded beyond the ordinary pageview described in
[`foundations/navigation.md`](../foundations/navigation.md). No block remembers
being scrolled past, opened, or dismissed. Coming back gives the same page,
rebuilt.

A link opens the next page at the top, and the home page does not restore its own
position on Back.

### Begin editing

The only editable thing on the page is the **Send us a message** form at the
bottom, and the **Confirm your team** card when the league has a season open for
confirmation and the reader has an approved membership.
Everything else is read-only.

The message form is dirty from the first keystroke. Nothing visible changes and
no validation runs while typing.

### While editing

Typing in the message form does nothing except change the text. The rest of the
page carries on refetching underneath it, so a block can appear or disappear
above a half-written message and move it down the screen.

### Submit

**The home page no longer carries a form of its own.** It used to: a second
message form, similar to the contact form but with different fields and a
different job, and each of the two told the reader to use the other. That was UX
audit **H-02**. In its place is a card — a heading, one line naming what the
league's form is for, and a button to `/contact`. Sign-up has its own page,
`/join`. Its `contact-panel` anchor is kept, so an old link still lands
on it. See [`help/contact-the-league.md`](../help/contact-the-league.md).

**Both now end up in the same place.** Since B-10 each form both stores its
message and emails `admin@717rec.com`, and the admin Contact Inbox lists both
behind one filter. The form says as much, so a sender who picked the wrong one
can see where their message went and which form they wanted.

On success the message and player fields clear, the request type returns to
General message, and a toast says "Message sent". The name, team, and contact
stay filled for a signed-in user and clear for a visitor. On failure a red toast
carries the reason through, which is unusual for this app and better than most.

## Modifiers

| Modifier             | Set at arrival                                                                                                                                                                                                                                                          | Changed while editing                                                                                                         |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| The user's role      | Decides two blocks. A signed-in player with an approved membership gets the member masthead and the next-match card; nobody else does. An admin sees exactly what a player sees — there is no admin block on this page.                                                 | Signing in elsewhere shows the next-match card on the next refetch. Signing out removes it; the masthead becomes the poster.  |
| The record's state   | Every block is driven by whether its data exists. A block with no data is absent, not empty.                                                                                                                                                                            | A block can appear or disappear under the user when its data refetches, changing the page's height with no warning.           |
| The season's state   | With no active season, the next-match card, the recap, and the team of the week all go quiet, because each reads season data. During the playoffs the next-match card is **Your playoffs**. The top ten and the league cards do not. The Between seasons block appears. | A season activated elsewhere reaches this page within ten minutes; see [`foundations/seasons.md`](../foundations/seasons.md). |
| Viewport             | The poster becomes a compact card with one Join the League button, and the member masthead drops its three links. The bottom bar carries Standings, Schedule, Teams and Playoffs; the League History bar stays. The top ten becomes a swipe carousel.                   | Re-flows on rotation. The persistent choice below is unaffected.                                                              |
| Keys the app honours | No shortcuts. Tab reaches the skip link, then the navigation, then each block in order.                                                                                                                                                                                 | Enter inside the message form's single-line fields submits it.                                                                |

The third mobile bottom-bar button is labelled **Teams** and goes to `/teams`,
the list of every team in the league. It used to be labelled "My Teams", which promised the
user's own team — see
[B-30](../bug-triage.md#b-30-small-copy-and-labelling-slips).

## Cancel and interrupt

| Event                                                       | Before the first edit                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        | While editing or submitting                                                                                                                                                       |
| ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Escape, or a Cancel button                                  | No effect. There is no Cancel anywhere on this page.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         | Closes the request-type dropdown if it is open. It does not clear the message form and does not abort a submission in flight.                                                     |
| In-app navigation away, or switching tab within the page    | Nothing is lost. Every block rebuilds from the cache on return, so returning within five minutes is instant.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 | **Anything typed into the message form is lost, with no warning.** A submission already sent still reaches the league, unseen.                                                    |
| Browser back or forward                                     | Returns to the previous page. The home page does not save or restore its own scroll position, so Back is left to the browser; a page like it (`/schedule`) came back at the top in the 2026-11-05 test.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      | Same as navigating away, and the app cannot prevent it.                                                                                                                           |
| Reload, or the tab closed                                   | The whole page refetches from scratch and every skeleton is shown again.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | Anything typed is lost. A submission already sent still lands.                                                                                                                    |
| Network lost mid-request                                    | Blocks that have not answered stay as skeletons or stay absent. A block with nothing to show says so on one quiet line, "_Block_ couldn’t load." with an inline Try again (the announcements, your matches, Team of the Week, the weekly recap, Pending Scores and "Top teams"). When two or more reads have failed with nothing to show, one notice above the first block reads "Some league info couldn’t load." with one Try again, and the blocks' own lines are hidden. That Try again reads only the failed reads again; it does not reload the page. When the notice goes after that Try again, keyboard focus moves to the page's main area, not the page body (changed 2026-12-22). Offline there is no notice: the offline bar under the header is the one notice. | The request fails and a red toast carries the reason. Nothing is queued.                                                                                                          |
| The request fails or times out                              | A failed read is retried once, then that block shows its "couldn’t load" line, or the one notice (see the row above). A refresh that fails after a good load keeps what the block already shows, with no message, even when that was an empty list (a week with no announcements). Your matches keeps its **Score owed** lines then, so Pending Scores still leaves the member's own owed match out: one report button per match (changed 2026-12-22). Pending Scores no longer adds a red toast on top of its line.                                                                                                                                                                                                                                                         | The message form keeps every field and a red toast explains.                                                                                                                      |
| The session expires                                         | Reads still work, so the page looks normal. The next-match card disappears at the next refetch.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              | The message request fails and reports it.                                                                                                                                         |
| The same record changed in another tab, or by another user  | No realtime anywhere on this page. A card the league publishes or a score an admin enters does not reach an open home page until a refetch.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  | Same. Two tabs can hold two different drafts of the message form.                                                                                                                 |
| Browser autofill or a password manager writes into the form | Only the message form can be autofilled — name and contact. It has a hidden bot-trap field of its own.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       | Same.                                                                                                                                                                             |
| The window loses focus                                      | Nothing.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     | **Returning refetches every block past five minutes.** Blocks can appear, disappear, and change height while the user is reading, and a half-written message moves down the page. |

After any interrupt the user is left on whatever page the interrupt took them
to. The home page holds nothing back and warns about nothing.

## Interactions with other systems

**Permissions and roles.** One block is gated: the next-match card needs an
approved membership. Everything else, including the Pending Scores card and its
Report buttons, is drawn for a visitor. See
[`cross-cutting/permissions.md`](../cross-cutting/permissions.md).

**Season scoping.** The recap, the team of the week, the next-match card, and
the confirmation card are all scoped to the active season and none of them says
so. The top ten and the league cards are not season-scoped at all. See
[`foundations/seasons.md`](../foundations/seasons.md).

**Validation and error display.** The message form checks two rules on submit
and reports them as toasts rather than under the fields. No other block
validates anything.

**Unsaved changes.** Not handled. The message form has no guard and no draft.

**Optimistic updates and rollback.** None. Nothing on this page is optimistic.

**Realtime.** None. See
[`foundations/saving-and-freshness.md`](../foundations/saving-and-freshness.md).

**Offline.** Already-fetched blocks stay on screen. Nothing new loads and the
message form fails on submit. Home adds no notice of its own: the offline bar
under the header is the one notice, and failed reads run again when the signal
returns.

**Toasts and notifications.** Only the message form and the confirmation card
raise toasts. A block that has nothing to show after a failed load says so on
one quiet line (role "status"); in an outage one notice (role "alert") replaces
those lines (changed 2026-12-21: up to six identical alert cards used to stack,
and the top ten showed a big red card).

**URL state.** None. `/` carries nothing. Nothing on this page can be linked to
or bookmarked in a particular state.

**On a phone.** The banner becomes a card with one Join the League button. The
card has 16 pixels of top padding; the top bar above it already makes room for
the notch. The member masthead is about 125 pixels tall on a phone (137 below
360 pixels, 256 from 768 pixels): a 64-pixel logo with 717Rec beside it, and no
links, because the bottom bar has them. A long season name wraps to two lines in
its strip cell. Below 360 pixels the strip is always two lines tall, blank or
not, so the band does not grow when the season name arrives. The League History bar stays, so History is one tap from Home (the
bottom bar has no History tab). The top ten becomes a swipe carousel
of ten cards under the words "Swipe to see more →". The published recap's "Read
the full recap" link is 24 pixels tall. The page reserves space at the bottom
for the fixed bottom bar.

**Accessibility.** The banner's large "717Rec" wordmark is hidden from screen
readers on desktop and read from a hidden phrase on mobile. Blocks appearing as
their data arrives are not announced, so a screen reader user is given no signal
that the page has grown. Every link has a real name. The poster and the masthead
each give the page one level-1 heading, "717Rec — Lancaster's Premier Cornhole
League": a real one on a wide screen, and a heading role on a phone. The
masthead's logo is silent, because the heading beside it names the league. The
empty placeholder band is hidden from screen readers.

**Side effects the user can notice.** Opening the home page records a pageview
twice, as every route does. Nothing else on the page writes anything until the
message form is submitted, which creates a request an admin will see.

## Edge cases

- **Before the season's first game the "Top Teams" block is left out.** It is
  absent only while every team is 0-0 with no games and no power score (or there
  are no teams). A load that failed before the list ever loaded still shows "Top teams couldn’t load." with Try again; a failed refresh keeps the teams it has, with no message, even when the list it loaded was empty (changed 2026-12-22: an empty list then a failed refresh used to show the line, while the outage notice did not count it). Once any team has played (a tie counts), every team is listed again,
  the ones still at 0-0 included.
- **The "Top Teams" block shows four teams on a wide screen and ten on a phone.**
  The heading reads "Top Teams by Power Score", and each team shows its score
  beside its rank (a team with no score yet shows none) and its record under its name, on both widths (a phone showed
  only the record until 2026-12-23). The desktop grid is cut to the first four;
  a "Standings" link beside the heading opens the all-teams standings; the mobile carousel holds ten. The heading used to say "Top 10 Teams"
  over the grid of four — see
  [B-30](../bug-triage.md#b-30-small-copy-and-labelling-slips).
- **The top ten includes every division together.** It is a straight sort by
  power score, so a Recreational team can outrank a Competitive one.
- **Top Teams and Standings can disagree, on purpose.** Top Teams sorts by the
  raw power score. Standings sorts by the score as shown (one decimal), then the
  higher division, then win %, then name. Two teams that both show 71.0 can be
  in one order here and the other order on Standings. A fixture test pins both
  orders (`src/components/home/__tests__/TopTeamsVsStandings.test.tsx`).
- **A team with no power score sorts as zero**, so unrated teams sit at the
  bottom rather than being left out.
- **The Pending Scores card only appears when there is something in it.** Its
  own "All caught up." state and its own loading skeleton exist in the code
  and cannot be reached from the home page. When the list could not load, its
  place says "Pending scores couldn’t load." with **Try again** (it used to show
  nothing, which looked like a week with nothing to report).
- **The Pending Scores card is shown to visitors**, Report button included. What
  happens when a visitor presses it belongs to
  [`scores/submit-a-score.md`](../scores/submit-a-score.md).
- **One report button per overdue match (2026-12-19, changed 2026-12-24).** For a
  signed-in member, Pending Scores leaves out the member's own matches that
  [Your matches](your-next-match.md) already offers the score report for: each
  **Score owed** line. A match becomes such a line at 16 hours, when Pending
  Scores starts to list it. It does so only from
  loaded match data: while
  Your matches is loading, or after it failed to load, nothing is left out.
  Other teams' rows stay, and a visitor sees the full list. A row whose report
  form is open stays until the form closes, so the typed text is not lost. When
  every pending row has its own **Score owed** line, the card is not drawn
  (`ownScoreActionIds` in
  `src/components/home/ownScoreActions.ts`).
- **A decided match is not "Score owed" (2026-12-24).** When live scoring has two
  games for a side and no admin has confirmed yet, the member's **Score owed** line
  reads "2–0 · Awaiting confirmation · Thu 12.10 vs Corn Stars" with **View games**
  and no report button. A started match has **Resume live** beside **Report
  final**. In the rows of Your matches the button reads **Score**, **Resume**, or
  the games with "Awaiting confirmation". The member's games come first. Until
  this read answers, and when it fails, the page shows the plain labels and no error.
- **One read on Home fails in silence, on purpose (2026-12-24).** For a signed-in
  reader the page asks which of their score reports still wait for review. When
  that read fails, only the "Sent for review" marks of earlier visits are missing.
  The marks for reports sent from this open page stay. It shows no line and does
  not count for the one outage notice.
- **The "Confirm your team" card answers for the reader's own team only.** It is
  drawn when a season is open for confirmation _and_ the reader has an approved
  membership, and it names that team rather than offering a choice. It used to be
  drawn for anyone, signed in or not, over a list of every team including hidden
  ones — see
  [B-41](../bug-triage.md#b-41-the-confirm-your-team-card-has-no-sign-in-check-and-lists-hidden-teams).
- **League cards can point anywhere.** A card's button is an ordinary link; an
  address starting `http` opens in a new tab and anything else is treated as a
  route inside the app.
- **A picture card with no picture draws nothing at all**, leaving a gap in the
  stack with no explanation.
- **The message form's request type resets to "General message" after a
  successful send**, even if the user had chosen something else and wants to send
  a second message of the same kind.

## Open questions and verification

- Resolved: **the mobile button labelled "My Teams" went to the whole-league team
  list**, while every other button in that grid went where it said. Fixed — see
  [B-30](../bug-triage.md#b-30-small-copy-and-labelling-slips). It is labelled
  "Teams" now.
- Resolved: **the desktop "Top 10 Teams" heading did not match what was drawn.**
  Fixed — see [B-30](../bug-triage.md#b-30-small-copy-and-labelling-slips). The
  heading is "Top Teams by Power Score" and promises no number.
- Resolved: **the "Confirm your team" card had no sign-in check in the browser**,
  so anyone opening the home page while confirmation was open could pick any
  team, hidden ones included, and record a participation answer for it. It could
  never actually be drawn until an admin switch was added as part of
  [B-31](../bug-triage.md#b-31-two-dead-features-are-visible-in-the-interface);
  both were fixed in that change, see
  [B-41](../bug-triage.md#b-41-the-confirm-your-team-card-has-no-sign-in-check-and-lists-hidden-teams).
- Not confirmed by hand: **whether the database refuses a participation write for
  a team the caller does not belong to.** The card no longer offers one, but
  hiding a control and refusing a write are two different mechanisms, and the
  row-level policy on `season_participation` was not read.
- Not confirmed by hand: how noticeable the page's growth is in practice — how
  far the content jumps as each block resolves on a normal connection.
- Not confirmed by hand: what the home page shows when there is no active season
  at all. Each block was read separately and none of them was observed.
- Not confirmed by hand: what an image card looks like when its picture fails to
  load rather than being absent.
- The page's own test mocks every block, so the order above is read from the page
  component rather than from a passing test.
- Assumption: the league publishes few cards at a time. Nothing limits how many
  can be visible at once, and they are drawn one under another above everything
  else on the page.

Verified against `717rec` commit `ea5c8f4`, and amended alongside the code for
UX audit item W7 (the two message forms became one). Those passages were written
from the change and its tests, not from a fresh pass over the running app.
The hero card's top padding and the 24-pixel recap link came in the Wave 4 phone
polish (2026-11-10). The link was measured in headless Chromium with fake data;
the notch change was not seen on a real iPhone.
The member masthead and its placeholder band came on 2026-12-16. Their heights
and the lack of sideways scrolling were measured in headless Chromium with fake
data at 320, 390, 768 and 1440 pixels, then at 320, 340, 359, 360 and 390 with
"Winter 2 2026 · Week 8" and "Summer 1 2026 · Week 10": band, blank strip and
loaded masthead were the same height at each width. The choice between poster,
masthead and band is pinned by tests.
The scroll behaviour changed after that commit: a link now opens the new page at the top ([B-14](../bug-triage.md#b-14-scroll-position-carries-across-every-in-app-navigation)). It was measured in a real browser against fake data on 2026-11-05; see [navigation](../foundations/navigation.md#open-questions-and-verification).
