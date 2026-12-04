"""Exporting pass holders, and the approval alert for the fest team."""

from test_fixes import user_token  # noqa: F401
from test_full import client, auth, reset_db, get_entry_pass, TestingSessionLocal  # noqa: F401
from test_ticketing import Box
from test_committee_meetings import notices_for


class TestPassExport(Box):
    def test_staff_download_pass_holders(self):
        r = client.get("/api/fests/fest-live/manage/passes.csv", headers=auth(self.owner))
        assert r.status_code == 200 and r.headers["content-type"].startswith("text/csv")
        lines = r.text.strip().splitlines()
        assert lines[0].startswith("Name,Email,College,Pass,Entered") and len(lines) == 2

    def test_students_cannot(self):
        assert client.get("/api/fests/fest-live/manage/passes.csv", headers=auth(self.student)).status_code == 403


class TestApprovalAlert(Box):
    def test_the_director_hears_once_while_the_notice_is_unread(self):
        e = self.make_event(title="Hackathon", is_paid=False, is_free=True, price=0, approval_mode="manual")
        assert self.reg(event=e).status_code == 201
        assert self.reg(event=e, token=self.student_two()).status_code == 201
        rows = notices_for("owner@test.com", kind="approval")
        assert len(rows) == 1 and rows[0][0].startswith("2 waiting for approval: Hackathon")

    def test_automatic_events_send_nothing(self):
        e = self.make_event(title="Open mic", is_paid=False, is_free=True, price=0)
        assert self.reg(event=e).status_code == 201
        assert notices_for("owner@test.com", kind="approval") == []
