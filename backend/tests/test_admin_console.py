"""The admin console's control API: lists across the platform, actions on people, passes, registrations and money, site switches, the log."""

from datetime import datetime, timedelta

from test_fixes import user_token, user_id  # noqa: F401
from test_full import (client, auth, create_college, create_fest, create_fest_event, approve_event, get_entry_pass,  # noqa: F401
                       reset_db, signup_payload, TestingSessionLocal)
from app import models


class Setup:
    def setup_method(self):
        self.admin = user_token("Admin", "admin@test.com", "admin")
        self.college_id = create_college(self.admin)
        self.owner = user_token("Owner", "owner@test.com", "organizer")
        self.fest = create_fest(self.owner, self.college_id)
        self.slug, self.fest_id = self.fest["slug"], self.fest["id"]
        self.event = create_fest_event(self.owner, self.fest_id, self.college_id, title="Robo Wars", requires_registration=True, approval_mode="manual")
        approve_event(self.admin, self.event["id"])
        self.student = user_token("Asha", "asha@test.com")
        self.asha = user_id("asha@test.com")

    def get(self, path, token=None, **params):
        r = client.get(f"/api/admin{path}", params=params, headers=auth(token or self.admin))
        assert r.status_code == 200, r.text
        return r.json()

    def post(self, path, body=None, token=None):
        return client.post(f"/api/admin{path}", json=body, headers=auth(token or self.admin))

    def audit(self, **params):
        return self.get("/audit", **params)["items"]

    def notices(self, token):
        return client.get("/api/users/me/inbox", headers=auth(token)).json()["items"]


class TestOnlyAdmins(Setup):
    def test_members_and_organisers_are_turned_away(self):
        for token in (self.student, self.owner):
            for path in ("/stats", "/fests-all", "/users-list", "/payments", "/audit", "/system", "/settings"):
                assert client.get(f"/api/admin{path}", headers=auth(token)).status_code == 403


class TestDashboardAndLists(Setup):
    def test_stats_add_up(self):
        get_entry_pass(self.student, self.slug)
        s = self.get("/stats")
        assert s["totals"]["fests"] == 1 and s["totals"]["passes"] == 1 and s["totals"]["admins"] == 1
        assert len(s["series"]) == 14 and s["week"]["passes"] == 1
        assert s["top_fests"][0]["slug"] == self.slug and s["top_fests"][0]["passes"] == 1
        assert s["settings"]["signups_open"] is True

    def test_fests_list_and_summary(self):
        get_entry_pass(self.student, self.slug)
        page = self.get("/fests-all", q="tech")
        assert page["total"] == 1 and page["items"][0]["passes"] == 1 and page["items"][0]["owners"] == ["Owner User"]
        assert self.get("/fests-all", status="draft")["total"] == 0
        s = self.get(f"/fests/{self.slug}/summary")
        assert s["counts"]["passes"] == 1 and s["events"][0]["title"] == "Robo Wars"
        assert {m["role"] for m in s["members"]} == {"owner"}

    def test_events_and_users_lists(self):
        assert self.get("/events-all", q="robo")["items"][0]["fest_slug"] == self.slug
        assert self.get("/events-all", state="cancelled")["total"] == 0
        users = self.get("/users-list", role="organizer")
        assert [u["email"] for u in users["items"]] == ["owner@test.com"]
        assert self.get("/users-list", q="asha")["total"] == 1


class TestFestControl(Setup):
    def test_take_offline_and_put_live(self):
        r = self.post(f"/fests/{self.slug}/force-status", {"status": "draft", "note": "Checking the sponsor list"})
        assert r.status_code == 200 and r.json()["status"] == "draft"
        assert client.get(f"/api/fests/{self.slug}").status_code in (403, 404)
        assert any("offline" in n["title"] for n in self.notices(self.owner))
        assert self.post(f"/fests/{self.slug}/force-status", {"status": "draft"}).status_code == 400
        assert self.post(f"/fests/{self.slug}/force-status", {"status": "live"}).json()["status"] == "live"
        actions = [a["action"] for a in self.audit(target_type="fest")]
        assert actions[:2] == ["fest.force_live", "fest.force_offline"]

    def test_cancel_and_restore_any_event(self):
        r = self.post(f"/events/{self.event['id']}/cancel", {"reason": "Venue flooded"})
        assert r.status_code == 200 and r.json()["cancel_reason"] == "Venue flooded"
        assert self.post(f"/events/{self.event['id']}/cancel", {"reason": "Again"}).status_code == 400
        assert self.audit()[0]["action"] == "event.cancel"       # the failed second try left no entry
        assert self.post(f"/events/{self.event['id']}/restore").status_code == 200


class TestPeople(Setup):
    def test_grant_and_revoke_student_status(self):
        r = self.post(f"/users/{self.asha}/student", {"verified": True})
        assert r.status_code == 200 and r.json()["verified"] is True
        r = self.post(f"/users/{self.asha}/student", {"verified": False, "note": "Fake ID"})
        assert r.json()["verified"] is False
        titles = [n["title"] for n in self.notices(self.student)]
        assert "Your student status was removed" in titles and "You are a verified student" in titles

    def test_reset_link_goes_to_their_inbox_only(self, outbox):
        r = self.post(f"/users/{self.asha}/reset-link")
        assert r.status_code == 200 and "token" not in r.text and r.json()["sent_to"] == "asha@test.com"
        assert any(to == "asha@test.com" and "reset-password?token=" in text for to, _, text in outbox)

    def test_direct_message(self, outbox):
        r = self.post(f"/users/{self.asha}/message", {"title": "About your pass", "body": "Please bring a photo ID.", "link": "/my-passes"})
        assert r.status_code == 200
        n = self.notices(self.student)[0]
        assert n["kind"] == "platform" and n["link"] == "/my-passes"
        assert any(to == "asha@test.com" for to, _, _ in outbox)
        bad = self.post(f"/users/{self.asha}/message", {"title": "Hi", "body": "Click", "link": "javascript:alert(1)"})
        assert bad.status_code == 400

    def test_admin_access_has_safeguards(self):
        me = user_id("admin@test.com")
        assert self.post(f"/users/{me}/admin", {"admin": False}).status_code == 400          # not yourself
        assert self.post(f"/users/{user_id('owner@test.com')}/admin", {"admin": True}).status_code == 400   # on a fest team
        assert self.post(f"/users/{self.asha}/admin", {"admin": True}).json()["role"] == "admin"
        assert self.post(f"/users/{self.asha}/admin", {"admin": False}).json()["role"] == "user"

    def test_last_admin_cannot_be_removed(self):
        other = user_token("Second", "second@test.com", "admin")
        second = user_id("second@test.com")
        # the second admin removes the first; then nobody may remove the second, the only one left
        assert self.post(f"/users/{user_id('admin@test.com')}/admin", {"admin": False}, token=other).status_code == 200
        db = TestingSessionLocal()
        assert db.query(models.User).filter(models.User.role == models.RoleEnum.admin).count() == 1
        db.close()
        assert self.post(f"/users/{second}/admin", {"admin": False}, token=other).status_code == 400

    def test_anonymise(self):
        get_entry_pass(self.student, self.slug)
        assert self.post(f"/users/{self.asha}/anonymise", {"confirm": "wrong@test.com"}).status_code == 400
        assert self.post(f"/users/{self.asha}/anonymise", {"confirm": "ASHA@test.com"}).status_code == 200
        db = TestingSessionLocal()
        u = db.get(models.User, self.asha)
        assert u.email is None and u.name == "Deleted user" and u.is_active is False
        assert db.query(models.FestPass).filter(models.FestPass.user_id == self.asha).count() == 1   # the fest's records stay
        db.close()
        assert client.get("/api/users/me", headers=auth(self.student)).status_code in (401, 403)
        # a fest director cannot be anonymised
        assert self.post(f"/users/{user_id('owner@test.com')}/anonymise", {"confirm": "owner@test.com"}).status_code == 400


class TestPassesAndRegistrations(Setup):
    def test_block_and_unblock_a_pass(self):
        pid = get_entry_pass(self.student, self.slug).json()["id"]
        assert self.post(f"/passes/{pid}/block", {"blocked": True, "reason": "QR shared"}).json()["status"] == "blocked"
        assert self.get("/passes", state="blocked")["total"] == 1
        assert self.post(f"/passes/{pid}/block", {"blocked": False}).json()["status"] == "approved"
        assert self.post(f"/passes/{pid}/undo-check-in").status_code == 400

    def test_decide_mark_paid_and_remove(self):
        get_entry_pass(self.student, self.slug)
        client.post(f"/api/fest-events/{self.event['id']}/register", headers=auth(self.student))
        regs = self.get("/registrations", state="pending")["items"]
        assert len(regs) == 1
        rid = regs[0]["id"]
        assert self.post(f"/registrations/{rid}/decide", {"approve": True}).json()["approval_status"] == "approved"
        assert self.post(f"/registrations/{rid}/decide", {"approve": True}).status_code == 400
        assert self.post(f"/registrations/{rid}/mark-paid").json()["payment_status"] == "paid"
        assert self.post(f"/registrations/{rid}/remove", {"reason": "Duplicate entry", "refund": False}).status_code == 200
        assert self.get("/registrations")["total"] == 0
        assert any(n["title"] == "Removed from Robo Wars" for n in self.notices(self.student))


class TestMoneyLists(Setup):
    def test_payments_list_shows_totals(self):
        page = self.get("/payments")
        assert page["total"] == 0 and page["summary"]["collected"] == 0


class TestAnnouncementsAndBroadcast(Setup):
    def test_take_down_an_announcement(self):
        a = client.post(f"/api/fests/{self.slug}/announcements", json={"title": "Hi", "body": "Hello all"}, headers=auth(self.owner)).json()
        assert self.get("/announcements")["total"] == 1
        assert client.delete(f"/api/admin/announcements/{a['id']}", headers=auth(self.admin)).status_code == 204
        assert self.get("/announcements")["total"] == 0

    def test_broadcast_to_pass_holders(self):
        get_entry_pass(self.student, self.slug)
        assert self.get("/broadcast/audience", audience="fest_passes", fest=self.slug)["count"] == 1
        assert self.get("/broadcast/audience", audience="everyone")["count"] == 2      # admins are left out
        r = self.post("/broadcast", {"audience": "fest_passes", "fest": self.slug, "title": "Gates open at 9", "body": "See you there."})
        assert r.status_code == 200 and r.json()["sent"] == 1
        assert self.notices(self.student)[0]["title"] == "Gates open at 9"
        assert self.post("/broadcast", {"audience": "fest_passes", "title": "Hello", "body": "Hello there"}).status_code == 400   # no fest picked


class TestSiteSwitches(Setup):
    def test_banner_is_public_once_on(self):
        assert client.get("/api/site").json()["banner"] is None
        assert client.put("/api/admin/settings", json={"banner": {"on": True, "text": ""}}, headers=auth(self.admin)).status_code == 400
        r = client.put("/api/admin/settings", json={"banner": {"on": True, "text": "Maintenance tonight at 11", "tone": "warn"}}, headers=auth(self.admin))
        assert r.status_code == 200
        assert client.get("/api/site").json()["banner"]["text"] == "Maintenance tonight at 11"
        assert self.audit()[0]["action"] == "site.settings"

    def test_pausing_signups(self):
        client.put("/api/admin/settings", json={"signups_open": False}, headers=auth(self.admin))
        r = client.post("/api/auth/signup", json=signup_payload("New Person", "new@test.com"))
        assert r.status_code == 503 and "paused" in r.json()["detail"]
        client.put("/api/admin/settings", json={"signups_open": True}, headers=auth(self.admin))
        assert client.post("/api/auth/signup", json=signup_payload("New Person", "new@test.com")).status_code == 200

    def test_pausing_payments_stops_new_checkouts(self):
        get_entry_pass(self.student, self.slug)
        client.post(f"/api/fest-events/{self.event['id']}/register", headers=auth(self.student))
        rid = self.get("/registrations")["items"][0]["id"]
        client.put("/api/admin/settings", json={"payments_open": False}, headers=auth(self.admin))
        r = client.post(f"/api/payments/registrations/{rid}/checkout", json={}, headers=auth(self.student))
        assert r.status_code == 503

    def test_pausing_fest_submissions(self):
        db = TestingSessionLocal()
        db.query(models.Fest).filter(models.Fest.id == self.fest_id).update({"review_status": "draft", "status": models.FestStatusEnum.draft})
        db.commit()
        db.close()
        client.put("/api/admin/settings", json={"fest_submissions_open": False}, headers=auth(self.admin))
        r = client.post(f"/api/fests/{self.slug}/submit", headers=auth(self.owner))
        assert r.status_code == 503


class TestSystemAndLogs(Setup):
    def test_system_page(self):
        s = self.get("/system")
        assert s["database"]["engine"] == "sqlite" and s["mail"]["configured"] is False

    def test_test_email_without_a_mail_service(self):
        r = self.post("/system/test-email")
        assert r.status_code == 400 and "BREVO_API_KEY" in r.json()["detail"]

    def test_run_reminders_by_hand(self):
        r = self.post("/system/run-reminders")
        assert r.status_code == 200 and r.json() == {"events": 0, "people": 0}

    def test_existing_admin_actions_are_logged_too(self):
        client.post(f"/api/admin/users/{self.asha}/active", json={"is_active": False}, headers=auth(self.admin))
        a = self.audit(target_type="user", target_id=str(self.asha))[0]
        assert a["action"] == "user.suspend" and a["admin"]["email"] == "admin@test.com"

    def test_notices_log(self):
        get_entry_pass(self.student, self.slug)
        page = self.get("/notices", q="asha")
        assert page["total"] >= 1 and page["items"][0]["user"]["email"] == "asha@test.com"

    def test_user_activity(self):
        get_entry_pass(self.student, self.slug)
        act = self.get(f"/users/{self.asha}/activity")
        assert len(act["passes"]) == 1 and act["passes"][0]["fest_slug"] == self.slug
