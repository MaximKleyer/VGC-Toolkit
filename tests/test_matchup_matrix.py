"""Threat Scan's Matchups mode: your Pokemon against the common sets, both ways."""
from fastapi.testclient import TestClient

from vgc_toolkit.core import dataio, matchup_matrix as mm
from vgc_toolkit.core.damage import Combatant, Field, calculate
from vgc_toolkit.core.stats import SPSpread
from vgc_toolkit.main import app

REG = "M-D"


def heatran():
    return {"combatant": Combatant("heatran", spread=SPSpread(hp=2, spa=32, spe=32), alignment="Modest",
                                   ability="Flash Fire", item="Shuca Berry"),
            "moves": ["Earth Power", "Flash Cannon", "Heat Wave", "Protect"]}


def test_verdict_reads_the_trade():
    assert mm._verdict(1, 2, "them") == "win"          # fewer hits wins even when slower
    assert mm._verdict(2, 2, "you") == "win" and mm._verdict(2, 2, "them") == "lose"
    assert mm._verdict(2, 2, "tie") == "even"
    assert mm._verdict(None, 3, "you") == "lose" and mm._verdict(3, None, "them") == "win"
    assert mm._verdict(None, None, "you") == "neutral"


def test_matrix_covers_the_top_pokemon_with_both_directions():
    out = mm.matchup_matrix([heatran()], REG, top_n=20)
    pool = dataio.meta_sets(REG)["pokemon"]
    top = sorted((p for p in pool if pool[p].get("sets")), key=lambda p: -pool[p]["usage"])[:20]
    assert [o["id"] for o in out["opponents"]] == top and out["members"][0]["name"] == "Heatran"
    for o in out["opponents"]:
        assert len(o["sets"]) == len(pool[o["id"]]["sets"])
        for s in o["sets"]:
            d = s["vs"][0]
            assert {l["move"] for l in d["mine"]} == {"Earth Power", "Flash Cannon", "Heat Wave"}   # Protect is not a line
            assert d["first"] in ("you", "them", "tie") and d["verdict"] in ("win", "even", "lose", "neutral")
            assert all(l["pct_range"] is None or l["pct_range"][0] <= l["pct_range"][1] for l in d["mine"] + d["theirs"])


def test_lines_match_the_damage_calc():
    out = mm.matchup_matrix([heatran()], REG, opponents=["incineroar"])
    s = out["opponents"][0]["sets"][0]
    theirs = Combatant("incineroar", spread=SPSpread.from_dict(s["spread"]), alignment=s["alignment"],
                       ability=s["ability"], item=s["item"])
    r = calculate(heatran()["combatant"], theirs, "Earth Power", Field())
    line = next(l for l in s["vs"][0]["mine"] if l["move"] == "Earth Power")
    assert line["pct_range"] == r["pct_range"] and line["ko"] == r["ko_chances"] and line["eff"] == 2.0


def test_speed_options_change_who_moves_first():
    base = mm.matchup_matrix([heatran()], REG, opponents=["incineroar"])["opponents"][0]["sets"][0]["vs"][0]
    room = mm.matchup_matrix([heatran()], REG, opponents=["incineroar"], trick_room=True)["opponents"][0]["sets"][0]["vs"][0]
    wind = mm.matchup_matrix([heatran()], REG, opponents=["incineroar"], their_tailwind=True)["opponents"][0]["sets"][0]["vs"][0]
    assert base["my_speed"] > base["their_speed"] and base["first"] == "you"
    assert room["first"] == "them"
    assert wind["their_speed"] == base["their_speed"] * 2


def test_ability_weather_is_assumed_up():
    zard = {"combatant": Combatant("charizard-mega-y", spread=SPSpread(spa=32, spe=32), alignment="Timid"),
            "moves": ["Heat Wave"]}
    d = mm.matchup_matrix([zard], REG, opponents=["rillaboom"])["opponents"][0]["sets"][0]["vs"][0]
    assert d["weather"] == "sun" and d["terrain"] == "grassy"


def test_endpoint():
    c = TestClient(app)
    body = {"team": [{"pokemon": {"pokemon_id": "heatran", "spread": {"hp": 2, "spa": 32, "spe": 32},
                                  "alignment": "Modest", "item": "Shuca Berry"},
                      "moves": ["Earth Power", "Heat Wave"]}], "regulation": REG, "top_n": 5}
    r = c.post("/api/matchup/matrix", json=body)
    assert r.status_code == 200 and len(r.json()["opponents"]) == 5
    assert c.post("/api/matchup/matrix", json={**body, "opponents": ["not-a-pokemon"]}).json()["missing"] == ["not-a-pokemon"]
    bad = {**body, "team": [{"pokemon": {"pokemon_id": "missingno"}, "moves": []}]}
    assert c.post("/api/matchup/matrix", json=bad).status_code == 404
