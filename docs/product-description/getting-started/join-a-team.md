# Joining a team

## Summary

A membership is the link between a signed-in account and a team, and an
**approved** membership is what turns a player into someone who can do things:
score their team's matches and edit their team's name and picture. Asking for one
is a single choice from a dropdown and a single button. Getting one is somebody
else's decision, taken elsewhere, with nothing sent back.

The whole feature is one panel, headed "Team Membership", which appears in two
places and behaves identically in both: at the top of `/my-team`, and below the
form on [`/setup-profile`](set-up-your-profile.md). This document owns the panel.
[`foundations/accounts-and-roles.md`](../foundations/accounts-and-roles.md#membership)
owns what a membership _means_.

**An unapproved membership grants nothing.** It is worth exactly as much as no
membership at all, except that the user can see they have asked.

## The simple case

The user opens `/my-team`. Under the heading "Team Membership" is the line "Join a
team to participate in matches and track your stats. Admin approval is required."
Below it is a dropdown reading "Select a team to join", a full-width **Request to
Join Team** button, greyed out, and the note "Your request will be reviewed by an
admin before approval".

They open the dropdown, which lists every team with its badge, and pick one. The
button comes to life. They press it. It reads "Submitting Request..." with a
spinner. A toast says "Request sent — Your request to join the team has
been submitted for admin approval".

The dropdown and button vanish and are replaced by a yellow card with the team's
badge, its name, a **Pending Approval** tag with a clock, the line "Requested"
with today's date, and a **Leave Team** button.

Then nothing happens, for as long as it takes. When an admin approves it, the
card turns green and says **Approved** — but only after the user's browser next
goes back for the data. Nothing tells them.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> loading : panel appears
    loading --> choose : no membership, teams to choose from
    loading --> empty : no membership, nothing to choose from
    loading --> waiting : a pending membership exists
    loading --> declined : a refused request exists
    loading --> member : an approved membership exists
    choose --> choose : pick a team (button becomes usable)
    choose --> submitting : press Request to Join Team
    submitting --> waiting : the league accepts it (commit)
    submitting --> choose : refused (choice kept, red toast)
    waiting --> choose : press Leave Team and confirm
    member --> choose : press Leave Team and confirm
    waiting --> member : an admin approves, and the browser refetches
    waiting --> declined : an admin refuses, and the browser refetches
    declined --> submitting : pick a team and ask again
```

### Arrive

The panel shows **a bare spinner and nothing else** while it reads the membership
— not even its heading, so the panel appears to be missing rather than loading.

Then one of four things is drawn:

- **An approved membership.** A green card: badge, team name, an **Approved** tag
  with a tick, "Approved" and the date, the line "You can edit team details", and
  a **Leave Team** button.
- **An unapproved membership.** The same card in yellow, with a **Pending
  Approval** tag and a clock, and "Requested" and the date the request was made.
- **No membership, teams to choose from.** The dropdown, the button, and the note.
- **No membership and no teams.** An empty state: "No teams available — There are
  no teams to join at the moment. Check back later or contact an admin."

The team list is **every team the league has**, ordered by name. It is not
filtered by season and not filtered by division, so teams that no longer play are
offered alongside the ones that do. See
[`foundations/league-objects.md`](../foundations/league-objects.md).

Nothing is recorded by arriving.

### Leave without changing anything

Nothing happens. The chosen team in the dropdown is not remembered; returning to
the page gives "Select a team to join" again.

### Begin editing

Choosing a team from the dropdown is the only edit there is. It enables the
button. Nothing else changes and nothing is sent.

### While editing

There is nothing to type and nothing to validate. The only rule is that a team
must be chosen, and it is enforced by keeping the button greyed out.

The dropdown can be reopened and changed as often as the user likes. Only the last
choice matters.

### Submit

The button reads "Submitting Request..." and goes dead. The dropdown stays usable
while the request is in flight, but changing it then has no effect on what was
sent.

What is sent is one request to the league naming this user and that team, marked
not approved. The league records the date. Nothing else is captured — there is
nowhere to write a message, nowhere to give a reason, and no way to tell the admin
who you are beyond your profile name.

On success the toast appears, the dropdown is cleared, and the panel goes back to
the league for the membership it just created and redraws itself as the yellow
waiting card.

On failure a red toast appears headed "Failed to submit request", with a plain
sentence under it. The app does **not** show the database's own words. A failure it
cannot name reads "Something went wrong. Please try again." A few known causes get a
sentence of their own, such as "You do not have permission to do this." or "Your
session has expired. Please sign in again." The button comes back. **The dropdown
keeps the picked team after a failure**, so the user can press the button again
without picking it again. The code that sends the request now says whether the
request went out, and the panel clears the dropdown only when it did. (Not
confirmed by hand.)

One failure has its own plain sentence. If the person already had a membership
row and the request now matches no row, nothing is saved. That happens when the row
is gone (an admin removed it), or when it is no longer one the user may edit: the
database lets a user edit only their own row while it is **not approved**, so a row
an admin has since approved does not match for the user. A change to a row that is
still editable (for example it was refused or edited in another tab) does **not**
block the request: it matches that row and overwrites it. The toast for the no-row
case reads "Failed to submit request — Your request was not sent. Your team status
may have changed. Refresh the page and try again." Before this was fixed, the same
case showed the success toast although nothing was saved. After any failed request
the panel now also reloads the membership by itself, so a stale card or dropdown
corrects itself.

### Waiting for approval

This is the part of the feature the user spends the most time in, and the app does
nothing during it.

- **Nothing is sent to the admin.** No email, no push, no message. The request
  appears in the admin's list the next time they look at it.
- **Nothing comes back.** There is no subscription on memberships, so an approval
  never reaches the waiting browser by itself. The card keeps saying "Pending
  Approval" until the app refetches: after five minutes have passed _and_ the user
  returns to the tab, or reopens the page, or reloads. See
  [`foundations/saving-and-freshness.md`](../foundations/saving-and-freshness.md).
- **A refusal is shown.** Rejecting a request keeps the row and marks it
  refused, so the panel replaces the yellow "Pending Approval" card with a red
  **"Request declined"** one naming the team and the date, and puts the join form
  back underneath. There is still no subscription, so it appears on the same
  schedule as an approval: after five minutes _and_ a return to the tab, a
  reopen, or a reload.

Approving is described in
[`admin/handle-requests.md`](../admin/handle-requests.md).

### Leaving

**Leave Team** opens a confirmation: "Leave team? — Are you sure you want to leave
_team_? You will lose your association with this team and any editing privileges."
Cancel closes it. Leave Team removes the membership, approved or not, and a toast
says "You left the team — You've successfully left the team". The panel goes back to the
dropdown.

Leaving is the **only** way to change teams. There is no "switch team" control
anywhere: a user who wants a different team must leave the one they have and ask
again, losing their approval in the meantime.

## Modifiers

| Modifier                                           | Set at arrival                                                                                                                                                                           | Changed while editing                                                                                                                                   |
| -------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The user's role (visitor, player, admin)           | A visitor gets "Sign in to join your team" and a **Sign in / Sign up** button instead of the panel. A player and an admin see the same panel; an admin cannot approve their own request. | Signing out in another tab leaves the panel on screen; pressing the button then gives "Authentication required — You must be logged in to join a team". |
| The record's state                                 | The membership decides which of the four panels is drawn. Approved adds "You can edit team details" and the team edit form below it on `/my-team`.                                       | Nothing arrives on its own. The panel only changes state after the user's own action or a refetch.                                                      |
| The season's state (active, archived, playoffs on) | No effect. A membership is not scoped to a season and carries into the next one.                                                                                                         | No effect.                                                                                                                                              |
| Viewport                                           | The card stacks on a phone: the team block first, the Leave Team button under it on the left. From 640 pixels the two share a row, and a long team name is cut with an ellipsis.         | No effect beyond re-flowing on rotation.                                                                                                                |
| Keys the panel honours                             | Tab reaches the dropdown and then the button. Space or Enter opens the dropdown; arrows move through it; Enter chooses.                                                                  | Enter on the button submits. Escape closes the dropdown or the confirmation dialog.                                                                     |

## Cancel and interrupt

| Event                                                       | Before the first edit                                                                                                                                                                                                                                                                              | While editing or submitting                                                                                                                                                                                                                                                         |
| ----------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Escape, or a Cancel button                                  | Nothing to cancel.                                                                                                                                                                                                                                                                                 | Closes the dropdown, or closes the Leave Team confirmation without leaving. It does not clear the chosen team and does not abort a request in flight.                                                                                                                               |
| In-app navigation away, or switching tab within the page    | Nothing is lost.                                                                                                                                                                                                                                                                                   | The chosen team is lost. A request already sent still lands, and its toast appears on whatever page the user is now on — but the panel that would have redrawn is gone, so returning later is the only way to see the result.                                                       |
| Browser back or forward                                     | Returns to the previous page. Nothing is recorded.                                                                                                                                                                                                                                                 | Same as navigating away.                                                                                                                                                                                                                                                            |
| Reload, or the tab closed                                   | The panel is drawn again from the league's copy.                                                                                                                                                                                                                                                   | The chosen team is lost. A request already accepted survives and shows as pending.                                                                                                                                                                                                  |
| Network lost mid-request                                    | The panel shows its spinner. When the membership read fails, it says "Your team membership could not load" with a **Try again** button, in place of the join dropdown. When only the team list fails, it says "The team list could not load" with **Try again**, in place of "No teams available". | The request fails and a red toast headed "Failed to submit request" appears, with "Something went wrong. Please try again." under it. Nothing is queued.                                                                                                                            |
| The request fails or times out                              | As above: a failed read says it could not load and offers **Try again**. No toast.                                                                                                                                                                                                                 | Red toast headed "Failed to submit request". A failure the app cannot name reads "Something went wrong. Please try again." under it; a known cause gets its own sentence (for example "You do not have permission to do this."). The chosen team is kept and the button comes back. |
| The session expires                                         | The panel asks for nothing and draws the "No teams available" empty state.                                                                                                                                                                                                                         | The request fails. The toast is headed "Failed to submit request". When the database says the login token is bad or expired, it reads "Your session has expired. Please sign in again." under it; any other refusal gets a plain sentence too.                                      |
| The same record changed in another tab, or by another user  | The panel shows whatever the app last fetched, which can be up to five minutes old.                                                                                                                                                                                                                | **No effect and no notice.** An admin approving or rejecting in that moment does not reach the browser. A request made in another tab is not seen here either.                                                                                                                      |
| Browser autofill or a password manager writes into the form | No effect. There is no text field on this panel for a manager to fill.                                                                                                                                                                                                                             | No effect.                                                                                                                                                                                                                                                                          |
| The window loses focus                                      | No effect.                                                                                                                                                                                                                                                                                         | Returning to the tab refetches the membership if the app's copy is more than five minutes old, which is the usual way a user finds out they were approved.                                                                                                                          |

After any interrupt the user is left wherever the interrupt took them. Whatever
reached the league stands; whatever did not is gone.

## Interactions with other systems

**Permissions and roles.** A session is required to ask. Approval is an admin
action. What an approved membership then unlocks is in
[`foundations/accounts-and-roles.md`](../foundations/accounts-and-roles.md#membership).

**Season scoping.** None. A membership has no season, so one approved last season
still counts this season.

**Validation and error display.** One rule, enforced by the greyed-out button.
Everything else is reported as a toast headed "Failed to submit request", with a
plain sentence under it, not the database's own words.

**Unsaved changes.** Nothing to lose beyond the chosen team.

**Optimistic updates and rollback.** None. The card does not appear until the
league has confirmed the request and the panel has read it back.

**Realtime.** None. This is the clearest case in the app of the gap described in
[`foundations/saving-and-freshness.md`](../foundations/saving-and-freshness.md#realtime):
the user is waiting for a change that will never be pushed to them.

**Offline.** The request fails and a plain sentence appears in the toast ("Something went wrong. Please try again."). A failed _read_
says "Your team membership could not load" (or "The team list could not load")
with **Try again**.

**Toasts and notifications.** One toast per action. No push notification is sent
to anyone at any point in this flow — not to the admin when a request is made, and
not to the user when it is decided.

**URL state.** None. Neither the chosen team nor the panel's state is in the URL.

**On a phone.** The panel is full width. The dropdown opens as a list. The Leave
Team confirmation fills most of the screen.

**Accessibility.** The dropdown and button are standard controls and are reachable
by keyboard. The Approved and Pending tags are text, so they are read out. **The
loading spinner has no text with it**, so a screen reader user is told nothing
while the panel loads. The panel changing from "pending" to "approved" after a
refetch is not announced.

**Side effects the user can notice.** An approved membership changes the user menu:
"Join a Team" becomes "My Team" and points at the team's own page. It also makes
the team edit form appear on `/my-team`, and makes the live-scoring controls
appear on the team's matches; see
[`live-scoring/start-a-live-match.md`](../live-scoring/start-a-live-match.md).

## Edge cases

- **A visitor at `/my-team` is asked to sign in.** The page has no guard, but in
  place of the panel it shows "Sign in to join your team" with a **Sign in / Sign
  up** button (since 2026-12-12; before that it said "No Teams Available").
- **A failed read says so.** Since 2026-12-16 the panel shows "Your team
  membership could not load" with **Try again** in place of the join dropdown,
  so a user whose connection drops is no longer offered a team they are already
  on. A membership already on screen stays when a refresh fails.
- **Asking again after a refusal reuses the same row.** One membership row per
  user is a database rule, and a refused row occupies that slot, so the new
  request updates it rather than adding a second. The refusal is cleared and the
  date restamped, which means **the admin sees a fresh request with no sign that
  an earlier one was refused.**
- **A refused person may ask a different team, not only the same one.** The
  database otherwise treats moving a membership between teams as something only
  an admin may do; a refused request is exempt, because it never was a
  membership.
- **There is no way to change teams directly.** Leave first, then ask again.
- **Only one membership is possible.** The database refuses a second row, pending
  or approved, so an admin approving a request from someone who already belongs to
  another team is refused and told to remove the other membership first.
- **Two tabs cannot each send a request.** The second one is refused and the user
  is told "You already have a team request. Refresh the page to see it." Until
  `20260827120000_one_membership_per_user.sql`, both requests were stored, and two
  membership rows broke the user's own panel: the read failed from then on and was
  drawn as "no membership". See B-07 in
  [`bug-triage.md`](../bug-triage.md#b-07-a-second-membership-row-permanently-breaks-every-member-ability).
- **Retired teams are offered.** The dropdown is unfiltered, so teams that no
  longer play appear alongside current ones with nothing to tell them apart.
- **The date on the card is the request date, not the approval date**, until the
  membership is approved — at which point it silently becomes the approval date.
- **The panel appears twice in one session.** A user who arrives at
  `/setup-profile` and then goes to `/my-team` sees the same panel again; they are
  the same record and the same controls.

## Open questions and verification

- Resolved 2026-12-12: **a visitor at `/my-team` was told "No Teams
  Available".** The panel is now wrapped in the sign-in prompt, so a visitor sees
  "Sign in to join your team" instead.
- Resolved 2026-12-16: **a failed membership read was drawn as an empty state.**
  The panel now says it could not load and offers **Try again**. A failed team
  list does the same instead of "No teams available".
- **Fixed: a rejected request used to disappear without a word.** Rejecting
  deleted the row, so the panel went back to the dropdown with nothing to say it
  had ever been asked, and a refusal could not be told from a request that was
  never received. See [`bug-triage.md`](../bug-triage.md) B-18.
- **A refusal still leaves no history for the admin.** Asking again clears the
  mark, so a second request looks new. That follows from letting people ask again
  and was accepted deliberately.
- Not confirmed by hand: the exact sentence under the failure toast for each cause
  (it was read from the code, not seen on a screen).
- Not confirmed by hand: how long an approval actually takes to appear in the
  waiting user's browser, and whether returning to the tab is enough.
- Not confirmed by hand: whether teams in the Hidden division really do appear in
  the dropdown against the live database.
- **Two membership rows no longer break the panel.** They cannot be created any
  more, and the membership read now takes one row — approved first, then oldest —
  instead of failing. Fixed under B-07; the question this section used to ask,
  whether it could be recovered from without an admin, was answered "no".
- Not confirmed by hand: what happens to an approved membership when the team is
  hidden or the season rolls over.

Verified against `717rec` commit `ea5c8f4`, except the duplicate-membership
behaviour above, which was changed after that commit — see B-07 in
[`bug-triage.md`](../bug-triage.md#b-07-a-second-membership-row-permanently-breaks-every-member-ability).
The Viewport row was corrected after that commit: the card stacks on a phone, as the code and the [My Team](../teams/my-team.md) document say. This was read from the code, not measured on a phone.
