API = "/api/v1"


def test_organization_required(client, make):
    """[T6] a contact needs an organization that exists, and first and last names"""
    response = client.post(f"{API}/contacts", json={"first_name": "Pat", "last_name": "Lee"})
    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["field"] == "organization_id"
    response = client.post(f"{API}/contacts", json={"first_name": "Pat", "last_name": "Lee", "organization_id": "org_nope"})
    assert response.status_code == 422
    org = make.org()
    response = client.post(f"{API}/contacts", json={"first_name": "", "last_name": "Lee", "organization_id": org["id"]})
    assert response.status_code == 422
    assert response.json()["error"]["message"] == "First name is required"


def test_status_values(client, make):
    """[T6] status is lead, qualified or customer, and defaults to lead"""
    org = make.org()
    assert make.contact(org)["status"] == "lead"
    for status in ("lead", "qualified", "customer"):
        assert make.contact(org, status=status)["status"] == status
    response = client.post(
        f"{API}/contacts", json={"first_name": "A", "last_name": "B", "organization_id": org["id"], "status": "vip"}
    )
    assert response.status_code == 422


def test_invalid_email(client, make):
    """[T6] an invalid email is rejected; a blank one is stored as none"""
    org = make.org()
    response = client.post(
        f"{API}/contacts", json={"first_name": "A", "last_name": "B", "organization_id": org["id"], "email": "nope"}
    )
    assert response.status_code == 422
    assert response.json()["error"]["details"][0] == {"field": "email", "issue": "Enter a valid email address"}
    assert make.contact(org, email="")["email"] is None
    assert make.contact(org, email="a@b.example")["email"] == "a@b.example"


def test_filters(client, make):
    """[T8] contacts filter by status and organization, together with search"""
    one, two = make.org(name="One"), make.org(name="Two")
    make.contact(one, first_name="Ann", last_name="Able", status="lead")
    make.contact(one, first_name="Bob", last_name="Baker", status="customer")
    make.contact(two, first_name="Cat", last_name="Cole", status="lead")
    names = lambda q: [c["full_name"] for c in make.get(f"/contacts{q}")["data"]]  # noqa: E731
    assert names("") == ["Ann Able", "Bob Baker", "Cat Cole"]
    assert names("?status=lead") == ["Ann Able", "Cat Cole"]
    assert names(f"?organization_id={one['id']}") == ["Ann Able", "Bob Baker"]
    assert names("?status=lead&q=cole") == ["Cat Cole"]
    assert names("?q=ann able") == ["Ann Able"]


def test_move_to_another_organization(client, make):
    """[S7] moving a contact to another organization is allowed, and their deals are flagged"""
    one, two = make.org(), make.org()
    contact = make.contact(one)
    deal = make.deal(one, contact)
    assert deal["main_contact_in_organization"] is True
    moved = make.patch(f"/contacts/{contact['id']}", {"organization_id": two["id"]})
    assert moved["organization_id"] == two["id"]
    assert moved["organization_name"] == two["name"]
    assert make.get(f"/deals/{deal['id']}")["main_contact_in_organization"] is False
