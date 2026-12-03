export type Role = "user" | "organizer" | "admin";

export interface User {
  id: number;
  name: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  date_of_birth: string | null;
  role: Role;
  interests_set: boolean;
  college_id: number | null;
  study_year: number | null;
  is_student_verified: boolean;
  college_ids: number[];
  organizer_welcome_pending: boolean;
  can_host_fests: boolean;
  can_host_city_events: boolean;
  has_password: boolean;
  google_linked: boolean;
  profile_complete: boolean;
  created_at: string;
}

export interface SignupInput {
  first_name: string; last_name: string; email: string; date_of_birth: string; password: string;
  accept_terms: boolean;
}

export interface Interest { id: number; name: string }

export interface College {
  id: number;
  name: string;
  area: string | null;
  emoji: string | null;
  website: string | null;
  email_domains?: string | null;
  partner_status?: "prospect" | "partner";
  event_count: number;
}

export interface AdminCollege extends College {
  coordinator_name: string | null;
  coordinator_phone: string | null;
  coordinator_email: string | null;
  partner_since: string | null;
  partner_notes: string | null;
}

export interface Fest {
  id: number;
  slug: string;
  name: string;
  tagline: string | null;
  banner_url: string | null;
  logo_url: string | null;
  /** A promo or aftermovie: an MP4/WebM file or a YouTube link */
  promo_video_url?: string | null;
  college_id: number | null;
  status: "draft" | "live";
  event_count: number;
  created_at: string;
  description?: string | null;
  start_date?: string | null;
  end_date?: string | null;
  /** The dates are not fixed yet: show "Dates coming soon". */
  dates_tba?: boolean;
  /** How many days the fest runs, worked out from its dates by the server. */
  days_count?: number | null;
  campus_address?: string | null;
  map_url?: string | null;
  instagram_url?: string | null;
  website_url?: string | null;
  extra_sections?: ExtraSection[] | null;
}

export interface FestEvent {
  id: number;
  /** What each place earns a visiting college, such as {"1": 100, "2": 60}. Null when the event is not a scored competition. */
  points_scheme?: Record<string, number> | null;
  /** Whether visiting colleges can enter this event, how many entries each may send, and what an entry costs (rupees). */
  contingent_entries?: boolean; entries_per_contingent?: number; entry_fee?: number; entry_fee_per?: "entry" | "participant"; entry_deadline?: string | null;
  /** When the event is full, people can queue for a seat. */
  waitlist_enabled?: boolean; waitlist_limit?: number | null; price_is_from?: boolean;
  event_type: "fest" | "city";
  title: string;
  description: string | null;
  location: string | null;
  date: string; // local date-time without timezone, e.g. 2026-12-05T18:00:00
  time: string | null;
  image_url: string | null;
  category: string | null;
  price: number;
  is_free: boolean;
  status: "pending" | "approved" | "rejected";
  college_id: number | null;
  college_name: string | null;
  fest_id: number | null;
  fest_slug: string | null;
  fest_name: string | null;
  requires_registration: boolean;
  is_paid: boolean;
  registration_limit: number | null;
  approval_mode: "auto" | "manual";
  is_team_event: boolean;
  team_min: number | null;
  team_max: number | null;
  span_days?: number;
  coordinator_name?: string | null;
  coordinator_phone?: string | null;
  registration_deadline?: string | null;
  registration_mode?: "open_now" | "scheduled" | "not_set" | "closed";
  registration_opens_on?: string | null;
  /** open, scheduled (opens on a known day), not_open (no date yet) or closed; null when nobody registers */
  registration_state?: "open" | "scheduled" | "not_open" | "closed" | null;
  end_time: string | null;
  extra_sections: ExtraSection[] | null;
  students_only: boolean;
  student_price: number | null;
  cancelled: boolean;
  cancel_reason: string | null;
  reject_reason: string | null;
}

export interface ExtraSection { title: string; body: string }

export interface FestManage extends Fest {
  description: string | null; start_date: string | null; end_date: string | null; campus_address: string | null; map_url: string | null;
  instagram_url: string | null; website_url: string | null; extra_sections: ExtraSection[] | null;
  contact_name: string | null; contact_email: string | null; contact_phone: string | null;
  faculty_name: string | null; faculty_phone: string | null; faculty_email: string | null;
  review_status: ReviewStatus; review_note: string | null; submitted_at: string | null; reviewed_at: string | null;
  dates_tba: boolean; review_fields: ReviewFieldNote[];
}

export interface Question { id: number; label: string; kind: "short_text" | "choice" | "yes_no"; required: boolean; options: string[] | null; position: number }
export interface Announcement { id: number; fest_id: number; event_id: number | null; event_title: string | null; title: string; body: string; email_requested: boolean; emails_sent: number; emails_failed: number; created_at: string }
export interface GatePass { pass_id: number; kind: "student" | "visiting"; college_name: string | null; user_name: string | null; user_email: string | null; status: string; checked_in: boolean; checked_in_at: string | null; registrations: { event_id: number; title: string; approval_status: string; attended: boolean }[] }

export interface FestPass {
  id: number;
  fest_id: number;
  fest_slug: string | null;
  fest_name: string | null;
  status: string;
  qr_code: string;
  checked_in: boolean;
  created_at: string;
}

export interface Registration {
  id: number;
  fest_pass_id: number;
  event_id: number;
  team_id: number | null;
  approval_status: "pending" | "approved" | "rejected";
  payment_status: "unpaid" | "paid";
  amount_due?: number | null;
  awaiting_payment?: boolean;
  hold_expires_at?: string | null;
  ticket_tier_id?: number | null;
  discount?: number;
  created_at: string;
}

export interface CityPass {
  id: number;
  pass_code: string;
  event_id: number;
  payment_status: string;
  created_at: string;
}

export interface AuthResult {
  access_token: string;
  role: Role;
  interests_set: boolean;
  expires_in?: number;
  idle_timeout_seconds?: number;
  profile_complete?: boolean;
  notice?: string | null;
}

export type FestRole = "owner" | "core" | "volunteer" | "admin";

export type ReviewStatus = "draft" | "in_review" | "changes_requested" | "approved" | "rejected";

export interface MyFest extends Fest {
  my_role: FestRole;
  review_status: ReviewStatus;
  review_note: string | null;
}

export interface FestStats {
  passes_issued: number;
  passes_checked_in: number;
  events: { id: number; title: string; date: string; cancelled: boolean; requires_registration: boolean; registration_limit: number | null; registered: number; pending: number; attended: number }[];
}

export interface ManagedEvent extends FestEvent {
  registration_count: number;
  pending_count: number;
}

export interface TeamMember { registration_id: number; name: string | null; email: string | null; is_leader: boolean; approval_status: "pending" | "approved" | "rejected"; attended: boolean }
export interface Team {
  id: number; event_id: number; name: string; code: string | null; size: number; team_min: number | null; team_max: number | null;
  complete: boolean; status: "pending" | "approved" | "rejected"; i_am_leader: boolean; members: TeamMember[];
}
export interface FestTransfer { id: number; fest_slug: string; fest_name: string; from_name: string | null; from_email: string | null; to_name: string | null; to_email: string | null; status: string; keep_previous_owner: boolean; created_at: string }
export interface ImportResult { dry_run: boolean; rows: { line: number; title: string; errors: string[] }[]; file_errors: string[]; valid: number; created: number }

export interface RegistrationDetail extends Registration {
  user_name: string | null;
  user_email: string | null;
  checked_in: boolean;
  answers: { question_id: number; label: string; answer: string }[];
  team_name: string | null;
  is_team_leader: boolean;
}

export interface StudentStatus {
  verified: boolean;
  verified_until: string | null;
  college_id: number | null;
  can_verify: boolean;
  pending: { id: number; method: string; created_at: string; email: string | null; document_type: string | null } | null;
  last_rejection: string | null;
}

export interface FestInvite {
  id: number;
  fest_id: number;
  fest_slug: string | null;
  fest_name: string | null;
  user_id: number;
  user_name: string | null;
  user_email: string | null;
  role: "owner" | "core" | "volunteer";
  committee_team_id?: number | null;
  team_name?: string | null;
  team_role?: TeamRole;
  title?: string | null;
  status: "pending" | "accepted" | "declined" | "cancelled";
  invited_by_name: string | null;
  created_at: string;
  decided_at: string | null;
}

export interface AccountNotice {
  id: number;
  kind: "fest_invite" | "fest_invite_answer";
  title: string;
  body: string;
  created_at: string;
  read_at: string | null;
  invite_id: number | null;
  invite_status: "pending" | "accepted" | "declined" | "cancelled" | null;
  fest_slug: string | null;
  fest_name: string | null;
  role: string | null;
}

export interface Member {
  id: number;
  fest_id: number;
  user_id: number;
  role: "owner" | "core" | "volunteer";
  user_name: string | null;
  user_email: string | null;
  title?: string | null;
  committee_team_id?: number | null;
  team_name?: string | null;
  /** The fest-member id of their lead (not a user id). */
  reports_to_id?: number | null;
  reports_to_name?: string | null;
  /** Their position inside their team. */
  team_role?: TeamRole;
}

/** A function inside a fest's committee, such as Sponsorship or PR. */
export interface Sponsor {
  id: number; fest_id: number; name: string;
  /** 1 is the biggest tier (the title sponsor) and 4 the smallest. */
  level: 1 | 2 | 3 | 4;
  /** The fest's own wording for the tier, such as "Powered by" or "Food Partner". */
  tier_label: string;
  logo_url: string | null; website_url: string | null; blurb: string | null; position: number;
}

export type TeamRole = "head" | "co_head" | "member";
export interface TeamLeader { member_id: number; user_id: number; name: string | null; role: "owner" | "core" | "volunteer" }
export interface CommitteeTeam {
  id: number; fest_id: number; name: string; description: string | null; member_count: number;
  /** Whether the head and co-heads may place people in the team and run its tasks, even without Core access. */
  leaders_manage_team: boolean; head: TeamLeader | null; co_heads: TeamLeader[];
}
export interface Org { teams: CommitteeTeam[]; members: Member[] }

export interface AdminUser {
  id: number;
  name: string;
  email: string | null;
  role: Role;
  is_active: boolean;
  college_ids: number[];
  can_host_fests: boolean;
  can_host_city_events: boolean;
  created_at: string;
}

export interface AdminUserDetail {
  id: number;
  name: string;
  first_name: string | null;
  last_name: string | null;
  email: string | null;
  phone: string | null;
  date_of_birth: string | null;
  role: Role;
  is_active: boolean;
  created_at: string;
  terms_accepted_at: string | null;
  interests_set: boolean;
  study_year: number | null;
  home_college: string | null;
  has_password: boolean;
  google_linked: boolean;
  can_host_fests: boolean;
  can_host_city_events: boolean;
  colleges: string[];
  student: { verified: boolean; verified_until: string | null; latest_method: string | null; latest_status: string | null; latest_at: string | null; latest_college: string | null; latest_reject_reason: string | null };
  active_sessions: { created_at: string; last_seen_at: string; expires_at: string; ip: string | null; user_agent: string | null }[];
  last_seen_at: string | null;
  recent_sign_ins: { at: string; portal: string; success: boolean; reason: string; ip: string | null }[];
  fests: { slug: string; name: string; my_role: string; status: string; review_status: string }[];
}

export interface AdminOverview {
  members: number; organizers: number; admins: number; suspended: number;
  partner_colleges: number; prospect_colleges: number;
  fests_live: number; fests_in_review: number; fests_changes_requested: number; fests_draft: number;
  events_total: number; city_events_pending: number; registrations: number; fest_passes: number;
  verifications_pending: number; verified_students: number;
}

export interface FestReview {
  fest: Fest & {
    description: string | null; start_date: string | null; end_date: string | null; campus_address: string | null; map_url: string | null;
    instagram_url: string | null; website_url: string | null;
    contact_name: string | null; contact_email: string | null; contact_phone: string | null;
    faculty_name: string | null; faculty_phone: string | null; faculty_email: string | null;
    review_status: string; review_note: string | null; submitted_at: string | null; review_fields?: ReviewFieldNote[];
  };
  college: { id: number; name: string; partner_status: string; coordinator_name: string | null; coordinator_phone: string | null; coordinator_email: string | null } | null;
  events: { id: number; title: string; date: string; time: string | null; end_time: string | null; location: string | null; price: number }[];
  missing: string[];
  owners: string[];
  short_link: string | null;
}

export interface VerificationReview {
  id: number; user_id: number; user_name: string | null; user_email: string | null; method: string; status: string;
  college_id: number | null; college_name: string | null; document_type: string | null; document_name: string | null;
  has_file: boolean; created_at: string;
}

export interface AuthSession { id: string; created_at: string; last_seen_at: string; ip: string | null; user_agent: string | null; current: boolean }

/** One task on the "get your fest ready" checklist. */
export interface ChecklistItem {
  key: string;
  label: string;
  done: boolean;
  required: boolean;
  tab: "details" | "events" | "team";
  hint?: string | null;
  problems: string[];
  /** What HiveOut asked to change about this step, while the fest is back with the committee. */
  flag?: string | null;
}

/** One thing HiveOut asked the committee to fix, tied to a part of the fest. */
export type ReviewFieldKey = "name" | "tagline" | "dates" | "banner" | "description" | "venue" | "contact" | "events" | "links";
export interface ReviewFieldNote { key: ReviewFieldKey; note: string }

/** A piece of committee work: who does what by when. */
export type TaskStatus = "todo" | "doing" | "done";
export interface FestTask {
  id: number; fest_id: number; title: string; description: string | null; status: TaskStatus; due_date: string | null;
  assignee_member_id: number | null; assignee_name: string | null; committee_team_id: number | null; team_name: string | null;
  created_by_name: string | null; created_at: string; completed_at: string | null; overdue: boolean;
  meeting_id?: number | null; meeting_title?: string | null;
}

export interface FestMeetingSummary {
  id: number; fest_id: number; title: string; starts_at: string; location: string | null; agenda: string | null; minutes: string | null;
  created_by_name: string | null; invited_count: number; attended_count: number; action_count: number; open_action_count: number;
}
export interface MeetingAttendee { member_id: number; user_name: string | null; title: string | null; attended: boolean }
export interface FestMeetingDetail extends FestMeetingSummary { attendees: MeetingAttendee[]; actions: FestTask[] }

/** The master schedule of a fest, with clashes marked. */
export interface ScheduleItem { id: number; title: string; date: string; time: string | null; end_time: string | null; location: string | null; category: string | null; cancelled: boolean; clash_ids: number[]; span_days: number; day_of_event: number }
export interface Schedule {
  days: { date: string; day_number: number | null; items: ScheduleItem[] }[]; venues: string[];
  clashes: { date: string; venue: string; first_id: number; second_id: number }[]; unscheduled: ScheduleItem[];
}

/** Visiting colleges: how a fest runs them, and what it calls them. */
export interface ContingentInfo { enabled: boolean; registration_open: boolean; term: string; leader_term: string; opens_on: string | null; closes_on: string | null }
export interface ContingentSettings {
  enabled: boolean; term: string; leader_term: string; assistant_term: string; max_assistants: number; min_members: number; max_members: number | null;
  allow_multiple_per_college: boolean; requires_approval: boolean; opens_on: string | null; closes_on: string | null; lock_roster_after_close: boolean; registration_open: boolean;
}
export type ContingentStatus = "pending" | "approved" | "rejected" | "withdrawn";
export interface Contingent {
  id: number; fest_id: number; college_name: string; college_id: number | null; code: string | null; name: string | null; status: ContingentStatus; note: string | null;
  leader_user_id: number; leader_name: string | null; leader_email: string | null; assistant_count: number; member_count: number; created_at: string; decided_at: string | null;
}
export interface ContingentMember { id: number; contingent_id: number; name: string; email: string | null; phone: string | null; year: number | null; notes: string | null; pass_code: string | null; checked_in: boolean }
export interface MemberPass { name: string; college_name: string; contingent_label: string; fest_name: string; fest_slug: string; code: string; checked_in: boolean; events: { title: string; date: string; time: string | null; location: string | null }[] }
export interface ContingentAssistant { user_id: number; user_name: string | null; user_email: string | null }
export interface ContingentDetail extends Contingent {
  assistants: ContingentAssistant[]; members: ContingentMember[]; my_role: "leader" | "assistant" | "staff" | null; roster_open: boolean; roster_ok: boolean;
}

/** The organiser's home page, from GET /api/dashboard. */
export interface DashFest {
  id: number; slug: string; name: string; tagline: string | null; banner_url: string | null; logo_url: string | null; college_name: string | null;
  status: "draft" | "live"; review_status: ReviewStatus; my_role: FestRole;
  start_date: string | null; end_date: string | null; days_count: number | null; dates_tba: boolean;
  events: number;
  /** Null when the person is not on the director or core team, who are the only ones who see these. */
  registered: number | null; pending: number | null; passes_issued: number | null; passes_checked_in: number | null;
  setup: { done: number; total: number; next_label: string | null; next_tab: string | null } | null;
}
export interface DashAttention { kind: string; tone: "red" | "amber" | "green"; fest_slug: string; fest_name: string; title: string; detail: string | null; tab: string }
export interface DashTask { id: number; fest_slug: string; fest_name: string; title: string; status: "todo" | "doing" | "done"; due_date: string | null; overdue: boolean }
export interface DashUpcoming { kind: "event" | "meeting" | "shift"; fest_slug: string; fest_name: string; title: string; when: string; time: string | null; detail: string | null; tab: string }
export interface Dashboard { fests: DashFest[]; attention: DashAttention[]; my_tasks: DashTask[]; coming_up: DashUpcoming[] }

/** The competition between colleges: points, CL meets, name auction, results, penalties and awards. */
export interface CompetitionSettings { starting_points: number; ranking_basis: "total" | "events"; college_ranking_basis: "points" | "participation"; public_leaderboard: boolean; default_placing_points: number[]; default_task_points: number[] }
export interface Breakdown { meet_tasks: number; auction: number; event_points: number; penalties: number; adjustments: number }
export interface ContingentStanding { contingent_id: number; name: string | null; code: string | null; college_name: string; rank: number | null; score: number; balance: number; starting_points: number; breakdown: Breakdown; disqualified: boolean }
export interface CollegeStanding { college_name: string; rank: number | null; score: number; contingents: number; contingent_names: string[] }
export interface AwardWinner { contingent_id: number | null; name: string; college_name: string | null }
export interface Award { id: number; title: string; basis: "college" | "contingent" | "event" | "custom"; rank: number; event_id: number | null; event_title: string | null; winner_contingent_id: number | null; winners: AwardWinner[] }
export interface Leaderboard { ranking_basis: string; college_ranking_basis: string; contingents: ContingentStanding[]; colleges: CollegeStanding[]; awards: Award[] }
export interface PointsEntry { id: number; contingent_id: number; contingent_label: string | null; points: number; kind: string; reason: string; created_at: string }
export interface TaskResult { contingent_id: number; contingent_label: string | null; points: number }
export interface ClMeetTask { id: number; meet_id: number; title: string; description: string | null; position: number; placing_points: number[] | null; results: TaskResult[] }
export interface ClMeet { id: number; fest_id: number; title: string; starts_at: string; location: string | null; notes: string | null; tasks: ClMeetTask[]; attended: number[] }
export interface AuctionBid { contingent_id: number; contingent_label: string | null; amount: number }
export interface AuctionName { id: number; name: string; code: string | null; winner_contingent_id: number | null; winner_label: string | null; winning_bid: number | null; bids: AuctionBid[]; top_bid: number | null }
export interface Auction { id: number; fest_id: number; meet_id: number | null; title: string; status: "draft" | "open" | "closed"; min_bid: number; show_highest_bid: boolean; names: AuctionName[] }
export interface EventResultRow { contingent_id: number; contingent_label: string | null; place: number; points: number; note: string | null; disqualified: boolean }
export interface ScoredEvent { event_id: number; title: string; points_scheme: Record<string, number> | null; results: EventResultRow[] }
export interface CompetitionRule { id: number; event_id: number | null; event_title: string | null; title: string; description: string | null; penalty_points: number; disqualifies: boolean }
export interface Penalty { id: number; contingent_id: number; contingent_label: string | null; rule_id: number | null; rule_title: string | null; event_id: number | null; event_title: string | null; points: number; disqualified: boolean; reason: string; created_at: string; revoked: boolean }
export interface MyAuctionName { id: number; name: string; code: string | null; my_bid: number | null; top_bid: number | null; winner_label: string | null; i_won: boolean }
export interface MyAuction { id: number; title: string; status: "open" | "closed"; min_bid: number; show_highest_bid: boolean; names: MyAuctionName[] }
export interface MyMeet { id: number; title: string; starts_at: string; location: string | null; notes: string | null; tasks: ClMeetTask[]; attended: boolean }
export interface CompetitionMine {
  contingent_id: number; name: string | null; code: string | null; college_name: string; balance: number; starting_points: number; breakdown: Breakdown;
  rank: number | null; disqualified: boolean; ledger: PointsEntry[]; penalties: Penalty[]; meets: MyMeet[]; auctions: MyAuction[]; events: EventResultRow[]; event_points_hidden: boolean;
}

/** Visiting colleges: event entries, accommodation and fees. */
export interface EntryMember { member_id: number; name: string; year: number | null; phone: string | null }
export interface EventEntry {
  id: number; contingent_id: number; contingent_label: string | null; college_name: string | null; event_id: number; event_title: string; event_date: string; event_time: string | null; location: string | null;
  status: "confirmed" | "withdrawn" | "removed"; note: string | null; members: EntryMember[]; fee: number; warnings: string[];
}
export interface EnterableEvent {
  event_id: number; title: string; date: string; time: string | null; end_time: string | null; location: string | null; span_days: number; is_team_event: boolean; team_min: number | null; team_max: number | null;
  entries_per_contingent: number; entry_fee: number; entry_fee_per: "entry" | "participant"; deadline: string | null; open: boolean; closed_reason: string | null; my_entries: number;
}
export interface MyEntries { contingent_id: number; events: EnterableEvent[]; entries: EventEntry[] }
export interface AccomOption { id: number; name: string; description: string | null; capacity: number; gender_policy: "any" | "boys" | "girls"; fee_per_night: number; allocated: number; free: number }
export interface AccomSettings { enabled: boolean; closes_on: string | null; open: boolean }
export interface StayAllocation { option_id: number; option_name: string; group: "boys" | "girls" | "others"; people: number; nights: number; fee: number }
export interface StayRequest {
  id: number; contingent_id: number; contingent_label: string | null; college_name: string | null; boys: number; girls: number; others: number; people: number; arrival_date: string; departure_date: string; nights: number;
  notes: string | null; status: "requested" | "allocated" | "declined" | "cancelled"; decision_note: string | null; allocations: StayAllocation[]; unplaced: Record<string, number>; fee: number;
}
export interface MyStay { contingent_id: number; settings: AccomSettings; request: StayRequest | null }
export interface FeeSettings { registration_fee: number; fee_per_member: number; fee_instructions: string | null; fees_due_on: string | null }
export interface FeeLine { kind: "registration" | "members" | "entry" | "stay" | "adjustment"; label: string; quantity: number; unit: number; amount: number; adjustment_id: number | null }
export interface FeePayment { id: number; amount: number; received_on: string; method: string | null; reference: string | null; note: string | null }
export interface FeeStatement {
  contingent_id: number; contingent_label: string | null; college_name: string; lines: FeeLine[]; total: number; paid: number; balance: number;
  status: "no_fees" | "unpaid" | "part" | "paid" | "overpaid"; payments: FeePayment[]; due_on: string | null; instructions: string | null;
}
export interface FeeSummaryRow { contingent_id: number; contingent_label: string | null; college_name: string; total: number; paid: number; balance: number; status: FeeStatement["status"] }
export interface FeeSummary { total: number; paid: number; balance: number; rows: FeeSummaryRow[] }

/** Finance: budget, spending with approvals, and money coming in. Amounts are in rupees. */
export interface FinanceSettings { auto_approve_below: number; receipt_required_above: number | null; refund_on_cancel: boolean; refund_cutoff_days: number }
export interface FinanceCategory { id: number; name: string; kind: "income" | "expense"; position: number; used: boolean }
export interface BudgetLine {
  id: number; category_id: number; category_name: string; title: string; planned: number; committee_team_id: number | null; team_name: string | null; notes: string | null;
  pending: number; committed: number; paid: number; remaining: number; over_budget: boolean;
}
export interface SpendOptions { categories: FinanceCategory[]; lines: { id: number; title: string; category_id: number; category_name: string; team_name: string | null }[] }
export type SpendStatus = "pending" | "approved" | "rejected" | "paid" | "cancelled";
export interface SpendRequest {
  id: number; title: string; amount: number; spent_on: string; status: SpendStatus; budget_line_id: number | null; line_title: string | null; category_id: number; category_name: string;
  vendor: string | null; notes: string | null; receipts: string[]; requested_by_id: number; requested_by_name: string | null; out_of_pocket_by: string | null;
  decided_by_name: string | null; decided_at: string | null; decision_note: string | null; paid_on: string | null; paid_note: string | null; created_at: string; auto_approved: boolean;
}
export interface IncomePayment { id: number; amount: number; received_on: string; method: string | null; note: string | null }
export interface IncomeItem {
  id: number; category_id: number; category_name: string; title: string; source: string | null; sponsor_id: number | null; sponsor_name: string | null; expected: number; received: number;
  outstanding: number; status: "pledged" | "partial" | "received" | "overdue"; due_on: string | null; notes: string | null; payments: IncomePayment[];
}
export interface CategoryTotal { category_id: number; name: string; kind: "income" | "expense"; planned: number; committed: number; paid: number }
export interface TeamTotal { team_id: number | null; name: string; planned: number; committed: number; paid: number }
export interface FinanceSummary {
  income_expected: number; income_received: number; registration_income: number; college_fees_due: number; college_fees_received: number;
  budget_planned: number; pending: number; approved: number; paid: number; committed: number; cash_in: number; cash_out: number; cash_position: number;
  expected_income: number; projected_net: number; pending_requests: number; over_budget_lines: number; unbudgeted: number;
  by_category: CategoryTotal[]; by_team: TeamTotal[]; owed_to_members: { member_id: number; name: string; amount: number; expenses: number }[];
}

/** Ticketing: kinds of ticket, promo codes, quotes, waiting lists and certificates. */
export type TierStatus = "on_sale" | "not_yet" | "ended" | "sold_out" | "off";
export interface Tier {
  id: number; event_id: number; name: string; description: string | null; price: number; student_price: number | null; quantity: number | null; remaining: number | null; sold: number | null;
  sales_open_on: string | null; sales_close_on: string | null; active: boolean; status: TierStatus; position: number;
}
export interface Quote { tier_id: number | null; tier_name: string | null; price: number; discount: number; total: number; promo_description: string | null; free: boolean }
export interface PromoCode {
  id: number; code: string; description: string | null; kind: "percent" | "flat"; value: number; event_ids: number[] | null; max_uses: number | null; per_user_limit: number;
  valid_from: string | null; valid_until: string | null; students_only: boolean; active: boolean; used: number; discount_given: number; status: "live" | "not_yet" | "expired" | "used_up" | "off";
}
export interface WaitlistStatus { enabled: boolean; full: boolean; waiting: number; limit: number | null; open: boolean; mine: { position: number; status: "waiting" | "promoted" | "left" | "removed"; note: string | null } | null }
export interface WaitlistRow {
  id: number; event_id: number; event_title: string; user_name: string | null; user_email: string | null; position: number | null; status: "waiting" | "promoted" | "left" | "removed";
  team_name: string | null; ticket_tier_name: string | null; promo_code: string | null; note: string | null; created_at: string; promoted_at: string | null;
}
export interface Signatory { name: string; title: string }
export interface CertTemplate { id: number; event_id: number | null; event_title: string | null; kind: "participation" | "winner" | "appreciation"; title: string; body: string; signatories: Signatory[] }
export interface Certificate {
  id: number; code: string; kind: string; recipient_name: string; college_name: string | null; award_text: string | null; title: string; body: string; signatories: Signatory[];
  fest_name: string; event_title: string | null; issued_at: string; revoked: boolean; revoked_reason: string | null; has_account: boolean;
}
export interface CertificateCheck { valid: boolean; revoked: boolean; certificate: Certificate | null }

/** The duty roster. */
export interface ShiftPerson { member_id: number; user_id: number | null; user_name: string | null; title: string | null; arrived_at: string | null; no_show: boolean }
export interface Shift {
  id: number; title: string; event_id: number | null; event_title: string | null; committee_team_id: number | null; team_name: string | null; location: string | null;
  starts_at: string; ends_at: string; needed: number; filled: number; open_spots: number; open_signup: boolean; notes: string | null; state: "upcoming" | "now" | "over";
  people: ShiftPerson[]; mine: boolean; can_claim: boolean; can_leave: boolean; can_arrive: boolean;
}
export interface ShiftCoverage { upcoming: number; understaffed: number; open_spots: number; soon: { shift_id: number; title: string; starts_at: string; needed: number; filled: number }[]; unassigned_people: string[] }

/** Online payments. */
export interface PaymentConfig { enabled: boolean; env: "sandbox" | "production" | null }
export interface Checkout { order_id: string; payment_session_id: string; env: "sandbox" | "production"; amount: number }
export interface PaymentResult { status: "paid" | "created" | "failed" | "expired"; purpose: "registration" | "contingent_fee"; amount: number; description: string | null; event_id: number | null; event_title: string | null; fest_slug: string | null; registration_id: number | null; contingent_id: number | null }
export interface RefundRow { id: number; amount: number; status: "pending" | "done" | "failed"; reason: string | null; note: string | null; created_at: string }
export interface PaymentRow {
  id: number; order_id: string; purpose: "registration" | "contingent_fee"; description: string | null; user_name: string | null; user_email: string | null; event_id: number | null; event_title: string | null;
  contingent_id: number | null; amount: number; status: "created" | "paid" | "failed" | "expired"; method: string | null; paid_at: string | null; created_at: string; refunded: number; refundable: number; refunds: RefundRow[];
}
export interface PaymentList { collected: number; refunded: number; count: number; payments: PaymentRow[] }
