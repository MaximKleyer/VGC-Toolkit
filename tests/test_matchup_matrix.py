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


# ---------- switch-in effects ----------

def _mon(pid, ability=None, item=None, **sp):
    return Combatant(pid, spread=SPSpread(**sp), alignment="Adamant", ability=ability, item=item)


def _vs_incineroar(mine, moves, **kw):
    """The duel against an Intimidate Incineroar set from the meta sets."""
    out = mm.matchup_matrix([{"combatant": mine, "moves": moves}], REG, opponents=["incineroar"], **kw)
    s = next(x for x in out["opponents"][0]["sets"] if x["ability"] == "Intimidate")
    return s, s["vs"][0]


def test_intimidate_lowers_physical_damage_and_can_be_switched_off():
    garchomp = _mon("garchomp", ability="Rough Skin", atk=32, spe=32)
    s, on = _vs_incineroar(garchomp, ["Earthquake"])
    _, off = _vs_incineroar(garchomp, ["Earthquake"], entry_effects=False)
    theirs = Combatant("incineroar", spread=SPSpread.from_dict(s["spread"]), alignment=s["alignment"],
                       ability=s["ability"], item=s["item"])
    dropped = calculate(Combatant("garchomp", spread=SPSpread(atk=32, spe=32), alignment="Adamant",
                                  ability="Rough Skin", stages={"atk": -1}), theirs, "Earthquake", Field())
    assert on["mine"][0]["pct_range"] == dropped["pct_range"] < off["mine"][0]["pct_range"]
    assert any("Intimidate" in e and "Attack -1" in e for e in on["effects"]) and off["effects"] == []


def test_intimidate_answers():
    stages = lambda c: mm._entry_effects(c, _mon("incineroar", ability="Intimidate"))[0].stages
    assert stages(_mon("kingambit", ability="Defiant")) == {"atk": 1}
    assert stages(_mon("milotic", ability="Competitive")) == {"atk": -1, "spa": 2}
    assert stages(_mon("milotic", ability="Competitive", item="White Herb")) == {"atk": 0, "spa": 2}
    assert stages(_mon("metagross", ability="Clear Body")) == {}
    assert stages(_mon("garchomp", ability="Rough Skin", item="Clear Amulet")) == {}
    assert stages(_mon("mabosstiff", ability="Guard Dog")) == {"atk": 1}
    assert stages(_mon("serperior", ability="Contrary")) == {"atk": 1}
    mine, theirs, _, notes = mm._entry_effects(_mon("corviknight", ability="Mirror Armor"), _mon("incineroar", ability="Intimidate"))
    assert mine.stages == {} and theirs.stages == {"atk": -1} and "bounced" in notes[0]
    # and it works the other way round: your Intimidate into their Defiant
    mine, theirs, _, _ = mm._entry_effects(_mon("incineroar", ability="Intimidate"), _mon("kingambit", ability="Defiant"))
    assert theirs.stages == {"atk": 1} and mine.stages == {}


def test_download_aura_unnerve_and_cloud_nine():
    wall = Combatant("milotic", spread=SPSpread(hp=32, spd=32), alignment="Calm")     # Def lower than Sp. Def
    mine, _, _, notes = mm._entry_effects(_mon("porygon-z", ability="Download"), wall)
    assert mine.stages == {"atk": 1} and "Download" in notes[0]
    _, _, flags, _ = mm._entry_effects(_mon("garchomp"), _mon("floette-eternal-mega", ability="Fairy Aura"))
    assert flags == {"fairy_aura": True}
    mine, theirs, _, notes = mm._entry_effects(_mon("heatran", ability="Flash Fire", item="Shuca Berry"),
                                               _mon("tyranitar", ability="Unnerve"))
    assert mine.item is None and "Shuca Berry" in notes[0]
    sun = mm._duel(_mon("charizard-mega-y"), ["Heat Wave"], _mon("milotic", ability="Cloud Nine"), ["Surf"], False, False, False)
    assert sun["weather"] == "none" and any("Cloud Nine" in e for e in sun["effects"])
