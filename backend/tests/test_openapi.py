API = "/api/v1"


def _resolve(doc, schema):
    if "$ref" in schema:
        return doc["components"]["schemas"][schema["$ref"].split("/")[-1]]
    return schema


def test_every_operation_documented(client):
    """[API] every operation has a summary, request and response examples, and its error codes"""
    doc = client.get(f"{API}/openapi.json").json()
    assert doc["servers"] == [{"url": "http://localhost:8000/api/v1", "description": "Accountable running on this computer"}]
    operations = [(path, method, op) for path, item in doc["paths"].items() for method, op in item.items()]
    assert len(operations) >= 20
    for path, method, op in operations:
        where = f"{method.upper()} {path}"
        assert op.get("summary"), where
        if "requestBody" in op:
            schema = _resolve(doc, op["requestBody"]["content"]["application/json"]["schema"])
            assert schema.get("examples"), f"{where} request example"
        for status, response in op["responses"].items():
            content = response.get("content", {}).get("application/json")
            if status.startswith("2") and content:
                assert _resolve(doc, content["schema"]).get("examples"), f"{where} {status} example"
            if status.startswith(("4", "5")):
                assert "`" in response["description"], f"{where} {status} lists its error codes"
                assert content and content.get("example"), f"{where} {status} example"
        assert "500" in op["responses"], where


def test_side_effects_documented(client):
    """[API] [S2] [S3] [S4] [D1] [D2] [D3] [A2] operations with side effects describe them"""
    paths = client.get(f"{API}/openapi.json").json()["paths"]
    assert "S4" in paths["/deals/{deal_id}"]["patch"]["description"]
    assert "S3" in paths["/deals/{deal_id}"]["patch"]["description"]
    assert "D1" in paths["/organizations/{organization_id}"]["delete"]["description"]
    assert "D2" in paths["/contacts/{contact_id}"]["delete"]["description"]
    assert "D3" in paths["/deals/{deal_id}"]["delete"]["description"]
    assert "A2" in paths["/activities"]["post"]["description"]
