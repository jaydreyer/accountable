API = "/api/v1"


def test_stages_match_s1(client):
    """[S1] /stages gives the stages in order with labels, usual probabilities and open flags"""
    data = client.get(f"{API}/stages").json()["data"]
    assert [(s["id"], s["label"], s["default_probability"], s["is_open"]) for s in data] == [
        ("new", "New", 10, True),
        ("qualified", "Qualified", 25, True),
        ("proposal", "Proposal", 50, True),
        ("negotiation", "Negotiation", 75, True),
        ("won", "Won", 100, False),
        ("lost", "Lost", 0, False),
    ]
