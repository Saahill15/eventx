"""Working the gate without internet: the list a phone saves, and sending the entries in later."""

import hashlib
from datetime import datetime, timedelta, timezone

from test_flows import Setup
from test_full import client, auth, create_fest_event, get_entry_pass, reset_db  # noqa: F401

sha = lambda code: hashlib.sha256(code.encode()).hexdigest()


def entry(code, n=1, event_id=None, minutes_ago=5):
    at = (datetime.now(timezone.utc) - timedelta(minutes=minutes_ago)).isoformat()
    return {"id": f"entry-{n:04d}", "qr_code": code, "event_id": event_id, "at": at}


class TestRoster(Setup):
    def test_volunteer_gets_hashed_codes_and_no_contact_details(self):
        r = client.get(f"/api/fests/{self.slug}/gate/roster", headers=auth(self.volunteer))
        assert r.status_code == 200
        body = r.json()
        assert body["can_undo"] is False
        row = next(p for p in body["passes"] if sha(self.code) in p["code_hashes"])
        assert row["name"] == "Student User" and row["blocked"] is False and row["checked_in_at"] is None
        assert self.code not in r.text and "student@test.com" not in r.text

    def test_outsiders_cannot_download_it(self):
        assert client.get(f"/api/fests/{self.slug}/gate/roster", headers=auth(self.other)).status_code == 403

    def test_registrations_are_listed(self):
        event = create_fest_event(self.owner, self.fest["id"], self.college_id, requires_registration=True, approval_mode="auto")
        client.post(f"/api/fest-events/{event['id']}/register", headers=auth(self.student))
        body = client.get(f"/api/fests/{self.slug}/gate/roster", headers=auth(self.owner)).json()
        row = next(p for p in body["passes"] if sha(self.code) in p["code_hashes"])
        assert row["events"] == [{"event_id": event["id"], "state": "ok", "attended": False}]
        assert body["can_undo"] is True


class TestSync(Setup):
    def send(self, *entries, who=None):
        r = client.post(f"/api/fests/{self.slug}/gate/sync", json={"entries": list(entries)}, headers=auth(who or self.volunteer))
        assert r.status_code == 200, r.text
        return r.json()["results"]

    def test_entry_is_saved_with_the_time_it_happened(self):
        e = entry(self.code, minutes_ago=90)
        assert self.send(e)[0]["outcome"] == "saved"
        found = client.get(f"/api/fests/{self.slug}/gate/lookup", params={"code": self.code}, headers=auth(self.owner)).json()
        assert found["checked_in"] is True
        assert found["checked_in_at"][:16] == e["at"][:16]

    def test_sending_the_same_entry_again_is_not_a_clash(self):
        e = entry(self.code)
        self.send(e)
        assert self.send(e)[0]["outcome"] == "saved"

    def test_two_phones_admitting_one_pass_is_reported(self):
        results = self.send(entry(self.code, 2, minutes_ago=1), entry(self.code, 1, minutes_ago=10))
        assert {r["id"]: r["outcome"] for r in results} == {"entry-0001": "saved", "entry-0002": "duplicate"}
        assert self.send(entry(self.code, 3), who=self.owner)[0]["outcome"] == "duplicate"

    def test_a_bad_entry_does_not_stop_the_others(self):
        results = self.send(entry("not-a-real-code-1234", 1, minutes_ago=10), entry(self.code, 2))
        assert [r["outcome"] for r in results] == ["rejected", "saved"]

    def test_event_attendance_syncs_by_the_same_rules(self):
        event = create_fest_event(self.owner, self.fest["id"], self.college_id, requires_registration=True, approval_mode="auto")
        client.post(f"/api/fest-events/{event['id']}/register", headers=auth(self.student))
        outsider = get_entry_pass(self.other, self.slug).json()["qr_code"]
        e = entry(self.code, 1, event["id"])
        assert self.send(e)[0]["outcome"] == "saved"
        assert self.send(e)[0]["outcome"] == "saved"
        assert self.send(entry(self.code, 2, event["id"], minutes_ago=1))[0]["outcome"] == "duplicate"
        refused = self.send(entry(outsider, 3, event["id"]))[0]
        assert refused["outcome"] == "rejected" and "not registered" in refused["message"]

    def test_outsiders_cannot_send_entries(self):
        r = client.post(f"/api/fests/{self.slug}/gate/sync", json={"entries": [entry(self.code)]}, headers=auth(self.other))
        assert r.status_code == 403
