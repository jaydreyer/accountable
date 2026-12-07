API = "/api/v1"


def test_default_and_walk(client, make):
    """[API] default 20, has_more and next_cursor walk the whole collection"""
    for i in range(45):
        make.org(name=f"Org {i:02d}")
    first = client.get(f"{API}/organizations").json()
    assert len(first["data"]) == 20 and first["pagination"]["has_more"] is True
    seen = []
    cursor = None
    while True:
        query = f"?limit=7&cursor={cursor}" if cursor else "?limit=7"
        page = client.get(f"{API}/organizations{query}").json()
        seen += [o["name"] for o in page["data"]]
        if not page["pagination"]["has_more"]:
            assert page["pagination"]["next_cursor"] is None
            break
        cursor = page["pagination"]["next_cursor"]
    assert seen == [f"Org {i:02d}" for i in range(45)]


def test_limits(client, make):
    """[API] the maximum is 100; over 100 or a bad cursor gives 422"""
    for i in range(3):
        make.org()
    assert client.get(f"{API}/organizations?limit=100").status_code == 200
    response = client.get(f"{API}/organizations?limit=101")
    assert response.status_code == 422
    assert response.json()["error"]["details"][0]["field"] == "limit"
    assert client.get(f"{API}/organizations?limit=0").status_code == 422
    assert client.get(f"{API}/organizations?cursor=garbage").status_code == 422
