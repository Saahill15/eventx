# Organiser tools: how they work

This is the working logic for committees. It matches what the backend does today.

## 1. From the first meeting to an organiser account

1. HiveOut meets the college in person. An admin adds (or edits) the college and fills in its **partnership record**, visible only to admins: status (`prospect` or `partner`), faculty coordinator name, phone and email, the date of the meeting, notes, and the college's email domains.
2. Only **partner** colleges can have fests.
3. An admin makes a member an **organiser** from the admin panel (People) and picks the college or colleges they may list fests for. There is no "request organiser access". Demoting someone clears their colleges, and an organiser who owns a fest must hand it over first.

### The first sign-in: a short tour

When an admin makes someone an organiser, their next page load shows "You are now an organiser" with two choices: **Take a 1-minute tour** or **Skip the tour**. The tour dims the page and lights up the Fests list, the + that starts a fest, and the account menu, then explains the four steps to going live; its last step has a "Create my first fest" button. It can be skipped at any point (the Skip button is always on screen, and Esc skips) and taken again from the account menu ("Take the tour again"). The first time an organiser opens one of their fests, a second short tour walks through that page's tabs; it runs once per browser and can be replayed with "Take a tour of this page".

### The dashboard home

The page an organiser lands on is a working page, not a set of totals. It is built from one call (`GET /api/dashboard`) and shows, across all the fests the person is on:

- **Needs you:** the things waiting on them, most urgent first, each one click from where it gets done. Changes asked for (or a refusal) by HiveOut with its note; an approved fest waiting to go live; registrations to approve; an event starting within two weeks whose registration is not open yet or was closed by hand (one that closed itself at its deadline is not flagged); and their own overdue tasks. Volunteers only see their own overdue tasks.
- **Your fests:** one card each, with the banner, status, the person's role, the dates and number of days. A fest that is not live yet shows setup progress ("4 of 7 done") and the next step; a live one shows events, registered, to approve and entry passes. Those numbers are only for the director and core team.
- **Next two weeks:** events (every day of a multi-day event, "day 2 of 3") and meetings together, grouped by day. The core team sees all meetings; others only those they are invited to.
- **Your tasks:** what is assigned to them and not done, soonest first, overdue ones marked.

## 2. Listing a fest

Starting a fest needs only a **name**. The college is chosen for you when the organiser has just one, and the web address is built from the name (it can be edited, and cannot change afterwards). **Dates are optional** at this point, since many colleges have not fixed them. Pick the first and last day and the page says "Your fest runs for 3 days" on the spot: **nobody types in the number of days**, it is worked out from the two dates (at most 15 days) and shown, read-only, in Fest details and on the Overview. The fest begins as a **draft**, visible only to the committee, and the person who started it becomes the **director** (owner). The committee contact starts as the director's own name and email, so they only need to add a phone number.

After creating it, the director lands on a **"Get your fest ready" checklist** with a progress bar: dates, banner, description, campus address, contact, first event, and an optional step to invite the committee. Each step has a button that opens the right tab, and everything saves as they go.

To submit it for review these must all be filled in:

| Detail | Notes |
|---|---|
| Name, description | The tagline is optional |
| Start and end date | End cannot be before start. Not final yet? See **Dates coming soon** below |
| Campus address | The map link is optional: a Google Maps link is built from the address when none is given |
| Banner image | Uploaded (JPEG, PNG or WebP up to 3 MB) or a link |
| Committee contact name, email, phone | Private: only the committee and admins see them |
| At least one event | Each with the event details below, dated inside the fest's start and end dates (not needed while dates are coming soon) |

Optional: logo, Instagram and website links, faculty coordinator for this fest (otherwise the college's coordinator on file), and **extra sections** (up to 10 blocks of title plus text, such as Rules, Prizes, Accommodation).

### Dates coming soon

If the committee has not fixed its dates, it can choose **"Not final yet"** on the checklist, or tick "The dates are not final yet" under Fest details. The fest then needs **no dates and no events** to be sent for review, and once live it is listed as **"Dates coming soon"** on its page, its card and its share image. Entry passes still work.

Events need dates, so a fest in this state cannot take events (or a CSV import) until its dates are set. Setting dates switches it off again. A fest that already has events cannot be switched to "dates coming soon".

Submitting lists anything still missing. While a fest is **in review** it is frozen so the admin reviews exactly what was submitted; the organiser can **withdraw** it to edit.

## 3. Review

The admin sees the fest, its events, the organisers, and the college's partnership record side by side, and can:

- **Approve**: the director can now make the fest live. A note is optional.
- **Request changes**: sends it back. The admin can **flag specific parts** of the fest (name, tagline, description, dates, banner, campus address, links, contact, events) with a short note on each, and/or write a general note. The organiser sees a feedback card on the Overview with a "Fix this" button for each flagged part, the note appears on the matching checklist step and on the matching box under Fest details, and the flags clear when the fest is submitted again.
- **Reject**: sends it back with a reason, and optionally flagged fields. The organiser may fix and submit again.

A fest can only go **live** once approved, and the director (or an admin) switches it live or offline.

## 4. After approval

- Dates, descriptions, banner, links and extra sections can be changed freely, even while live.
- Changing the fest's **name or college** sends it back to review and takes it offline until approved again.
- The team: the director and core members add people by email as core or volunteer. Volunteers can work the gate but cannot manage anything.
- Events can be added, edited and removed at any time with no further review.
- The public fest page shows the **programme day by day**: a chip for each day plus "All days", every day of the fest numbered from the first (even an empty one, which says nothing is scheduled yet), and within a day the events grouped into morning, afternoon and evening. An event that runs for several days appears on each of them, marked "Day 2 of 3". Sponsors have their own section below it.

## 5. Events

The event form asks in this order:

1. **What is it?** A template (optional), title, category, description.
2. **When?** The fest's days are listed ("Day 1 · Thu, 10 Dec"). Pick the day it starts and **how many days it runs** (up to the end of the fest), then its daily start and end time. An event over several days repeats at the same times each day, and shows on each of those days in the schedule ("day 2 of 3"). Without fest dates the form says to set them first.
3. **Where?** The venue; a clash warning appears if another event has the same venue at the same time on any of its days.
4. **How do people take part?** *Just turn up* (no registration) or *Register first*. If they register: *solo* or *team* (with the smallest and largest team), a seat limit (teams or people), when registration opens (*Open now*, *On a date*, or *Not decided yet*; see below), when it closes (optional; it cannot be after the event's last day, and people cannot register after it), and whether it is confirmed instantly or the committee approves each one. Also who can take part (anyone, or verified students only) and the entry fee (free, or paid with an optional student price).
5. **Who runs it?** A coordinator's name and phone, shown on the event page.
6. **Rules, prizes and a picture.** Extra sections and a cover image.
7. **Questions** for people who register, when registration is on.

At review, a multi-day event must fit inside the fest's dates. Its details can be changed later; registration settings lock once people have registered.

**Templates and defaults.** A new event can start from a template (Competition, Team competition, Workshop, Talk or panel, Concert or show, Exhibition or stalls). A template visibly sets how people join (register or just turn up), solo or team and the team size, the seat limit, the category, the usual start and end time, and adds empty headings for the extra information (for example Rules, Prizes and Judging), and the form says what it set. The committee writes the title and details and can change anything. A new event starts on the day of the last one added (or the fest's first day), the end time follows the start time until it is typed by hand, and venues already used in the fest are suggested. **Duplicate** copies an existing event, with its questions, into a new one.

Removing an event: with nobody registered it is **deleted**. With registrations the delete is refused; **cancel** it instead. Cancelling keeps it listed as cancelled, closes registration, and posts an announcement emailed to everyone registered.

Once people have registered, registration settings (required, paid, students only, student price) are locked.

### When registration opens

Every event that needs registration has three ways to start:

- **Open now**: students can register straight away.
- **On a date**: it opens by itself on the day you pick (never after it closes, or after the event's last day). Until then the public sees "Registration opens on 27 November 2026".
- **Not decided yet**: the public sees "Registration is not open yet". Nobody can register until you open it.

On the Events tab each event shows its state, with **Open registrations now** or **Close registrations** next to it. Closing by hand stops new registrations at once and **Reopen registrations** starts it again (unless the closing date has already passed; then change that date first). People already registered keep their place. The same rules apply to team events (starting or joining a team).

An event made without choosing (for example by CSV import) opens at once, as it always did.

## 6. Custom registration questions

Per event, up to 10 questions of three types: **short text**, **choice from a list** (2 to 20 options) and **yes or no**, each required or optional. Students answer when registering; answers show on the registrations list and as extra CSV columns. Once anyone has registered, existing questions cannot be changed or removed, and new ones must be optional.

### Pictures

The banner, the logo and an event's cover each say what they should look like before anything is chosen: the **banner** 1920 × 820 px (wide), the **logo** 512 × 512 px (square), an **event cover** 1280 × 800 px (landscape). After choosing a picture the organiser **crops** it to that shape (drag to move, slider to zoom). Big photos are fine, up to 15 MB: the picture is cut down to size and compressed before it is sent, so what is stored is always under the server's 3 MB limit. A picture smaller than the minimum (for example under 1200 px wide for a banner) gets a warning that it may look blurry. JPEG, PNG and WebP are accepted; a PNG logo keeps its transparency.

### The Overview tab

Opens with the fest at a glance: banner, name, status, dates with the number of days, college, and tiles for events, entry passes, registrations waiting for approval, committee size, open and overdue tasks, the next meeting, and (if switched on) visiting colleges waiting. Each tile opens the tab where you act on it. Below it sit the review progress and, while the fest is a draft, the "Get your fest ready" checklist.

## 7. Announcements

The director or core team posts a notice, to the **whole fest** (everyone with a pass) or **one event** (everyone registered). It appears on the fest page and in each student's notifications. Tick "email" to also send it through Brevo. Fest must be live; limit 10 per fest per day. Email sending runs after the post, and the announcement records how many emails went out or failed.

## 8. Running the committee

These tools are for the committee itself. They sit in the fest's tabs and are available as soon as the fest exists, before review.

**Committee structure (Committee tab).** Two separate ideas, kept apart on purpose:
- **Access level** (festival director, core team, volunteer) decides what someone can manage on HiveOut.
- **Position** says where they sit: an optional title in the fest's own words (Chairperson, Vice Chairperson, General Secretary, Treasurer, Sponsorship Head... suggestions only), and inside a team: head, co-head or member.

The **Core team is not a team in the list**. It is the access level of the people who run the fest: the director, the office-bearers (Chairperson's deputy, Treasurer and so on, who lead no team) and, usually, the head of every team. A head may or may not have Core access, and the form offers it by default.

- **One place to add people.** "Add someone to the committee" asks for their email, an optional title, their team and position, and their access level. Choosing **head** sets access to Core team by default; co-heads and members start as volunteers (the director can raise anyone). Only the director can give Core access; for anyone else a head joins as a volunteer and leads the team from there. The invitation tells them where they will sit, and they land there when they accept.
- **Teams.** The usual nine in one click, or your own. **Edit team** sets the name, a one-line description, the **head**, up to three **co-heads**, and two permissions: give the head Core access in the same step (the director only; co-heads keep the access they have), and "the team's leaders run the team". Choosing a head moves them into the team; the earlier head stays as a plain member. Deleting a team keeps its people (as plain members) and its tasks.
- **What a team's leaders can do** (when "leaders run the team" is on, even without Core access): bring people into their team and send them out, set their titles and leads, edit the team's description, and give tasks to people in their team. They cannot rename the team, choose heads, change access, touch other teams, or delete anything. A head without Core access sees their team above the check-in screen. The core team can switch this off per team.
- **The chart fills itself in.** A head reports to the director, everyone else in a team reports to its head, and office-bearers report to the director. Anything already set by hand is kept, and the chart never loops. "Edit place" on any person changes the title, team, position, lead and (for the director) access level.
- Removing someone clears the lead of the people who reported to them, unassigns their tasks and takes them off meeting invitations.

**Sponsors (Sponsors tab).** The director and core team list the fest's sponsors and partners, and they get their own section on the public fest page with logos. Each sponsor has a name, a kind (Title Sponsor, Powered by, Associate Sponsors, Gift, Food, Media, Knowledge, Hospitality or Travel Partner, or your own wording and size), a logo (3:2, cropped on upload; 600 × 400 px; PNG keeps transparency), an optional website the logo links to, and an optional line about them (shown for title and "powered by" sponsors). Bigger tiers are shown larger and first; move a sponsor up or down inside its tier. A sponsor can be added before its logo arrives (its name is shown instead). Up to 40 per fest. Drafts are private to the committee; once the fest is live the public page shows them (it can take up to 30 seconds to refresh).

**Tasks (Tasks tab).** Who does what by when: a title, an owner, a team, a due date and details, on a board of To do, In progress and Done. The director and core team add, edit, assign and delete; the person a task is assigned to can move it along; volunteers see their own tasks above the check-in screen. Filters: all, mine, overdue, by team. A task is overdue once its due date has passed and it is not done. Up to 500 per fest.

**Meetings (Meetings tab).** Schedule a meeting with a date, time, place and agenda, and choose who is invited (everyone by default). Invitees get a notification, and again if the time or place changes, or when they are added later; cancelling a future meeting tells them too. After the meeting the core team records who came, writes the minutes, and adds **action items**, which are ordinary tasks tied to the meeting and show on the task board with "From the meeting...". Cancelling a meeting keeps its action items. Up to 300 per fest.

**Schedule (Schedule tab).** Every event by day and venue. Two events **clash** when they are at the same venue on the same day and their times overlap; back-to-back is fine, venue names are compared ignoring capitalisation and spacing, an event with no end time is assumed to take an hour, and cancelled events never clash. Clashes are marked in red and listed at the top. While an event is being created or edited the form warns about a clash (without blocking the save). Events with no time or venue are listed as "not placed yet".

## 9. Day of the fest

Volunteers and the committee scan pass QR codes (a student's fest pass or a visiting college person's pass; the scan shows the college and the events they are entered in): look up a pass, check in at the gate, check in at an event, undo a wrong scan (director and core only). Stats show passes issued and used, and per-event registered, waiting and attended.

**Without internet:** open the gate page from the Gate tab and add it to the phone's home screen. While online, sign in there and tap **Download pass list**. If the connection drops, scans are checked against that list, kept on the phone and sent when internet returns; anything the server disagrees with appears under **Check these**. Use one phone per queue, update the list often, and keep a printed list as a backup.

## 10. Visiting colleges (contingents)

Many fests host other colleges. HiveOut lets each fest decide whether to, what to call them, and the rules. It is **off by default**; the committee turns it on in the **Visiting colleges** tab. Nothing about names or limits is fixed:

| Setting | What it does |
|---|---|
| The words | What the fest calls a visiting college's team ("contingent", "delegation"...), its leader and the leader's helper. These words appear everywhere a college sees them |
| Helpers | How many assistants a leader may add (0 to 10) |
| Team size | The smallest and largest roster; colleges see a warning outside it, and cannot add past the largest |
| Registration window | Optional open and close dates |
| Approval | Either the committee approves each college, or colleges are approved the moment they register |
| Several per college | Whether a college may send more than one team |
| Roster lock | Off by default, because many fests take entries on the spot. Switch it on to stop colleges changing their list of people once registration closes (the committee always can) |

**For the college.** A "For other colleges" card appears on the live fest page. The visitor signs in (or signs up), registers their college, and becomes its **leader**. Registering is refused if the fest is not live, not taking colleges, or outside its window, if they already lead or help a team at this fest, or if the college already has one (unless the fest allows several; spelling and capitalisation are ignored). The leader can then:
- correct the college's name,
- add **helpers** by email (they need a HiveOut account and are told; up to the fest's limit; a helper can manage the roster and can leave, but cannot add helpers or withdraw),
- keep the **roster**: name, optional email, phone, year and notes for each person, who need no accounts. Each person has one **pass** for the whole fest: a link (*Pass*, *Copy link*) the leader sends them, which opens a QR code and the events they are entered in. There is never a second QR: events added later appear on the same pass, and a person who also has a HiveOut account (same email) uses their own fest pass, with the college events added to it,
- see the status, and the code and name the committee gives them,
- withdraw, which releases the code and name.

**For the committee.** The tab lists every college with filters (waiting, approved, not approved, withdrawn). Opening one shows its leader, helpers and roster. The committee can approve (a note is optional), decline (a reason is required, and any code and name are released), give it a **code** and a **name** (each unique in the fest, ignoring capitalisation), withdraw it, or delete it. The leader is told of every decision, and the committee is told when a college registers or withdraws.

### The competition between colleges

Visiting colleges compete for points. **Every number is the fest's own choice**: the values below are only a usual starting point, nothing is fixed, and each task, event, rule and award can use its own. The Competition tab (director and core team) has seven parts.

**How points work.** Each approved contingent has a balance: the fest's **starting points** (500 by default) plus a ledger of everything that moved it. Nothing is a stored total, so any balance can be explained entry by entry and undone by removing its entries. A college can send several contingents (turn on "allow several per college"); each has its own points and its own CC name and code.

- **Standings.** Every contingent with its balance and a breakdown (CL meet tasks, name auction, event wins, penalties, adjustments), and every college (the total of its contingents). *Adjust* adds or takes off points by hand with a reason; *History* shows every change. Equal scores share a rank.
- **CL meets** (as many as you like, usually one or two before the fest). Schedule a meet, record who came, and add **tasks** (games and challenges). Record a task's result by picking 1st, 2nd and 3rd (which fills the usual points) or typing any amount per contingent, including minus. Sending a result again replaces it. Deleting a task or meet takes its points back.
- **Name auction.** The committee lists the names (and optional codes) up for bidding, sets the smallest bid, and chooses whether bids are sealed (leaders see only their own) or show the top bid. Leaders bid from their page (a bid can be raised or withdrawn, never above their balance); the committee can also enter bids at the meet. **Close and settle** gives each name to its highest bidder: the biggest bid overall is settled first, an earlier bid wins a tie, a contingent wins at most one name, and **only the winning bid is paid**. Everyone else keeps their points. Winners get the name and code on their contingent. *Reopen* undoes a close (points come back, names come off). A bid a contingent can no longer afford at the close is ignored.
- **Event results.** Make an event a competition in its form ("Is it part of the competition between colleges?") and set the points for each place, for that event only (offered from the fest's usual points). After the event, record who placed where; points follow. Places can tie, and a result can be corrected by sending it again.
- **Rules and penalties.** Write the rules of the competition with what breaking each costs (points off, disqualification, or both), for every event or one event. "Add the usual rules" gives a starter set (late arrival, unsporting behaviour, damage, unfair means, violence); edit or delete any. **Give a penalty** to a contingent, from a rule or with your own reason: points come off, and/or the contingent is disqualified from one event (its points there stop counting) or from the whole competition (it leaves the rankings and awards). **Lifting** a penalty after an appeal brings the points and a disqualified result back.
- **Awards.** "Add the usual awards" gives best college, runner-up and third place; or add your own: a college by rank, a contingent by rank, the winner of one event, or one you give by hand. Winners are worked out live. A college award adds up all of that college's contingents; tied contingents share the award.
- **Settings.** Starting points; whether the ranking counts the whole balance (after bidding) or only what events earned; whether **colleges** are ranked by the points of all their contingents added up or by **participation** (every person a college's contingents entered in an event, counted once for each event, so the best college is the one that took part the most); the usual points for events and for CL tasks; and whether the leaderboard and awards are public. Until it is public, leaders see their points going into the fest (starting points, CL meet tasks, the auction, penalties, corrections) but not the points won at events, and not their rank.

**What a leader sees** (on their contingent page, once approved): their points and where they came from, every change, open auctions to bid on, the CL meets with the points *they* earned (never anyone else's), where they placed in events, and their penalties. They see their rank only once the leaderboard is public. **The public fest page** shows the awards, college standings and contingent standings when the committee turns the leaderboard on.

### Contingents in events, accommodation and fees

Three more things a visiting college does, each with the fest's own numbers. All of it sits under **Visiting colleges** on the committee's side (Event entries, Accommodation, Fees) and on the leader's own page.

**Entering events.** Open an event to visiting colleges in its form ("Can visiting colleges enter it?"): choose how many entries each college may send (2 teams, 3 singers), when entries close, and an entry fee (for each entry, or for each person taking part). A leader (or assistant) enters from their page and chooses who from their list takes part: one person for a solo event, a team within the event's team size for a team event. People must be on the contingent's own list; nobody can be in two entries of the same event; the limit per college is kept. A person entered in two events that overlap in time is only a *warning* (the committee may know better). A leader can change who takes part, or withdraw, until the entry deadline; the committee can enter a college itself at any time (even after the deadline) or remove an entry, and the leader is told why. Only approved contingents that are not disqualified can enter. The committee sees every entry with the people and their phone numbers.

**Accommodation.** Switch it on (optionally with a closing date), list the places you can offer (a hostel block, a guest house) with how many each holds, who it is for (anyone, boys or girls) and the price per person per night (0 if free). A leader asks for a place: how many boys, girls and others, and the arrival and departure dates (nights are counted between them, at most 30). The committee **places** them, row by row (place, group, people). It will not place more than were asked, more than a place holds (counting every college), or against a place's policy; placing again replaces the earlier placing. Declining needs a reason. The leader is told either way. A leader can change a request until it is placed, then needs the committee; cancelling frees the places.

**Fees.** The fest sets its charges (a registration fee for each team, a fee for each person on its list, both 0 by default), a due date and how to pay (bank details, a UPI id). Event entry fees are set on each event and accommodation prices on each place. A contingent's **statement is worked out from what it has actually done**: registration, people, the events it entered, the nights it was placed, plus lines the committee adds by hand (a late fee, a waiver as a minus), less the payments recorded. Nothing is a stored total, so withdrawing an entry or changing the list changes the bill. The committee records payments (amount, how, reference), sees every college's status (unpaid, part, paid, extra) with totals, and can download the lot as a CSV. The leader sees their statement and the payment instructions. Online payment is not part of this yet. The dashboard flags accommodation waiting to be placed and colleges that have not paid by the due date.

## 11. Finance

The Finance tab is for the director and core team. Everyone on the committee can **ask to spend money** (volunteers get that on their own page). Every fest runs its money its own way: categories, limits and receipts are all the committee's choice, with a usual set to start from. Amounts are kept in whole paise, so totals are exact, and nothing is a stored total: every figure is worked out from the requests and payments themselves.

- **Settings.** The rules: approve small requests on the spot below an amount you choose (0 means the committee decides every request), and ask for a receipt above an amount you choose (or never). **Categories** are your own: "Add the usual categories" gives sponsorship, ticket income, venue, logistics, marketing, prizes, food, tech, security, printing, travel and contingency; rename, delete (only when nothing is filed under one) or add your own, for spending or for income.
- **Budget.** A line says what you expect to spend on, in a spending category, how much, and optionally which committee team looks after it. Each line shows what is approved or paid, what is still waiting, and what is left (or how far over). Spending filed under a line follows it if the line moves to another category.
- **Spending.** Anyone on the committee asks to spend: what for, how much, which budget line (or just a category), who is paid, a receipt (photo or PDF up to 3 MB, up to five), and whether they **paid it from their own pocket**. Receipts above the fest's limit are required. The core team is told of each new request; they **approve** it, **turn it down with a reason**, then **mark it paid** (for an out-of-pocket request that means the member has been paid back). The requester is told each time. A member can change or withdraw a request while it waits; the core team can edit until it is paid; a paid expense is part of the record and cannot be deleted. A member sees only their own requests.
- **Income.** Money the fest expects (a sponsor's pledge, the college grant, stall fees), optionally linked to a listed sponsor and with a due date. Record each payment as it arrives: the item moves from Expected to Part received to Received, or shows Overdue past its date. Money collected through HiveOut (paid events) and visiting college fees is counted for you.
- **Overview.** Cash so far (received less paid), what is still to come in, the budget against what is committed, requests waiting, what is approved but unpaid, and what the fest ends with if everything goes to plan (expected income less the larger of the budget and what is committed). Spending against budget by category and by team, income by category, and the members who are owed money. Warnings for lines over budget and for approved spending that is under no budget line. One click downloads every rupee in and out as a spreadsheet.
- **On the dashboard.** The core team is shown spend requests waiting for a decision and budget lines that have gone over.

## 12. Ticketing

Everything here is set by the committee, per event or per fest. Paid events are still simulated: a registration is confirmed straight away and no money moves, but the amounts, discounts and seats are all real and recorded.

- **Ticket types.** In an event's form, under the entry fee, add kinds of ticket: Early bird, Regular, VIP. Each has its own price, an optional cheaper price for verified students, an optional number of tickets, and an optional sale window. A ticket can be switched off, changed (never below what is already sold) or deleted if none were bought. Once an event has ticket types, its price comes from them: lists show the lowest, with "From" when they differ. Changing a price never changes what people already paid. Students choose a ticket when they register, and see the total before they confirm.
- **Promo codes.** Under Guests, *Promo codes*. A code takes off a percentage or a fixed amount. You choose which events it works for (none ticked means all), the dates it works, how many uses in all, how many times each person can use it, and whether it is for verified students only. Each code shows how often it was used and how much it took off, and can be switched off at any time. Codes are typed in capitals or small letters, it makes no difference.
- **Waiting lists.** Tick "Let students join a waiting list when it is full" in an event's form (and, if you like, cap the queue). When the event is full, students can join; the first in line gets a seat by itself when someone cancels or is turned down, or when you raise the seat limit, and is told straight away. Under Guests, *Waiting lists* shows every queue: you can let someone in now (even past the limit) or take them off with a reason they are told.
- **Certificates.** Under Guests, *Certificates*. Write your own wording or "Add the usual wordings" (participation, winner, appreciation) and change them. Wording can use {name}, {event}, {fest}, {college}, {date} and {award}, and carry up to three signatures. Issue to everyone who attended an event (checked in), to the entries of visiting colleges, or to one person (for example the winner). Pressing a button twice never gives anyone two. Students see theirs under *My passes*; anyone can open a certificate by its link or ten-character code, see whether it is real, and print it as a PDF. A mistake can be withdrawn with a reason: it stays on record, marked withdrawn.

## 13. The duty roster and the volunteer area

**Duty roster** (Team, then *Duty roster*). A duty is a place and hours where you need people: the main gate, the registration desk, the stage. Add one with its hours, how many people it needs, an optional place, event and team in charge, and notes for whoever is on it. Pick the other fest days to repeat the same hours across the whole fest in one go. Put people on it straight away, or tick "Members can put themselves down" and let the committee choose their own duties. The roster refuses a double booking and names the duty that clashes; back-to-back duties are fine. The people on a duty are told when they are put on, when the time or place changes, when it is cancelled, and when they are taken off. The director is told when someone leaves a duty. A cover strip shows duties coming up, empty spots and members with no duty, and the dashboard warns the core team when duties in the next three days still have empty spots. On the day, members say "I am here" from 30 minutes before their duty; the core team can also mark who came and who did not.

**The volunteer area.** A volunteer (committee member with the Volunteer access level) gets their own page for the fest instead of a bare check-in screen:
- *Home:* what is coming up for them (their duties and the meetings they are invited to), their tasks, their team, and anything that needs them.
- *My duty:* the roster, with their own duties marked, the open duties they can take, "I am here" and leaving a duty before it starts.
- *Meetings:* every meeting with its agenda before and its minutes and action items after. Volunteers can read but not change.
- *My tasks* and *Spending* (their own requests to spend money), and *Check-in* for the gate on the day.

## 14. Online payments

Payments run through Cashfree. While HiveOut's keys are in test mode (`CASHFREE_ENV=sandbox`) every payment is a practice payment and no real money moves; the Online payments page says so. With no keys set at all, paid events are confirmed at once and nothing is charged, as before.

- **Students.** Registering for a paid event holds the seat for 30 minutes. They enter a mobile number (the payment service needs one for the receipt; HiveOut does not save it) and pay on the payment service's page; they come back to HiveOut and the registration is confirmed once the payment service says the money arrived. HiveOut asks the payment service itself, so a page that is closed, or a browser that lies, makes no difference. A hold that runs out frees the seat (and the next person on the waiting list is offered it, with the same 30 minutes to pay). If money arrives after the seat has gone, or someone pays twice, it is refunded automatically. Someone who has not paid cannot be checked in. Registrations waiting for payment show in My passes, with receipts and refunds under *My payments*.
- **Visiting colleges.** A leader or assistant sees "Pay online" on their fees. They can pay everything owed or part of it, and the payment lands on their statement by itself, marked Online.
- **Refunds.** Finance, then *Settings*, sets the rule: refund a student who cancels in full on their own (on by default), up to a number of days before the event (0 means until the day it starts). Turning someone down, or cancelling an event, always refunds what was paid. A team leader leaving breaks up the team and refunds everyone's payment. Anything else is done by hand: Finance, then *Online payments*, then Refund, for all of a payment or part of it, with a reason the student is told. A refund that fails (the payment service refused it) stays on record with the reason, and can be tried again. Refunds reach the student's account in 5 to 7 working days.
- **Online payments page.** Every payment made to the fest, what has been collected after refunds, what has gone back, and the payments that were started but never finished. Visiting colleges' fee payments show here too (their refunds are handled by recording an adjustment on the statement).
- **Going live.** Put the live keys in `.env`, set `CASHFREE_ENV=production`, and set `PUBLIC_API_URL` to the public https address of the API so the payment service can notify HiveOut (it is optional: without it HiveOut still checks every payment when the student returns).

## Not built yet

Already built, so not on this list: transferring a fest to a new director, and importing events from a spreadsheet.

- **Payouts.** Online payments go to HiveOut's payment account. Paying each fest its share (and settlement reports per fest) is arranged outside HiveOut for now.
- **Finance, further on:** per-event profit and loss, sponsor deliverables, GST and invoices, and paying vendors online.
- **Sponsor deal tracking** (deliverables, follow-ups) is deliberately left out for now. Sponsors are listed with logos and tiers.
