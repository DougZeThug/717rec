# My team

## Summary

`/my-team` is the page a player joins a team from, waits for approval on, leaves
from, and — once approved — renames their team from. It is the only place in the
app where an ordinary player can change anything about a team.

It is also the hardest page in the app to reach. There is one link to it
anywhere, it is labelled **Join a Team**, and it is only drawn for a user who is
_not_ on a team. A player who already has a membership has no link to this page
at all: the same menu entry becomes **My Team** and points at the team's public
page instead. To get back here they must type the address or use a bookmark.

The route has **no guard**. A visitor who reaches it gets a page, not a redirect:
the page asks them to sign in.

## The simple case

A signed-in player with no team opens `/my-team` from the user menu. The page
reads **My Team**, then a section headed **Team Membership** explaining that admin
approval is required.

Below it, one dropdown listing every team by name with its logo, and a button
reading **Request to Join Team**. The player picks a team and presses it. A toast
says "Request sent — Your request to join the team has been submitted
for admin approval", and the dropdown is replaced by a yellow card showing the
team, a **Pending Approval** badge, and the date they asked.

Some time later an admin approves it. The next time the player opens the page the
card is green, says **Approved** with a date, and adds the line "You can edit
team details". A second card appears below it, **Team Management**, with the
team's logo and an **Edit Team Details** button.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> signed_out : nobody signed in
    [*] --> no_team : signed in, no membership
    no_team --> waiting : pick a team, press Request to Join Team
    waiting --> approved : an admin approves it, on the next refetch
    waiting --> no_team : press Leave Team
    approved --> no_team : press Leave Team
    approved --> editing : press Edit Team Details
    editing --> approved : press Save Changes, or Cancel
```

### Arrive

**Signed out**, the page still renders. The heading is drawn, and in place of
the Team Membership section a plain note reads "Sign in to join your team" with a
**Sign in / Sign up** button. Like the other empty notes on the paper pages, it
has no grey fill and no frame. The button opens `/auth`, passing `/my-team` as
the page to return to. While the app is still checking the session, the note
reads "Checking authentication..." for up to one second.

**Signed in**, the membership is fetched and a spinner sits in the middle of the
section until it answers. Then one of three things is drawn:

| State                | What the page shows                                                                                                                                   |
| -------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| No membership        | A dropdown of every team, a **Request to Join Team** button, and "Your request will be reviewed by an admin before approval"                          |
| Waiting for approval | A yellow card: team logo, team name, a **Pending Approval** badge, "Requested _date_", and a **Leave Team** button                                    |
| Approved             | A green card: the same, but an **Approved** badge, "Approved _date_", the line "You can edit team details", and below it the **Team Management** card |

Nothing is focused and the dropdown starts unset. The team list is every team the
league has, ordered by name — it is not filtered by season and it is **not
filtered for hidden teams**.

### Leave without changing anything

Nothing is recorded. A team chosen in the dropdown but not submitted is
forgotten. A part-typed team name in the edit form is forgotten.

### Begin editing

There are two separate edits on this page.

**Choosing a team** makes the **Request to Join Team** button live. Until a team
is chosen the button is dead. Nothing else changes and nothing is validated.

**Pressing Edit Team Details** in the Team Management card swaps the card for a
form and fills it from the team as it stands: **Team Name** and **Team Image
URL**. That is the moment the form becomes dirty. Nothing marks it as dirty and
there is no warning about leaving.

### While editing

In the join dropdown, nothing happens until the button is pressed.

In the edit form, typing a picture address shows a **Preview** underneath —
the picture as it will look, beside the name as typed. A bad address shows the
fallback the app uses everywhere for a missing logo, so there is no way to tell
a wrong address from a slow one.

The only rule enforced is that **Save Changes is dead while the name is blank**.
Nothing checks the length of the name, whether another team already has it, or
whether the picture address is an address at all.

The address bar never changes. `/my-team` is `/my-team` throughout.

### Submit

**Request to Join Team** sends one request and disables the button, which reads
"Submitting Request..." while it is in flight. On success a toast confirms it,
the dropdown clears, and the membership is re-read so the yellow waiting card
appears. On failure a red toast carries the reason through.

**Save Changes** sends the new name and picture and disables the button, which
reads "Saving...". On success a toast says "Team updated — Team details have been
successfully updated", the form closes back to the card, and the team lists and
the team's own page are marked stale so they show the new name next time they are
looked at. On failure a red toast headed "Couldn't update team" gives the reason
when the app knows it. For a plain database failure it reads "Failed to update
team details. Please try again." The form stays open with everything typed. If
the member can no longer edit the team (for example, an admin removed their
approval), the save does not succeed, and the red message says nothing was saved
and asks them to refresh the page.

**Leave Team** asks first. A dialog reads "Leave team? — Are you sure you want to
leave _team_? You will lose your association with this team and any editing
privileges." with **Cancel** and **Leave Team**. Confirming deletes the
membership outright — not a request, not a withdrawal, a deletion — and a toast
says "You left the team". The page returns to the join dropdown.

## Modifiers

| Modifier             | Set at arrival                                                                                                                                                                                                                                                                                                              | Changed while editing                                                                                                                 |
| -------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------- |
| The user's role      | A visitor gets the sign-in box. A player gets one of the three states above. **An admin gets exactly the same page as a player** — being an admin gives no extra power here, and an admin with no membership is offered the same join dropdown.                                                                             | Signing out in another tab collapses the page to the visitor state under the cursor.                                                  |
| The record's state   | Whether a membership exists, and whether it is approved, decides the whole page. An unapproved membership grants nothing except the sight of the waiting card.                                                                                                                                                              | An approval granted elsewhere does not reach an open page. The user keeps seeing the yellow card until a refetch, up to five minutes. |
| The season's state   | No effect. Memberships are not season-scoped, and neither is the team list offered.                                                                                                                                                                                                                                         | No effect.                                                                                                                            |
| Viewport             | The page is a single narrow column at every width. On a phone the membership card stacks: the team block first, the **Leave Team** button under it on the left. From 640 px up the two sit on one row with the button on the right. A long team name is cut with an ellipsis rather than pushing the button off the screen. | Re-flows on rotation.                                                                                                                 |
| Keys the app honours | Tab reaches the dropdown, then the button; or the Edit button, then the two fields, then Save and Cancel.                                                                                                                                                                                                                   | Enter opens the dropdown or presses the focused button. Escape closes the dropdown or the Leave Team dialog.                          |

## Cancel and interrupt

| Event                                                       | Before the first edit                                                                                                                                                                                                                             | While editing or submitting                                                                                                                                                                                                  |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Escape, or a Cancel button                                  | No effect.                                                                                                                                                                                                                                        | Escape closes the team dropdown or the Leave Team dialog. **Cancel** in the edit form closes it and discards what was typed with no confirmation. Neither aborts a request already sent.                                     |
| In-app navigation away, or switching tab within the page    | Nothing is lost.                                                                                                                                                                                                                                  | **Everything typed is lost, with no warning.** A save already sent still lands, and the team really is renamed — the user just never sees the toast.                                                                         |
| Browser back or forward                                     | Returns to the previous page.                                                                                                                                                                                                                     | Same as navigating away, and the app cannot prevent it. Coming forward again gives the card, not the form.                                                                                                                   |
| Reload, or the tab closed                                   | The page rebuilds from the membership.                                                                                                                                                                                                            | Anything typed is lost. A save already sent still lands.                                                                                                                                                                     |
| Network lost mid-request                                    | The membership does not load. For a signed-in user the section shows the spinner, then "Your team membership could not load" with a **Try again** button. A failed team list says "The team list could not load" instead of "No teams available". | The write fails and a red toast carries the reason. Nothing is queued.                                                                                                                                                       |
| The request fails or times out                              | The read is retried once, then as above.                                                                                                                                                                                                          | The form keeps everything typed and reports the failure. The join button comes back to life.                                                                                                                                 |
| The session expires                                         | The app clears the user, so the section is replaced by "Sign in to join your team" with a **Sign in / Sign up** button. A "You were signed out" toast says why.                                                                                   | The write fails and reports it. The page still looks signed in until something re-reads the session.                                                                                                                         |
| The same record changed in another tab, or by another user  | No realtime. An admin approving, rejecting, or removing the membership does not reach an open page.                                                                                                                                               | Same. Two tabs can each rename the team, and the last write wins with nothing to say it happened.                                                                                                                            |
| Browser autofill or a password manager writes into the form | The team dropdown cannot be autofilled.                                                                                                                                                                                                           | The Team Name and Team Image URL fields are ordinary text inputs and could be filled by an aggressive form filler. Nothing would mark the form dirty differently, and nothing validates it.                                  |
| The window loses focus                                      | Nothing.                                                                                                                                                                                                                                          | **Returning refetches the membership if it is over five minutes old.** An approval granted while the user was away can turn the yellow card green mid-edit, and the Team Management card can appear underneath an open form. |

After an interrupt whatever reached the database is what happened. Nothing is
restored and nothing is confirmed.

## Interactions with other systems

**Permissions and roles.** An approved membership is what unlocks the Team
Management card. The rule is mirrored in the browser and enforced in the
database independently; see
[`foundations/accounts-and-roles.md`](../foundations/accounts-and-roles.md).

**Season scoping.** None. Memberships and the team list are not scoped to a
season.

**Validation and error display.** One rule, in the browser: a team name may not
be blank. Everything else is left to the database, and its refusals arrive as
toasts with the reason passed through.

**Unsaved changes.** Not handled. No guard, no prompt, no draft.

**Optimistic updates and rollback.** None. Both writes disable their button and
wait.

**Realtime.** None. This matters more here than on most pages, because the thing
the user is waiting for — approval — is done by somebody else and never arrives
on its own.

**Offline.** Reads fail and the section says "Your team membership could not
load" with **Try again**.
Writes fail and are lost.

**Toasts and notifications.** Every action on this page produces exactly one
toast. Approval itself produces none: nobody tells the player they were
approved. See
[`foundations/messages-to-the-user.md`](../foundations/messages-to-the-user.md).

**URL state.** None. `/my-team` carries nothing.

**On a phone.** One narrow column throughout. The membership card stacks: the
team block first, the Leave Team button under it on the left; from 640 pixels
the two share a row, and a long team name is cut with an ellipsis. In Team
Management the logo, the team name and the team ID share a row on a wide
screen. On a phone (320 and 390 pixels) the name and the team ID drop under the
logo, because they would have less than 160 pixels beside it, and use the card's
full width: a long name takes at most 2 lines (since 2026-11-10; at 390 pixels it
took 4 lines in a 140-pixel column). The long team ID breaks. In the edit form,
the Team Image URL field opens the phone's web-address keyboard, and at 320 pixels
Cancel drops under Save Changes (since 2026-11-10; it ran 18 pixels past the
row).

**Accessibility.** Both fields in the edit form have real labels. The Approved
and Pending Approval badges are white text on a dark green and a dark amber in
every theme, and "You can edit team details" is a darker green in the light
theme (since 2026-11-10). Before, the Approved badge was about 3.1:1 in light and
dark, the Pending badge 2.8:1 in dark and the note 3.1:1 in light; now each is
4.5:1 or better in light and dark. The three
membership states replace one another with no announcement, so a screen reader
user is not told that a request was accepted or that the page changed shape. The
Leave Team dialog traps focus correctly.

**Side effects the user can notice.** Requesting to join puts an entry in the
admin's request list; see
[`admin/handle-requests.md`](../admin/handle-requests.md). Renaming the team
changes its name everywhere in the app, including its address — see
[`team-details.md`](team-details.md) for what that breaks.

## Edge cases

- **The join dropdown offers hidden teams.** Every other list in the app removes
  them; this one does not, so a player can request to join a team that is no
  longer playing.
- **The join dropdown is not filtered by season either.** Every team the league
  has ever had is offered.
- **There is no way to switch teams.** The dropdown is drawn only when there is
  no membership, or when one was refused, so a player who wants to move must
  press Leave Team first, losing the membership outright, and then ask to join
  the new one. The app used to carry a "change teams" message that nothing could
  reach; it has been removed.
- **Leaving is instant and unconditional.** It deletes the membership; it does
  not ask an admin. Rejoining means asking again and waiting again.
- **Renaming the team is instant and unconditional too.** The card says as much:
  "Changes will be applied immediately."
- **The team's id is printed on the page** under its name, in the Team Management
  card.
- **A blank picture address clears the team's picture.** Emptying the field and
  saving removes the logo everywhere.
- **Nothing warns that the name is already taken.** Two teams may end up with the
  same name, which makes both unreachable by their address; see
  [`team-details.md`](team-details.md).
- **The Cancel button empties the form rather than restoring it**, which is
  invisible because the form is closed at the same moment, and the form is
  refilled from the team the next time it is opened.

## Open questions and verification

- Resolved: **`/my-team` was unreachable once a player was on a team.** The user
  menu sent a member to their team's public page, which has no Leave Team and no
  edit control, so both were hidden from exactly the people entitled to them. It
  was treated as a bug
  ([B-21](../bug-triage.md#b-21-eight-controls-do-nothing-when-pressed)). The
  menu item now always points at `/my-team`; only its label changes, between
  "My Team" and "Join a Team".
- Resolved: **a signed-out visitor was told there were no teams.** The page had
  no signed-out state of its own, so it fell through to "No Teams Available". It
  now shows "Sign in to join your team" with a sign-in button.
- Resolved 2026-12-16: **a failed membership read looked the same as having no
  teams to join.** It now says "Your team membership could not load" with **Try
  again**, and a failed team list says "The team list could not load". No toast.
- **A user can no longer have more than one membership row.** The old read did
  fail rather than choose, and the page did fall through to "No Teams Available",
  which is why the only control it offered inserted yet another row. The read now
  takes one row — approved first, then oldest — and the database refuses a second.
  Fixed under B-07 in
  [`bug-triage.md`](../bug-triage.md#b-07-a-second-membership-row-permanently-breaks-every-member-ability).
- Not confirmed by hand: whether the database allows an ordinary approved member
  to rename any team or only their own. The browser only ever offers their own.
- Not confirmed by hand: whether renaming a team while a match is in progress
  affects anything showing that team's name.
- The page's own test replaces the entire page with a stub, so every state above
  is read from the components rather than from a passing test.
- Assumption: "Admin approval is required" applies to every join, including the
  first player on a brand-new team. Nothing in the code makes an exception.

Verified against `717rec` commit `ea5c8f4`, except the duplicate-membership
behaviour above, which was changed after that commit — see B-07 in
[`bug-triage.md`](../bug-triage.md#b-07-a-second-membership-row-permanently-breaks-every-member-ability).
The phone paragraph above was corrected after that commit: the membership card stacks on a phone (the Viewport row already said so), and the Team Management row wraps (commit `dcd0693`). The wrap was measured in a real browser against fake data at 320, 360 and 390 pixels, not on a real phone.
