# Submit a score

## Summary

Submitting a score is how somebody tells the league who won a match that has
already been played. It is **a message, not a result**: what it produces is a
_score submission_ — a request holding a name, an optional team, and a free-text
report — that waits for an admin to read it. Nothing about the match itself
changes.

It lives in one dialog, headed **"Report Match Score"**, on the home page. Two
buttons open it: **Report** on the **Pending Scores** card, for everyone, and
**Report final** on a member's own **Score owed** line in
[Your matches](../home/your-next-match.md) (2026-12-24). There is no way
to submit a score from `/schedule`, from a match card, or from a team page.

Two other routes produce a real match result and are not this:
[live scoring](../live-scoring/finish-the-match.md), which writes the result at
the end of the match, and [bulk entry](../admin/enter-scores-in-bulk.md), where an
admin types results straight onto matches. A score submission is the path for
everyone else.

**Anyone can submit, including a visitor with no account and somebody on neither
team.** This is one of only two writes in the app open to a visitor, the other
being [the contact form](../help/contact-the-league.md).

## The simple case

A player opens the home page. Part-way down is a card headed **"Pending Scores"**
with the line "3 matches awaiting score reports". Each row shows the two team
logos and names either side of "vs", the date and time on the right, and a small
outlined **Report** button.

Pressing Report opens a dialog. At the top it repeats the match — both teams, the
date, and the time — so the reporter can check they picked the right one. (Until
2026-12-29 it also printed "Court N". That is the scheduler's count, not the board
the teams played on.) Under that are three fields: **Your Name** (required), **Your Team**
(optional), and **Score Report** (required), a three-line box with the hint
"Include the final score and any relevant details about the match." Nothing is
filled in and nothing is focused.

The reporter types a name and a sentence like "Team Alpha beat Team Beta 2-1.
Great match!" and presses **Submit Report**. The button reads "Checking", then "Sending..."
(2026-12-30), and takes no second press.

The dialog closes and a toast says **"Score sent — Your score report has been
submitted for admin review."** The match stays in the Pending Scores list.
Its row now says "Sent for review" and its button reads **Send correction**, which
opens the same empty dialog to send another report (2026-12-23). That dialog is
headed **"Send a correction"** and says "You already sent a report for this match.
This goes in as a new report. It does not replace the first one." (2026-12-24). The mark means the
report arrived, not that an admin approved it.

## The interaction, event by event

```mermaid
stateDiagram-v2
    [*] --> list : the home page shows the Pending Scores card
    list --> empty_form : press Report on a match
    empty_form --> editing : first keystroke in any field
    empty_form --> empty_form : press Submit Report (validation blocks, nothing sent)
    editing --> editing : press Submit Report (validation blocks, nothing sent)
    editing --> waiting : press Submit Report (valid)
    waiting --> waiting : no signal, or the match is being checked (nothing sent)
    waiting --> editing : an edit, Stop waiting, or a match that takes no report (nothing sent)
    waiting --> list : Cancel or Escape (nothing sent, everything discarded)
    waiting --> submitting : signal, a clear check and the same text
    submitting --> list : the league accepts it (commit, dialog closes, form cleared)
    submitting --> editing : anything goes wrong (dialog stays, fields kept)
    editing --> list : Cancel, Escape, or a press outside (everything discarded)
```

### Arrive

The Pending Scores card appears on the home page **only when there is at least one
match waiting**. If the list could not load, its place says "Pending scores could
not load" with **Try again** instead. What counts as waiting is narrow and worth
stating exactly:

> A match with two teams and a date, **not marked completed**, whose start time
> was **more than sixteen hours ago**.

The list is capped at ten, is re-fetched on every trigger rather than cached, and
is **not scoped to a season**, so a match left incomplete in an old season sits in
it forever. See [`pending-scores.md`](pending-scores.md).

The form's own code is not part of the home
page: it downloads the first time a Report button is touched, focused or pressed.
Until it arrives, a small notice reads "Opening the score form…" (top of a phone,
bottom right of a wider screen). If it cannot download, a card reads "The score
form didn’t load. Check your connection and try again." with **Try again** and
**Close** (2026-12-21); the rest of the home page stays as it was, and the
floating install button steps aside while the card shows. All three fields start empty, **nothing is focused**, and nothing
is prefilled — not even for a signed-in user whose name and team the league
already knows.

While it is open the form does read one thing: whether its match still needs a
report (2026-12-29). See [A result arrives first](#a-result-arrives-first).

**Nothing is recorded by opening the dialog.**

### Leave without changing anything

Nothing happens. No draft is kept. Re-opening the same match gives three empty
fields.

### Begin editing

The first keystroke makes the form dirty. **Nothing visible changes.** There is no
mark, no warning, and no enabling of a disabled button — Submit Report is live from
the moment the dialog opens.

**No validation runs while typing**, until a first failed submit.

### While editing

Pressing **Submit Report** checks both rules at once and, if either fails, shows a
message under the field and sends nothing:

| Field        | Rule                  | Message shown              |
| ------------ | --------------------- | -------------------------- |
| Your Name    | must not be empty     | "Your name is required"    |
| Your Team    | none — it is optional | —                          |
| Score Report | must not be empty     | "Score report is required" |

That is the whole of the browser's validation. **A single character passes.** There
is no check that the report contains a score, names either team, or is even about
this match. Once a field has failed once, it is re-checked as the reporter types
and its message clears when it becomes valid.

### A result arrives first

A result can come from another phone or from the league while the reporter
types. Until 2026-12-29 the form still sent its report, against that result. Now
the form reads its match when it opens, while it is open, and once more after
**Submit Report** is pressed. It sends only when the match is the same, has no
result, and the reporter may still report it. Otherwise nothing is sent, the typed
text stays, **Submit Report** goes away, **Cancel** reads **Close**, and the form says why:

| What happened                                                | What the form says (each ends "Your report was not sent.")                                            | Where to go                                               |
| ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| Live scoring has a result that waits for the league          | "Live scoring already has a result for this match. It waits for the league to confirm it."            | **View games**, only for a reader who may score the match |
| The league recorded the result                               | "This match has an official result now."                                                              | **See the result**                                        |
| The match is gone, or has other teams                        | "This match changed on the schedule. Check it before you report a score."                             | **See the schedule**                                      |
| The match moved to a date still to come (2026-12-30)         | "This match changed on the schedule. Check it before you report a score."                             | **See the schedule**                                      |
| The reporter opened it from their own card and left the team | "You can’t report for this team any more. Anyone can still send a score from Pending Scores on Home." | none                                                      |
| This reporter already sent a report                          | "You already sent a report for this match."                                                           | **Send it as a correction**                               |

A draft never turns into a correction by itself. A report the reporter chose to
send as a correction still goes out while the first report or a live result waits
for the league. If the check fails or takes more than 5 seconds, the form says "We
couldn’t check this match for a result. Your report was not sent. Check your
connection and press Submit Report again."

When an earlier press got no answer, the report may have arrived. Then these words end
"We couldn’t confirm that your report arrived." instead (2026-12-30).

The form also stays open, with its text, when its match leaves the list behind it.

The form also has words for a postponed and a canceled match, but no match can
be either yet: the matches table has no status column. A match is postponed by a new
date, and canceled by its removal.

**The league checks too** (2026-12-30, once the updated server function is
deployed). It refuses a report for a match that has an official result or a date
still to come. The retry of a report that already arrived is still a success. The
form then reads the match again and shows the reason above. A result saved in the
instant between the league's own check and its save can still meet a report. The report
then waits for an admin, as every report does.

### Submit

A press goes through up to three steps. The line under the Score Report box says
which one, and a screen reader speaks it (2026-12-30):

| Step                 | The line says                                                         | Buttons                                |
| -------------------- | --------------------------------------------------------------------- | -------------------------------------- |
| No signal            | "Offline. Report not sent. It goes once when your signal is back."    | **Stop waiting**, "Waiting for signal" |
| The match is checked | "Checking this match. Report not sent yet."                           | **Stop waiting**, "Checking"           |
| It is on its way     | "Sending your report." The fields are locked, and nothing can stop it | Cancel is off, "Sending..."            |

**What the reporter sees is what the league gets.** Any edit in the first two steps
drops that press: "You changed the report, so it was not sent. Press Submit Report to
send it." **Stop waiting** drops it too: "Stopped. Report not sent. Your text is still
here." So do Cancel, Escape, a press outside, a swipe down, and a sign-in or sign-out. A
dropped press never goes out later. Until 2026-12-30 the fields stayed open while a
report waited, and the league got the old text. A fast second press sends nothing.

What is sent is one request to a league server function carrying the match id, the
name, the team, the message, and an id the app makes for the report (2026-12-22).
A second tap after a failure sends the same id. It does not write to the database directly.

The league then does four things the reporter never sees:

> **Technical note:** it refuses more than **thirty reports in ten minutes** from one
> address; it trims and caps the name and team at 120 characters and the message at
> 2000; if the request carries a signed-in session it **replaces the typed name and
> team with the profile's name and the approved membership's team**, and marks the
> report verified; and if it already has this report it answers "success" and
> stores nothing. It knows a report in two ways: the same report id with the same
> typed text (this works even after an admin approved or rejected the first
> copy), or an identical report for the match that is still pending. The row's own
> id is made from the report id and the typed text, so the database itself refuses
> a second copy. The report id is new in the 2026-12-22 change, and it works only
> once the updated server function is deployed.

On success the fields are cleared, the dialog closes, and one toast says "Score
sent". The reporter cannot get back to what they wrote and there is no copy
of it anywhere they can reach.

On failure nothing is cleared. **The dialog stays open**, every field keeps its
text, the buttons come back, and one red toast appears. When the league refuses the
report, the title is **"Couldn't submit score"** and the text gives the league's
reason, such as "Failed to submit score: Too many requests. Please try again
later." or "Match not found". When no readable answer comes back, it says **"We
couldn’t confirm your report arrived"** instead.

## Modifiers

| Modifier                                           | Set at arrival                                                                                                                                                                                              | Changed while editing                                                                                                                                                                                                                                                                                          |
| -------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The user's role (visitor, player, admin)           | No effect on what is drawn. All three see the same card, the same button, and the same three empty fields, and all three may submit.                                                                        | **Effect at submit time, invisibly.** A signed-in reporter's typed name and team are thrown away and replaced with their profile name and approved team, and the report is stamped as verified. A visitor's typed name and team are used as typed and the report is unverified. Nothing in the dialog says so. |
| The record's state                                 | Only matches that are not completed and are more than sixteen hours old are offered at all. One the reader already reported reads "Sent for review" with a Send correction button.                          | A match completed by somebody else mid-typing takes no new report ([A result arrives first](#a-result-arrives-first)).                                                                                                                                                                                         |
| The season's state (active, archived, playoffs on) | No effect. The list is not season-scoped, so matches from any season can appear and be reported.                                                                                                            | No effect.                                                                                                                                                                                                                                                                                                     |
| Viewport                                           | On a wide screen the dialog is a centred panel about 28 rem across. On a narrow screen it is a **bottom drawer** that slides up. The card's rows stack the team names above the date and the Report button. | No effect beyond re-flowing on rotation.                                                                                                                                                                                                                                                                       |
| Keys the form honours                              | Tab moves through Your Name, Your Team, Score Report, Cancel, Submit Report. Focus is trapped inside the dialog.                                                                                            | Enter in either single-line field submits. Enter in the Score Report box adds a newline. Escape closes the dialog and discards everything.                                                                                                                                                                     |

## Cancel and interrupt

| Event                                                       | Before the first edit                                                                                                                                                                                  | While editing or submitting                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ----------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Escape, or a Cancel button                                  | Closes the dialog. Nothing was typed, so nothing is lost.                                                                                                                                              | **Discards everything typed with no confirmation.** While a report waits for a signal or a check, they also drop it: nothing goes out later. While a request is in flight, they do nothing, so a failed report is never lost.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| In-app navigation away, or switching tab within the page    | Nothing is lost.                                                                                                                                                                                       | **Everything typed is lost, with no warning.** There is no unsaved-changes guard. A request already sent still reaches the league; the reporter sees the toast but not the dialog closing.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| Browser back or forward                                     | Returns to the previous page. Nothing is recorded.                                                                                                                                                     | Same as navigating away, and the dialog cannot prevent it. Coming forward again gives the home page with the dialog closed.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Reload, or the tab closed                                   | Gives a fresh home page.                                                                                                                                                                               | **Everything typed is lost.** A request already sent still lands with the league; one not yet sent is gone. After a reload the match is still in the list either way. A signed-in reporter sees "Sent for review" on it if the report arrived; for a visitor nothing distinguishes the two.                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| Network lost mid-request                                    | Cannot happen; no request is in flight.                                                                                                                                                                | No answer comes back. The dialog stays open, the fields keep their text, and a red toast reads "We couldn’t confirm your report arrived" with "Check your connection and tap Submit Report again. Sending the same report twice keeps one copy." (2026-12-21). The report may already be saved. A second tap sends the same report id, so the league keeps one copy, even if an admin has reviewed the first one by then (2026-12-22). One rare exception: when this report was itself a copy of a pending one sent under another id, the league stored nothing for it, so a retry after an admin reviewed that other one is saved as new. After a page reload the id is gone, and only an identical report that is still pending is recognised. |
| The request fails or times out                              | Cannot happen.                                                                                                                                                                                         | The fields are kept and the generic red toast appears. The reporter decides whether to retry. A retry with the **same text** cannot produce two reports, reviewed or not. A retry with a different message or name is a new report: if the first one was saved, the league has two. A signed-in reporter's name comes from their profile, so a changed name alone is no change. When only Your Team changed and the first report is still pending, the league answers "success" and keeps the first team.                                                                                                                                                                                                                                        |
| The session expires                                         | No effect. The dialog needs no session and works signed out.                                                                                                                                           | The report still sends, but as an **unverified** one under the typed name, because the league only upgrades a report it can attach to a live session. Nothing tells the reporter this happened.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| The same record changed in another tab, or by another user  | No effect. There is no shared draft.                                                                                                                                                                   | The dialog says that a result arrived and sends nothing ([A result arrives first](#a-result-arrives-first)). The Pending Scores list behind it does not update, so a match completed by somebody else stays in the list until the home page re-fetches.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| Browser autofill or a password manager writes into the form | Your Name may be filled from saved contact details. Your Team and Score Report are never autofilled. The form does not become dirty in any way the reporter can see and validation still does not run. | Same. There is no hidden trap field in this dialog, so an autofill tool cannot cause a silent discard here.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| The window loses focus                                      | Nothing.                                                                                                                                                                                               | Nothing. Nothing re-fetches, nothing revalidates, and a request in flight continues.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |

After any interrupt the reporter is left wherever it took them. The only state
that survives is what already reached the league. The row shows "Sent for review".
After a reload it still does for a signed-in reporter while the report waits for
review; a visitor sees nothing any more.

## Interactions with other systems

**Permissions and roles.** None in front of the write. Anyone who can see the card
can report any match on it, for any team; the league's rate limit and its identity
check on signed-in reporters are the only controls. See
[`cross-cutting/permissions.md`](../cross-cutting/permissions.md).

**Season scoping.** None. The list that feeds this dialog is built from every
incomplete match in the database, not from the active season.

**Validation and error display.** Two emptiness rules, checked on submit and then
per field. Everything the league refuses becomes the one generic toast; no server
reason is ever shown under a field.

**Unsaved changes.** Not handled. No guard, no prompt, no draft.

**Optimistic updates and rollback.** None. The dialog waits for the league before
closing.

**Realtime.** None in the list: it has no subscription and does not change when
somebody else reports a match. The open form checks its own match again by itself.

**Offline.** A tap while the phone is offline does not fail: the form says that the
report was not sent, and when the connection is back it checks the match again and
then sends the report, one copy, unless the reporter changed or stopped it. A
connection lost during the check starts the wait again (browser test
`e2e/score-report-reliability.spec.ts`, 2026-12-30). A
connection lost while the request is out gives the "We couldn’t confirm your
report arrived" toast above; tapping Submit Report again stores one copy, not
two, even if an admin has reviewed the first. Nothing survives a reload. See
[`foundations/saving-and-freshness.md`](../foundations/saving-and-freshness.md).

**Toasts and notifications.** At most one toast per attempt: a plain one on
success, a red one on failure. A match shows one status at a time (2026-12-21):
an answer to a later tap removes that match's earlier red toast at once, so
"Score sent" never sits next to "We couldn’t confirm your report arrived". A
late failure from an older tap shows nothing once a newer tap for that match has
been sent, and a late success from an older tap leaves the newer tap's warning
in place. Nobody is notified that a report arrived — not the admin, not the
other team.

**URL state.** None. The dialog is not a route, so a part-filled report cannot be
linked to and a reload closes it.

**On a phone.** The dialog becomes a bottom drawer. The two team names stand beside
each other, or one under the other when the drawer is narrow for its text (a small
phone with 200% text; since 2026-12-30). A name breaks between words, and only a word
wider than the drawer breaks inside. The Score Report box is three
rows tall. The card's rows stack, putting the Report button under the team names.

**Accessibility.** Every field has a real label and required fields are marked with
a red asterisk as well as the word "required" in their error message. Errors are
tied to their fields. The dialog is properly modal and traps focus. However it
closes (sent, Cancel, Esc, a swipe), focus goes back to the button that opened it, unless the reader has already moved to another control. The move
does not announce that the report was sent; the toast carries that.

**Side effects the user can notice.** A stored report waiting in the league's
review list, and nothing else. No email is sent, no notification is raised, and
the match itself is not marked. Only the reporter sees "Sent for
review" beside it.

## Edge cases

- **The match stays in the Pending Scores list after being reported.** The list is
  built from matches without a result, and a report does not give a match a result.
  The same match can be reported by five different people. Each of them sees "Sent
  for review" for their own report only.
- **A signed-in reporter's typed name and team are silently overwritten.** Typing
  "Dave from Alpha" and submitting stores whatever the profile says. If the profile
  has no name, the username is used; if there is no approved membership, no team is
  stored at all — including the one that was typed.
- **Two people with different names who report the same match in byte-identical
  wording produce two reports.** The league looks at the match, the message and the
  name it stores: the profile name for a signed-in reporter, the typed name for a
  visitor. The same stored name with the same words counts as a copy, so two people
  who share a name produce one report.
- **A retry after a page reload can make a second copy**, but only if an admin has
  already reviewed the first one. The reload drops the report's id, so the league
  can only recognise an identical report that is still pending.
- **The 31st report in ten minutes from one address is refused**, as is a message
  over 2000 characters. The toast gives the reason for the first ("Too many
  requests. Please try again later."); for the second it does not mention length,
  and nothing in the dialog counts characters.
- **A result that lands in the moment between the last check and the send** still gets
  a report beside it. In every other case the form sends nothing
  ([A result arrives first](#a-result-arrives-first)).
- **The dialog cannot be dismissed while the request is in flight.** Cancel, Escape
  and a press outside do nothing until the answer comes.
- **"Your Team" is free text**, not a choice between the two teams playing, so a
  report can name a team that is not in the match.

## Open questions and verification

- **Partly fixed (2026-12-23): a sent report is acknowledged beside its match.**
  The row says "Sent for review" and its button reads "Send correction". Since
  2026-12-24 a signed-in reporter sees that after a reload too, while the report
  waits for review. The reporter still has no record of what they sent, and the
  other team is never told.
- **Fixed: the allowed-origins list did not include the app's own dev server.**
  The function accepted `717rec.app`, the Lovable preview addresses,
  `localhost:3000`, and `localhost:5173`, but the dev server runs on
  `localhost:8080`. Submitting a score therefore failed for anyone running the
  app locally, exactly as [the contact form](../help/contact-the-league.md) did.
  `localhost:8080` is now on the list. See [`bug-triage.md`](../bug-triage.md)
  B-15.
- **The two de-duplication rules disagree.** The function looks for an identical
  pending report from the **same name**; the database's unique index ignores the
  name. A second reporter with identical wording passes the first check, is refused
  by the second, and is told it worked. **May be worth treating as a bug rather
  than documenting.**
- **The generic failure toast advises a retry in cases where a retry cannot work**,
  the same defect the contact form has and for the same reason: the server sends a
  specific message and the app discards it.
- The dialog's own tests assume the submit path can report failure by returning
  false. It cannot — the hook always reports success or throws.
- Not confirmed by hand: whether the sixteen-hour rule uses the league's own
  timezone as intended. Both sides of the comparison are converted the same way,
  which makes the conversion have no effect.
- Assumption: free text rather than two number boxes is deliberate, so a reporter
  can explain an unusual match rather than only record it.

Verified against `717rec` commit `ea5c8f4`.
