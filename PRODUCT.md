# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users
- **Students (primary, equal weight with committees):** Indian college students, mostly on phones, browsing fests and events at their own and nearby colleges, then getting a fest pass or registering for an event in a few taps and walking in with a QR pass.
- **Fest committees (primary, equal weight):** student organising teams who run a fest on HiveOut: publish events, approve registrations, sell tickets, run the gate, manage volunteers, finances and inter-college contingents. Mostly on laptops during planning, phones on fest days.
- **Platform admins:** the HiveOut team, who switch on committee tools and look after colleges.

## Product Purpose
HiveOut is the operating system for college fests: one place where students discover every fest and event and get in, and where committees run the whole fest. Success is a student finding something worth going to and holding a pass within a minute, and a committee running its fest without spreadsheets.

## Positioning
Built for the college fest specifically: one fest pass per student, events inside fests, inter-college contingents, competitions with points and leaderboards, committee teams, duty rosters, offline gate scanning. Generic ticketing sites sell tickets; HiveOut runs the fest.

## Operating Context
- Fest entry is usually free; individual events may charge per student. Paid events take online payment through Cashfree (sandbox today).
- Every fest is configurable, with an editable "usual" default.
- Gate staff scan QR passes on phones, sometimes offline.

## Capabilities and Constraints
- Next.js 16 frontend (`frontend/`), FastAPI backend (`backend/`).
- Public site: home, fests, events, fest and event pages, my passes, certificates, profile.
- Workspaces: organiser dashboard and admin, dense and sidebar-led.
- City events (concerts, gigs) are planned for later and not built.
- Payouts to fests are not built.

## Brand Commitments
- Name: HiveOut. Existing logo at `frontend/public/logo.png`.
- The founder's look-and-feel brief (2026-12) pins the **Deep Indigo** palette: deep indigo `#26356F` and porcelain `#F5F6FA`. Clean, confident, a little premium. The palette supports event content and never competes with it.
- Indigo is an accent, not a fill (founder, 2026-12-03): the site stays light and normal like District; indigo appears on buttons, active and hover states, links and light tints, never as large coloured blocks.
- The same identity runs across the public site and the workspaces.
- Voice: plain, friendly British/Indian English; short sentences; no hype.

## Evidence on Hand
- Real fest and event content comes from organisers (banners, posters). Demo data in the local DB is test content.
- No testimonials, user counts or press exist. Do not invent them.

## Product Principles
1. Finding plans should feel exciting, not like filling out a form.
2. Event title, date, venue and the Get pass or Register action are always easy to find.
3. Event imagery leads; the interface stays out of its way.
4. Mobile first: browsing on a phone is as smooth as on a laptop.
5. Committees get power without clutter: dense, consistent and predictable.

## Accessibility & Inclusion
WCAG 2.1 AA contrast and keyboard access. Respect reduced motion.
