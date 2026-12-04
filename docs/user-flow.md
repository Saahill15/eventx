# HiveOut user flow (college fests first)

## Goal
Give college fest committees one free tool that replaces their Google Sheets: schedule, registrations, entry, team and money. Students create an account to get a pass and register, which builds the user base. City events sit alongside, approved by an admin.

Status key: **Done** = works today, **Partial** = exists but incomplete, **Missing** = not built.

## 1. Committee flow (the customer)

| Step | What happens | Status |
|---|---|---|
| 1 | An admin makes someone an organiser for their college; they create the fest | Done. Colleges cannot sign themselves up yet (Missing) |
| 2 | Fill in details, banner, address, contact; a checklist shows what is left | Done |
| 3 | Add events: date (one or more days), venue, times, capacity, team size, price and student price, approval, registration window, waiting list; or import from CSV | Done |
| 4 | Invite the committee (core team, teams with heads, volunteers), tasks, meetings, duty roster | Done |
| 5 | Send for review; an admin approves or asks for changes; then go live | Done, with notifications at each step |
| 6 | Registrations: approve or reject, teams, waiting lists, promo codes, CSV export | Done |
| 7 | Online payments and refunds (Cashfree); event cancellation refunds | Done when Cashfree keys are set |
| 8 | Announcements to pass holders or one event's registrants (bell and email) | Done, also shown on the fest page under Updates |
| 9 | Gate and event check-in by scanning pass QR codes, also offline | Done (`/gate`) |
| 10 | Visiting colleges (contingents), competition points and leaderboard | Done |
| 11 | After the fest: certificates, attendance, finance (budget, spending, income) | Done |

## 2. Student flow

| Step | What happens | Status |
|---|---|---|
| 1 | Opens a fest from a poster QR code or shared link, browses without signing in | Done |
| 2 | Signs up with email or Google; adds college and year; can reset a forgotten password | Done (Google needs `GOOGLE_CLIENT_ID`) |
| 3 | Gets the free fest entry pass | Done |
| 4 | Registers for events, alone or in a team; joins a waiting list when full | Done |
| 5 | Pays for paid events, student price if verified | Done when Cashfree keys are set |
| 6 | Sees pass QR, registrations and certificates in My passes | Done |
| 7 | Gets confirmations, updates and a reminder the day before each event | Done (bell always; email with Brevo keys; per-group email settings in Notifications) |
| 8 | Shows the QR at the gate | Done |

## 3. Gate volunteer flow

Open `/gate` on a phone, download the pass list, then scan: valid, already used or blocked shows immediately. Works with no signal on an https address; entries sync when the phone is back online.

## 4. Admin flow

The admin console (`/admin`) covers: fest reviews, student proofs, city events, every fest (put live or offline, change director, open its workspace), events (cancel with refunds, restore, delete), people (roles, organiser access, student status, sign-outs, messages, password links, data deletion), passes (block, undo a scan), registrations, payments and refunds, visiting colleges, announcements, messages to any audience, notices sent, short links, the admin log, the sign-in log, and settings and health (site banner, pause switches, email/payment/reminder checks).

## Still to build
- Self-serve college onboarding and a landing page aimed at committees.
- Recommendations from interests beyond the home page ordering.
- Native apps.

## Open items
- No pilot college or fest date yet. Finding one sets the deadline for everything else.
- Student data needs a privacy policy and a short agreement with each college before launch.

## Accounts, roles and student verification

- A new account is a normal member. There are two roles above that, and neither can be requested: **organiser** and **admin**. An admin makes someone an organiser from the admin console (People).
- **Student** is not a role. It is a verification a member can add, valid for one year. After a year they verify again (allowed in the last 30 days before it ends).
- Two ways to verify, both on the profile page:
  1. **College email code.** The student enters a college email. If its domain matches a college's list (set by an admin) or ends in `.ac.in`, `.edu.in` or `.edu`, a 6-digit code is emailed (15 minutes, 5 tries). One college email can verify one account.
  2. **Upload a document** (ID card, fee receipt, enrolment letter or other; JPEG, PNG or PDF up to 5 MB). An admin reviews it under Student proofs and approves or rejects with a reason. The file is deleted as soon as a decision is made.
- Verification matters in two places: events a committee marks **students only**, and **student pricing**. Everything else stays open to every member.
- Email needs `BREVO_API_KEY` and `MAIL_FROM_EMAIL`; without them the email option reports that it is not set up and students use the document upload.
