"""Limitless tournament stats: the ingest's aggregation and the API endpoint."""

import importlib.util
from datetime import date
from pathlib import Path

from fastapi.testclient import TestClient

from vgc_toolkit.main import app

spec = importlib.util.spec_from_file_location(
    "ingest_limitless", Path(__file__).resolve().parent.parent / "scripts" / "ingest_limitless.py")
ingest = importlib.util.module_from_spec(spec)
spec.loader.exec_module(ingest)

SIX_A = ("rillaboom", "incineroar", "sneasler", "garchomp", "kingambit", "whimsicott")
SIX_B = ("rillaboom", "archaludon", "pelipper", "basculegion-m", "sylveon", "farigiraf")


def team(mons, w, l, placing=None, day=date(2026, 12, 3)):
    sets = {m: {"item": "Leftovers", "ability": "X", "nature": "Jolly", "moves": ["Protect"]} for m in mons}
    return {"mons": mons, "sets": sets, "w": w, "l": l, "t": 0, "placing": placing, "day": day}


def test_resolver_megas_and_regulation_by_date():
    r = ingest.Resolver()
    assert r.resolve("froslass", "Froslassite") == "froslass-mega"
    assert r.resolve("froslass", "Focus Sash") == "froslass"
    assert r.resolve("tatsugiri-stretchy", "Tatsugirinite") == "tatsugiri-stretchy-mega"
    assert r.resolve("basculegion", None) == "basculegion-m"
    assert r.legal("heatran", "M-D") and not r.legal("heatran", "M-C")
    assert ingest.regulation_of("2026-11-30", ["M-C", "M-D"]) == "M-C"
    assert ingest.regulation_of("2026-12-01", ["M-C", "M-D"]) == "M-D"
    assert ingest.reg_end("M-C", date(2026, 12, 7)) == date(2026, 11, 30)


def test_aggregate_win_rates_teammates_and_matchups():
    a = [team(SIX_A, 6, 2, placing=1) for _ in range(10)]
    b = [team(SIX_B, 2, 6) for _ in range(10)]
    matches = [(x, y, 1.0) for x in a for y in b][:60]
    out = ingest.aggregate(a + b, matches, date(2026, 12, 1), date(2026, 12, 7), 2, ingest.Resolver())
    mons = out["pokemon"]
    assert out["teams"] == 20 and mons["rillaboom"]["usage"] == 100.0 and mons["rillaboom"]["rank"] == 1
    assert mons["sneasler"]["win_rate"] == 75.0 and mons["pelipper"]["win_rate"] == 25.0
    assert mons["sneasler"]["top_cut"] == 100.0
    mates = {m[0]: m for m in mons["sneasler"]["teammates"]}
    assert mates["incineroar"][1] == 100.0 and "pelipper" not in mates
    assert mons["pelipper"]["matchups"][0][1] == 0.0         # worst first: lost every match into team A
    assert mons["sneasler"]["matchups"][-1][1] == 100.0
    pair = next(p for p in out["pairs"] if p["mons"] == ["incineroar", "sneasler"])
    assert pair["win_rate"] == 75.0 and pair["usage"] == 50.0
    best, worst = out["sixes"]
    assert sorted(best["mons"]) == sorted(SIX_A) and best["teams"] == 10 and best["win_rate"] == 75.0
    assert best["top8"] == 10 and best["best"] == 1 and worst["top8"] == 0 and best["score"] > worst["score"]


def test_endpoint_shapes():
    c = TestClient(app)
    r = c.get("/api/tournament-stats", params={"regulation": "M-D", "window": "30d"}).json()
    assert r["regulation"] == "M-D" and "available" in r
    if r["available"]:
        top = next(iter(r["pokemon"].values()))
        assert {"usage", "win_rate", "teammates", "matchups", "trend"} <= set(top)
    assert c.get("/api/tournament-stats", params={"regulation": "M-A"}).json()["available"] is False
    assert c.get("/api/tournament-stats", params={"window": "7d"}).status_code == 422


def test_meta_sets_follow_the_regulation():
    """A regulation with its own tournament-built file uses it; others use the ladder file."""
    from vgc_toolkit.core import dataio
    assert dataio.meta_sets_path("M-B").name == "meta_sets.json"
    own = dataio.meta_sets_path("M-D")
    if own.name == "meta_sets_M-D.json":
        md = dataio.meta_sets("M-D")
        assert md["info"]["regulation"] == "M-D" and md["info"]["source"] == "tournaments"
        entry = next(iter(md["pokemon"].values()))
        assert {"name", "alignment", "spread", "item", "ability", "moves", "weight", "spread_source"} <= set(entry["sets"][0])
        assert sum(entry["sets"][0]["spread"].values()) <= 66
        r = TestClient(app).get("/api/meta/sets", params={"regulation": "M-D"}).json()
        assert r["info"]["regulation"] == "M-D"
    assert TestClient(app).get("/api/meta/sets", params={"regulation": "M-C"}).json()["info"].get("regulation") != "M-D"


def test_assumed_spreads_fit_the_nature():
    base = {"hp": 91, "atk": 90, "def": 106, "spa": 130, "spd": 106, "spe": 77}
    moves = {m: {"category": c} for m, c in [("Heat Wave", "Special"), ("Earth Power", "Special"),
                                             ("Protect", "Status"), ("Trick Room", "Status"), ("Iron Head", "Physical")]}
    fast = ingest.assumed_spread("Timid", ["Heat Wave", "Earth Power", "Protect"], base, moves)
    assert fast == {"hp": 2, "atk": 0, "def": 0, "spa": 32, "spd": 0, "spe": 32}
    slow = ingest.assumed_spread("Quiet", ["Heat Wave", "Earth Power", "Trick Room"], base, moves)
    assert slow["hp"] == 32 and slow["spa"] == 32 and slow["spe"] == 0
    wall = ingest.assumed_spread("Bold", ["Heat Wave", "Protect"], base, moves)
    assert wall["hp"] == 32 and wall["def"] == 32
    for s in (fast, slow, wall):
        assert sum(s.values()) <= 66
