API = "/api/v1"


def test_create_and_read_with_counts(client, make):
    """[R1] [T3] an organization reads back with its contact and deal counts and open value"""
    org = make.org(name="Northwind Logistics", website="https://northwind.example", industry="Logistics")
    assert org["contact_count"] == 0 and org["open_value"] == {"amount": 0, "currency": "USD"}
    contact = make.contact(org)
    make.deal(org, contact, value={"amount": 4_200_000, "currency": "USD"})
    won = make.deal(org, contact, value={"amount": 1_000_000, "currency": "USD"})
    make.patch(f"/deals/{won['id']}", {"stage": "won"})
    read = make.get(f"/organizations/{org['id']}")
    assert read["contact_count"] == 1
    assert read["deal_count"] == 2
    assert read["open_deal_count"] == 1
    assert read["open_value"] == {"amount": 4_200_000, "currency": "USD"}
    assert read["website"] == "https://northwind.example"


def test_update(client, make):
    """[T4] editing an organization changes only the fields sent"""
    org = make.org(name="Acme", industry="Retail")
    updated = make.patch(f"/organizations/{org['id']}", {"notes": "Call on Tuesdays"})
    assert updated["notes"] == "Call on Tuesdays"
    assert updated["industry"] == "Retail"
    assert updated["name"] == "Acme"


def test_name_required(client):
    """[T6] an organization needs a name"""
    for body in ({}, {"name": ""}, {"name": "   "}):
        response = client.post(f"{API}/organizations", json=body)
        assert response.status_code == 422
        assert response.json()["error"]["details"][0]["field"] == "name"
    org = client.post(f"{API}/organizations", json={"name": "Acme"}).json()
    response = client.patch(f"{API}/organizations/{org['id']}", json={"name": None})
    assert response.status_code == 422


def test_list_search_and_default_order(client, make):
    """[T1] [API] organizations list by name and search by name, industry or website without regard to case"""
    make.org(name="zeta Labs", industry="Software")
    make.org(name="Alpha Freight", industry="Logistics")
    make.org(name="Mid Corp", website="https://midcorp.example")
    names = [o["name"] for o in make.get("/organizations")["data"]]
    assert names == ["Alpha Freight", "Mid Corp", "zeta Labs"]
    assert [o["name"] for o in make.get("/organizations?q=LOGISTICS")["data"]] == ["Alpha Freight"]
    assert [o["name"] for o in make.get("/organizations?q=midcorp")["data"]] == ["Mid Corp"]
    assert make.get("/organizations?q=100%")["data"] == []


def test_missing_organization(client):
    """[API] a missing organization is a 404 not_found"""
    response = client.get(f"{API}/organizations/org_missing")
    assert response.status_code == 404
    assert response.json()["error"]["code"] == "not_found"
