import pytest

from accountable.crm.routers.search import LONGEST, SHOWN, search_text

SEARCH = "/api/search"


def found(api, text: str) -> dict:
    reply = api.get(SEARCH, params={"q": text})
    assert reply.status_code == 200
    return reply.json()


def names(reply: dict, group: str) -> list[str]:
    return [match["name"] for match in reply[group]["matches"]]


def test_finds_any_part_of_a_name_in_any_case(api, make):
    make.organization("Harbor & Pine", industry="Hospitality")
    assert names(found(api, "harb"), "organizations") == ["Harbor & Pine"]
    assert names(found(api, "PINE"), "organizations") == ["Harbor & Pine"]
    assert names(found(api, "or & p"), "organizations") == ["Harbor & Pine"]


def test_finds_accented_letters_in_any_case(api, make):
    make.contact("ZOË Hart")
    make.contact("Straße Ltd buyer")
    assert names(found(api, "zoë"), "contacts") == ["ZOË Hart"]
    # casefold, unlike lower, finds ß from "ss".
    assert names(found(api, "STRASSE"), "contacts") == ["Straße Ltd buyer"]


@pytest.mark.parametrize("text", ["%", "_", "\\"])
def test_wildcard_characters_match_only_themselves(api, make, text):
    make.organization("Plain Name")
    make.organization(f"100{text} Growth")
    assert names(found(api, text), "organizations") == [f"100{text} Growth"]


def test_names_that_start_with_the_text_come_first_then_name_order(api, make):
    for name in ["Northwind Harbor", "Harbor & Pine", "Alpha Harbor", "harbor lights"]:
        make.organization(name)
    assert names(found(api, "harbor"), "organizations") == [
        "Harbor & Pine",
        "harbor lights",
        "Alpha Harbor",
        "Northwind Harbor",
    ]


def test_shows_five_at_most_with_the_full_counts(api, make):
    organization = make.organization("Kestrel Group")
    contact = make.contact("Kestrel buyer", organization_id=organization)
    for number in range(7):
        make.deal(f"Kestrel deal {number}", organization_id=organization, main_contact_id=contact)
    reply = found(api, "kestrel")
    assert reply["deals"]["total"] == 7
    assert len(reply["deals"]["matches"]) == SHOWN
    assert reply["organizations"]["total"] == 1
    assert reply["contacts"]["total"] == 1


def test_each_match_carries_what_the_list_shows(api, make):
    organization = make.organization("Harbor & Pine", industry="Hospitality")
    contact = make.contact("Sam Harbison", organization_id=organization)
    deal = make.deal(
        "Harbor renewal", organization_id=organization, main_contact_id=contact, value=36000, stage="proposal"
    )
    reply = found(api, "harb")
    assert reply["organizations"]["matches"] == [
        {"id": organization, "name": "Harbor & Pine", "industry": "Hospitality"}
    ]
    assert reply["contacts"]["matches"] == [
        {"id": contact, "name": "Sam Harbison", "organization_name": "Harbor & Pine"}
    ]
    assert reply["deals"]["matches"] == [
        {
            "id": deal,
            "name": "Harbor renewal",
            "organization_name": "Harbor & Pine",
            "value": 36000,
            "stage": "proposal",
        }
    ]


def test_a_record_without_an_organization_is_still_found(api, make):
    make.contact("Lone Wolf")
    assert found(api, "wolf")["contacts"]["matches"][0]["organization_name"] is None


@pytest.mark.parametrize("text", ["", "   ", "\t"])
def test_empty_text_returns_nothing(api, make, text):
    make.organization("Harbor & Pine")
    reply = found(api, text)
    for group in ("organizations", "contacts", "deals"):
        assert reply[group] == {"total": 0, "matches": []}


def test_no_q_at_all_returns_nothing(api, make):
    make.organization("Harbor & Pine")
    assert api.get(SEARCH).json()["organizations"]["total"] == 0


def test_text_past_the_limit_is_cut(api, make):
    long_name = "x" * LONGEST
    make.organization(long_name)
    # The extra characters are cut, so this still finds the name.
    assert names(found(api, long_name + "something else"), "organizations") == [long_name]


def test_search_text_is_trimmed_cut_and_casefolded():
    assert search_text("  Harb  ") == "harb"
    assert search_text("A" * (LONGEST + 5)) == "a" * LONGEST
    assert search_text("Straße") == "strasse"
