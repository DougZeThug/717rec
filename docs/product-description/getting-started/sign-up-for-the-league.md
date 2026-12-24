# Sign up for the league

## Summary

`/join` is the league's own sign-up page. A visitor needs no account. The page
gives the season's details, asks one question (**I have a partner** or **I need
a partner**), takes the names and one way to reply, and says what happens next.
It is reached from **Join the League** on the home page and on Insights between
seasons.

What it sends is a **request**. Nothing is confirmed, nothing is paid, and no
team is made in the app. An admin reads the request in the Contact Inbox, under
_League requests_, and answers by hand.

Before December 2026 this page ended on the general contact form.

## The simple case

A navy block says **Join the League**, the date the next season starts, and four
facts: when, where, price and team size. The price is per team, and playing solo is
free to start. Under it, two cards ask how the person
is joining. **I have a partner** is chosen on arrival. **I need a partner** says that
the league looks for a partner, and that the person can play solo until then
(since 2026-12-24).

A team gives a team name, both names, and an email address or phone number. A
solo player gives a name and an email address or phone number. A note is
optional.

They press **Send registration request**. The form is replaced by **Request
received**, the line "This is a request, not a confirmed spot yet: the league
will reply to you.", and three things that were sent: the team, the players and
the email address or phone number. The note is not repeated. **What happens
next**, with one line for a person with no partner, stays on the page before and
after: beside the form on a wide screen,
under it on a phone.

## The details

- **The start date is set by hand, in the code.** After that day the page says
  that the next start date is not set yet, and the date leaves the stamp, the
  steps and the request. The form still works.
- **Team or solo can be chosen by the address**: `/join?solo=true`. Changing the
  choice keeps what was typed.
- **The partner's name can be blank.** The request then says "Partner not named
  yet."
- **The app writes the first line of the message**, for example "Registration
  request: team of two. For the season that starts Jan 7, 2027." The person's
  own words follow after "Note:", up to 1,800 characters.
- **A solo request** carries "Solo player" as the team, so an admin can see it in
  the list.
- **A signed-in member** finds their name, team and email filled in. All three
  can be changed here, because the member may be entering a new team. For a
  signed-in member the server stores the profile's name as the sender; the name
  they typed is still in the players line.
- **Rules run when the button is pressed.** The first field to fix gets the
  focus, and each message is under its field. A team name is needed for a team;
  a name (2 characters or more) and a way to reply are always needed. The way to
  reply must look like an email address or have 7 digits or more.
- **When the send fails**, the fields stay as they were and a red toast says why,
  for example "Not sent: Too many requests. Please try again later." When the
  server gives no reason, it says "Not sent. Please try again."
- **Nothing typed is saved before the send.** A reload, Back, or a link to another
  page empties the form, with no warning.
- **After a send**, focus moves to "Request received", so a screen reader says it.
- The hidden bot field, the limit of five requests in ten minutes, and the inbox
  are the same as for [the contact form](../help/contact-the-league.md).
- Old links to `/contact?type=join_league` open this page.

## Open questions and verification

- "Within 24–48 hours" is the promise the contact form already made. The app does
  not enforce it.
- How the price is paid is not on the page on purpose: the league says it in its
  reply.
- Solo players (Doug, 2026-12-24): the league finds a partner, or the person plays
  solo until then, and it is free to start. The page promises no partner by a date.
  It says "free to start" only: what a solo player pays later is not known, so the
  page does not say it.
- Checked in a real browser with a faked server answer, at 320, 390 and 1280
  pixels, light and dark. Not checked on a real phone or with a screen reader.

Written with the change that made this page, and checked against `717rec` commit
`e909f35`.
