import json
from datetime import date

from corpus.ingest.edgar import store_raw, upsert_entity
from corpus.normalize.concept_map import load_concept_map
from corpus.normalize.normalizer import normalise, parse_companyfacts
from corpus.statements.selection import load_facts


def row(val, start, end, filed, accn, form="10-K"):
    r = {"val": val, "end": end, "filed": filed, "accn": accn, "form": form}
    if start:
        r["start"] = start
    return r


DOC = {"facts": {"us-gaap": {
    "Revenues": {"units": {"USD": [
        row(100, "2022-01-01", "2022-12-31", "2023-02-15", "A1"),
        row(100, "2022-01-01", "2022-12-31", "2024-02-15", "A2"),   # comparative, same value
        row(25, "2022-10-01", "2022-12-31", "2023-02-15", "A1"),    # quarter: dropped
        row(90, "2022-01-01", "2022-12-31", "2022-11-01", "Q", "10-Q"),  # not annual form
    ]}},
    "NetIncomeLoss": {"units": {"USD": [
        row(10, "2022-01-01", "2022-12-31", "2023-02-15", "A1"),
        row(12, "2022-01-01", "2022-12-31", "2024-02-15", "A2"),    # restated
    ]}},
    "Assets": {"units": {"USD": [row(500, None, "2022-12-31", "2023-02-15", "A1")]}},
    "SomeCustomTag": {"units": {"USD": [row(1, None, "2022-12-31", "2023-02-15", "A1")]}},
}}}


def test_concept_map_loads_and_is_versioned():
    cmap = load_concept_map()
    assert cmap.version
    assert "revenue" in cmap.concepts


def test_parse_keeps_annual_10k_only():
    facts = parse_companyfacts(DOC, load_concept_map())
    rev = [f for f in facts if f.concept == "revenue"]
    assert len(rev) == 2 and all(f.value == 100 for f in rev)
    assert not any(f.raw_tag == "SomeCustomTag" for f in facts)


def _load(session, tmp_path):
    ent = upsert_entity(session, "0000000001", "Test Co", "TST", None)
    rec = store_raw(session, tmp_path, "edgar_companyfacts", "https://data.sec.gov/x",
                    json.dumps(DOC).encode())
    return ent, rec


def test_normalise_is_idempotent(session, tmp_path):
    ent, rec = _load(session, tmp_path)
    first = normalise(session, ent.id, rec)
    second = normalise(session, ent.id, rec)
    again = store_raw(session, tmp_path, "edgar_companyfacts", "https://data.sec.gov/x",
                      json.dumps(DOC).encode())
    assert first == 5 and second == 0 and again.id == rec.id


def test_as_of_picks_point_in_time_value(session, tmp_path):
    ent, rec = _load(session, tmp_path)
    normalise(session, ent.id, rec)
    end = date(2022, 12, 31)
    early = load_facts(session, ent.id, date(2023, 6, 1))
    late = load_facts(session, ent.id, date(2024, 6, 1))
    assert early[("net_income", end)].value == 10
    assert late[("net_income", end)].value == 12 and late[("net_income", end)].restated
    assert not late[("revenue", end)].restated
    assert ("net_income", end) not in load_facts(session, ent.id, date(2023, 1, 1))
