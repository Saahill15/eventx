"""The notification centre (one feed of notices and fest announcements), email choices, and the day-before reminders."""

from datetime import datetime, timedelta

from test_fixes import user_token, user_id  # noqa: F401
from test_full import (client, auth, create_college, create_fest, create_fest_event, approve_event, get_entry_pass,  # noqa: F401
                       reset_db, verify_student, TestingSessionLocal)
from app import models, reminders


class Setup:
    def setup_method(self):
        self.admin = user_token("Admin", "admin@test.com", "admin")
        self.college_id = create_college(self.admin)
        self.owner = user_token("Owner", "owner@test.com", "organizer")
        self.fest = create_fest(self.owner, self.college_id)
        self.slug, self.fest_id = self.fest["slug"], self.fest["id"]
        self.event = create_fest_event(self.owner, self.fest_id, self.college_id, title="Robo Wars", requires_registration=True)
        approve_event(self.admin, self.event["id"])
        self.other_event = create_fest_event(self.owner, self.fest_id, self.college_id, title="Quiz", requires_registration=True)
        approve_event(self.admin, self.other_event["id"])
        self.student = user_token("Asha", "asha@test.com")
        self.outsider = user_token("Ravi", "ravi@test.com")

    def inbox(self, token, **params):
        r = client.get("/api/users/me/inbox", params=params, headers=auth(token))
        assert r.status_code == 200, r.text
        return r.json()

    def count(self, token):
        return client.get("/api/users/me/inbox/unread-count", headers=auth(token)).json()

    def register(self, token=None, event=None):
        r = client.post(f"/api/fest-events/{(event or self.event)['id']}/register", headers=auth(token or self.student))
        assert r.status_code == 201, r.text

    def announce(self, title="Venue change", event_id=None):
        r = client.post(f"/api/fests/{self.slug}/announcements", json={"title": title, "body": "Details inside.", "event_id": event_id},
                        headers=auth(self.owner))
        assert r.status_code == 201, r.text
        return r.json()


class TestTheFeed(Setup):
    def test_registration_shows_in_the_feed_with_a_link_and_counts_as_unread(self):
        get_entry_pass(self.student, self.slug)
        self.register()
        page = self.inbox(self.student)
        kinds = [i["kind"] for i in page["items"]]
        assert "registration" in kinds and "pass" in kinds
        reg = next(i for i in page["items"] if i["kind"] == "registration")
        assert reg["id"].startswith("n") and reg["source"] == "notice" and reg["group"] == "events"
        assert reg["link"] and reg["read"] is False
        assert page["unread"] == self.count(self.student)["count"] >= 2

    def test_read_unread_and_remove_one(self):
        get_entry_pass(self.student, self.slug)
        item = self.inbox(self.student)["items"][0]
        before = self.count(self.student)["count"]
        r = client.post(f"/api/users/me/inbox/{item['id']}/read", headers=auth(self.student))
        assert r.status_code == 200 and r.json()["read"] is True
        assert self.count(self.student)["count"] == before - 1
        r = client.post(f"/api/users/me/inbox/{item['id']}/unread", headers=auth(self.student))
        assert r.json()["read"] is False and self.count(self.student)["count"] == before
        assert client.delete(f"/api/users/me/inbox/{item['id']}", headers=auth(self.student)).status_code == 204
        assert item["id"] not in [i["id"] for i in self.inbox(self.student)["items"]]

    def test_someone_else_cannot_touch_my_notices(self):
        get_entry_pass(self.student, self.slug)
        item = self.inbox(self.student)["items"][0]
        assert client.post(f"/api/users/me/inbox/{item['id']}/read", headers=auth(self.outsider)).status_code == 404
        assert client.delete(f"/api/users/me/inbox/{item['id']}", headers=auth(self.outsider)).status_code == 404
        assert client.post("/api/users/me/inbox/x1/read", headers=auth(self.student)).status_code == 404

    def test_filters(self):
        get_entry_pass(self.student, self.slug)
        self.register()
        assert {i["group"] for i in self.inbox(self.student, filter="events")["items"]} == {"events"}
        assert self.inbox(self.student, filter="committee")["items"] == []
        assert client.get("/api/users/me/inbox", params={"filter": "nope"}, headers=auth(self.student)).status_code == 400

    def test_paging_with_before(self):
        get_entry_pass(self.student, self.slug)
        self.register()
        self.register(event=self.other_event)
        first = self.inbox(self.student, limit=1)
        assert len(first["items"]) == 1 and first["has_more"] is True
        rest = self.inbox(self.student, before=first["items"][0]["created_at"], limit=50)
        assert first["items"][0]["id"] not in [i["id"] for i in rest["items"]]

    def test_read_all_then_clear_read(self):
        get_entry_pass(self.student, self.slug)
        self.register()
        assert client.post("/api/users/me/inbox/read-all", headers=auth(self.student)).json()["count"] == 0
        assert self.count(self.student)["count"] == 0
        r = client.delete("/api/users/me/inbox/read", headers=auth(self.student))
        assert r.status_code == 200 and r.json()["removed"] >= 2
        assert self.inbox(self.student)["items"] == []


class TestAnnouncementsInTheFeed(Setup):
    def test_pass_holders_see_fest_announcements_and_read_all_clears_them(self):
        get_entry_pass(self.student, self.slug)
        client.post("/api/users/me/inbox/read-all", headers=auth(self.student))
        a = self.announce()
        page = self.inbox(self.student)
        item = next(i for i in page["items"] if i["source"] == "announcement")
        assert item["id"] == f"a{a['id']}" and item["read"] is False and item["fest_slug"] == self.slug
        assert self.count(self.student) == {"count": 1, "notices": 0, "announcements": 1}
        # people without a pass never see it
        assert [i for i in self.inbox(self.outsider)["items"] if i["source"] == "announcement"] == []
        assert client.post(f"/api/users/me/inbox/a{a['id']}/read", headers=auth(self.outsider)).status_code == 404
        # announcements cannot be removed or marked unread, only read
        assert client.delete(f"/api/users/me/inbox/a{a['id']}", headers=auth(self.student)).status_code == 400
        assert client.post(f"/api/users/me/inbox/a{a['id']}/unread", headers=auth(self.student)).status_code == 400
        client.post("/api/users/me/inbox/read-all", headers=auth(self.student))
        assert self.count(self.student)["count"] == 0
        assert next(i for i in self.inbox(self.student)["items"] if i["source"] == "announcement")["read"] is True

    def test_event_announcements_reach_only_people_registered_for_that_event(self):
        get_entry_pass(self.student, self.slug)
        get_entry_pass(self.outsider, self.slug)
        self.register()
        self.announce("Robo Wars moved", event_id=self.event["id"])
        mine = [i["title"] for i in self.inbox(self.student, filter="announcements")["items"]]
        theirs = [i["title"] for i in self.inbox(self.outsider, filter="announcements")["items"]]
        assert "Robo Wars moved" in mine and "Robo Wars moved" not in theirs


class TestInvitationsStayUntilAnswered(Setup):
    def test_an_open_invitation_cannot_be_removed(self):
        verify_student("asha@test.com")
        client.post(f"/api/fests/{self.slug}/members", json={"email": "asha@test.com", "role": "volunteer"}, headers=auth(self.owner))
        invites = self.inbox(self.student, filter="invites")["items"]
        assert len(invites) == 1 and invites[0]["invite_status"] == "pending"
        r = client.delete(f"/api/users/me/inbox/{invites[0]['id']}", headers=auth(self.student))
        assert r.status_code == 400
        client.post("/api/users/me/inbox/read-all", headers=auth(self.student))
        client.delete("/api/users/me/inbox/read", headers=auth(self.student))
        assert len(self.inbox(self.student, filter="invites")["items"]) == 1


class TestEmailChoices(Setup):
    def test_every_group_starts_on_and_can_be_switched(self):
        prefs = client.get("/api/users/me/email-prefs", headers=auth(self.student)).json()
        assert {g["id"] for g in prefs["groups"]} == {"events", "announcements", "competition", "committee"}
        assert all(g["on"] for g in prefs["groups"])
        r = client.put("/api/users/me/email-prefs", json={"prefs": {"events": False}}, headers=auth(self.student))
        assert r.status_code == 200
        on = {g["id"]: g["on"] for g in r.json()["groups"]}
        assert on["events"] is False and on["committee"] is True
        assert client.put("/api/users/me/email-prefs", json={"prefs": {"spam": False}}, headers=auth(self.student)).status_code == 400

    def test_switched_off_kinds_still_reach_the_bell_but_not_the_inbox(self, outbox):
        client.put("/api/users/me/email-prefs", json={"prefs": {"events": False}}, headers=auth(self.student))
        get_entry_pass(self.student, self.slug)
        self.register()
        assert [m for m in outbox if m[0] == "asha@test.com"] == []
        assert "registration" in [i["kind"] for i in self.inbox(self.student)["items"]]

    def test_with_emails_on_a_registration_is_emailed_with_its_link(self, outbox):
        get_entry_pass(self.student, self.slug)
        self.register()
        mine = [m for m in outbox if m[0] == "asha@test.com"]
        assert any("Robo Wars" in subject for _, subject, _ in mine)


class TestDayBeforeReminders(Setup):
    def move_to_tomorrow(self, event_id):
        db = TestingSessionLocal()
        tomorrow = reminders.india_today() + timedelta(days=1)
        db.query(models.Event).filter(models.Event.id == event_id).update({"date": datetime.combine(tomorrow, datetime.min.time()) + timedelta(hours=10)})
        db.commit()
        db.close()

    def run(self):
        db = TestingSessionLocal()
        try:
            return reminders.run_once(db)
        finally:
            db.close()

    def test_registered_people_hear_once(self, outbox):
        get_entry_pass(self.student, self.slug)
        self.register()
        self.move_to_tomorrow(self.event["id"])
        assert self.run() == {"events": 1, "people": 1}
        notes = [i for i in self.inbox(self.student)["items"] if i["kind"] == "reminder"]
        assert len(notes) == 1 and "Robo Wars" in notes[0]["title"]
        assert any(subject.startswith("Tomorrow: Robo Wars") for to, subject, _ in outbox if to == "asha@test.com")
        # a second run sends nothing more
        assert self.run() == {"events": 0, "people": 0}
        assert len([i for i in self.inbox(self.student)["items"] if i["kind"] == "reminder"]) == 1

    def test_events_not_tomorrow_cancelled_or_in_a_draft_fest_are_left_alone(self):
        get_entry_pass(self.student, self.slug)
        self.register()
        assert self.run() == {"events": 0, "people": 0}           # still on its original date
        self.move_to_tomorrow(self.event["id"])
        db = TestingSessionLocal()
        db.query(models.Event).filter(models.Event.id == self.event["id"]).update({"cancelled_at": datetime.utcnow()})
        db.commit()
        db.close()
        assert self.run()["events"] == 0
        db = TestingSessionLocal()
        db.query(models.Event).filter(models.Event.id == self.event["id"]).update({"cancelled_at": None})
        db.query(models.Fest).filter(models.Fest.id == self.fest_id).update({"status": models.FestStatusEnum.draft})
        db.commit()
        db.close()
        assert self.run()["events"] == 0

    def test_people_who_never_finished_paying_are_not_reminded(self):
        paid = create_fest_event(self.owner, self.fest_id, self.college_id, title="Hackathon", requires_registration=True,
                                 is_paid=True, price=199, is_free=False)
        approve_event(self.admin, paid["id"])
        get_entry_pass(self.student, self.slug)
        self.register(event=paid)
        db = TestingSessionLocal()   # as with the gateway on: the seat is held while the payment is still open
        db.query(models.EventRegistration).filter(models.EventRegistration.event_id == paid["id"]).update({"payment_status": models.RegPaymentStatusEnum.unpaid})
        db.commit()
        db.close()
        self.move_to_tomorrow(paid["id"])
        result = self.run()
        assert result == {"events": 1, "people": 0}
