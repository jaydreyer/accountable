API = "/api/v1"


def test_newest_first(make):
    """[R4] activities list newest first"""
    contact = make.contact()
    make.activity(contact_id=contact["id"], description="Old", occurred_at="2026-11-01T10:00:00Z")
    make.activity(contact_id=contact["id"], description="New", occurred_at="2026-12-01T10:00:00Z")
    make.activity(contact_id=contact["id"], description="Middle", occurred_at="2026-11-15T10:00:00Z")
    assert [a["description"] for a in make.get(f"/activities?contact_id={contact['id']}")["data"]] == [
        "New",
        "Middle",
        "Old",
    ]


def test_deal_fills_in_contact(make):
    """[A2] an activity with only deal_id links to the deal's main contact too"""
    deal = make.deal()
    activity = make.activity(deal_id=deal["id"], type="call", description="Call about rollout dates")
    assert activity["contact_id"] == deal["main_contact_id"]
    assert activity["deal_name"] == deal["name"]
    assert [a["id"] for a in make.get(f"/activities?contact_id={deal['main_contact_id']}")["data"]] == [activity["id"]]


def test_contact_activity(make):
    """[A2] an activity logged on a contact links to that contact only"""
    contact = make.contact()
    activity = make.activity(contact_id=contact["id"], type="email", description="Sent case studies")
    assert activity["deal_id"] is None
    assert activity["contact_name"] == contact["full_name"]


def test_needs_contact_or_deal_and_description(client, make):
    """[A1] an activity needs a contact or deal, a description and a type"""
    response = client.post(f"{API}/activities", json={"type": "note", "description": "Orphan"})
    assert response.status_code == 422
    contact = make.contact()
    response = client.post(f"{API}/activities", json={"type": "note", "description": "", "contact_id": contact["id"]})
    assert response.status_code == 422
    response = client.post(f"{API}/activities", json={"type": "meeting", "description": "x", "contact_id": contact["id"]})
    assert response.status_code == 422
    response = client.post(f"{API}/activities", json={"type": "stage_change", "description": "x", "contact_id": contact["id"]})
    assert response.status_code == 422


def test_occurred_at_defaults_to_now(make):
    """[A1] when it happened defaults to now"""
    contact = make.contact()
    activity = make.activity(contact_id=contact["id"])
    assert activity["occurred_at"].startswith("2026-12-06T15:00")


def test_stage_change_read_only(client, make):
    """[R5] edit and delete of a stage change return 409 activity_read_only"""
    deal = make.deal()
    make.patch(f"/deals/{deal['id']}", {"stage": "qualified"})
    [entry] = make.get(f"/activities?deal_id={deal['id']}")["data"]
    response = client.patch(f"{API}/activities/{entry['id']}", json={"description": "Changed"})
    assert response.status_code == 409
    assert response.json()["error"]["code"] == "activity_read_only"
    response = client.delete(f"{API}/activities/{entry['id']}")
    assert response.status_code == 409
    assert len(make.get(f"/activities?deal_id={deal['id']}")["data"]) == 1


def test_edit_and_delete(client, make):
    """[R5] notes, calls and emails can be edited and deleted"""
    contact = make.contact()
    activity = make.activity(contact_id=contact["id"])
    edited = make.patch(f"/activities/{activity['id']}", {"description": "Edited", "type": "call"})
    assert (edited["description"], edited["type"]) == ("Edited", "call")
    assert client.delete(f"{API}/activities/{activity['id']}").status_code == 204
    assert client.get(f"{API}/activities/{activity['id']}").status_code == 404


def test_follow_up_filters_and_mark_done(make):
    """[A3] follow-ups stay open until marked done; filters find open ones before a date"""
    contact = make.contact()
    early = make.activity(contact_id=contact["id"], description="Early", follow_up_date="2026-12-01")
    make.activity(contact_id=contact["id"], description="Later", follow_up_date="2026-12-20")
    make.activity(contact_id=contact["id"], description="No follow-up")
    open_ = lambda q="": [a["description"] for a in make.get(f"/activities?has_open_follow_up=true{q}")["data"]]  # noqa: E731
    assert sorted(open_()) == ["Early", "Later"]
    assert open_("&follow_up_before=2026-12-10") == ["Early"]
    done = make.patch(f"/activities/{early['id']}", {"is_follow_up_done": True})
    assert done["is_follow_up_done"] is True
    assert open_() == ["Later"]
    make.patch(f"/activities/{early['id']}", {"is_follow_up_done": False})
    assert sorted(open_()) == ["Early", "Later"]
