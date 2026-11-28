"""The toolkit's Regulation M-D prediction (tag M-D-EXP, scripts/add_md_exp.py):
M-C plus Tatsugiri and Heatran with their Megas and the leaked abilities. It is
experimental, so it never becomes the default regulation."""

import pytest
from fastapi.testclient import TestClient

from vgc_toolkit.core import dataio, teams
from vgc_toolkit.core.damage import Combatant, calculate
from vgc_toolkit.core.stats import SPSpread
from vgc_toolkit.main import app

GO_EVENT = ["latias", "latias-mega", "latios", "latios-mega", "cobalion", "terrakion", "virizion", "regieleki", "regidrago"]
ADDED = ["tatsugiri", "tatsugiri-mega", "heatran", "heatran-mega", "dondozo", *GO_EVENT]
PASTE = """\
Tatsugiri-Mega @ Tatsugirinite
Ability: Premium Grade
Level: 50
EVs: 32 SpA / 32 Spe / 2 HP
Modest Nature
- Draco Meteor
- Muddy Water
- Icy Wind
- Protect

Heatran-Mega @ Heatranite
Ability: Water Compaction
Level: 50
EVs: 32 HP / 32 SpA / 2 SpD
Modest Nature
- Magma Storm
- Earth Power
- Flash Cannon
- Protect
"""


@pytest.fixture()
def client():
    return TestClient(app)


def test_tag_is_experimental_and_based_on_mc(client):
    r = client.get("/api/regulations").json()
    tag = next(x for x in r["regulations"] if x["regulation"] == "M-D-EXP")
    assert tag["experimental"] and tag["based_on"] == "M-C" and "predicted" in tag["label"]
    assert r["default"] == "M-C"
    assert dataio.base_regulation("M-D-EXP") == "M-C"


def test_roster_is_mc_plus_the_predictions(client):
    mc = {m["id"] for m in client.get("/api/pokemon", params={"regulation": "M-C"}).json()}
    md = {m["id"] for m in client.get("/api/pokemon", params={"regulation": "M-D-EXP"}).json()}
    assert md - mc == set(ADDED)
    assert mc <= md
    for pid in ADDED:
        mon = dataio.get_pokemon(pid)
        assert mon["regulations"] == ["M-D-EXP"] and mon["experimental"], pid


def test_megas_use_engine_stats_and_leaked_abilities():
    tat, hea = dataio.get_pokemon("tatsugiri-mega"), dataio.get_pokemon("heatran-mega")
    assert tat["abilities"] == ["Premium Grade"] and tat["types"] == ["Dragon", "Water"]
    assert tat["base"] == {"hp": 68, "atk": 65, "def": 90, "spa": 135, "spd": 125, "spe": 92}
    assert hea["abilities"] == ["Water Compaction"] and hea["types"] == ["Fire", "Steel"]
    assert hea["base"] == {"hp": 91, "atk": 120, "def": 106, "spa": 175, "spd": 141, "spe": 67}
    assert tat["mega_stone"] == "Tatsugirinite" and hea["mega_stone"] == "Heatranite"
    assert "tatsugiri-mega" in dataio.get_pokemon("tatsugiri")["mega_forms"]


def test_dondozo_and_order_up():
    don = dataio.get_pokemon("dondozo")
    assert don["types"] == ["Water"] and don["base"]["hp"] == 150
    assert don["abilities"] == ["Unaware", "Oblivious", "Water Veil"]
    assert "Order Up" in dataio.get_learnset("dondozo")["moves"]


def test_stones_are_scoped_to_the_prediction():
    items = dataio.items()
    for sid in ("tatsugirinite", "heatranite"):
        assert items[sid]["regulations"] == ["M-D-EXP"]
        assert dataio.item_legal(items[sid], "M-D-EXP") and not dataio.item_legal(items[sid], "M-C")


def test_paste_is_legal_in_md_exp_only():
    team = teams.import_paste(PASTE)
    assert teams.validate_team(team, "M-D-EXP")["valid"]
    assert not teams.validate_team(team, "M-C")["valid"]
    assert "Magma Storm" in dataio.get_learnset("heatran")["moves"]


def test_calc_models_premium_grade_and_water_compaction():
    tat = Combatant("tatsugiri-mega", spread=SPSpread(spa=32), alignment="Modest", ability="Premium Grade")
    hea = Combatant("heatran-mega", spread=SPSpread(hp=32), ability="Water Compaction")
    boosted = calculate(tat, hea, "Draco Meteor")
    plain = calculate(Combatant("tatsugiri-mega", spread=SPSpread(spa=32), alignment="Modest",
                                ability="Premium Grade", stages={"spa": 0}), hea, "Draco Meteor")
    assert boosted["damage_range"][1] > plain["damage_range"][1] * 1.4
    assert any("Premium Grade" in n for n in boosted["notes"])
    water = calculate(Combatant("rotom-wash", spread=SPSpread(spa=32)), hea, "Hydro Pump")
    assert any("Water Compaction" in n for n in water["notes"])


def test_go_event_legendaries():
    """Pokemon GO event legendaries that may join M-D: mainline abilities, engine stats, signature moves."""
    lat, los = dataio.get_pokemon("latias-mega"), dataio.get_pokemon("latios-mega")
    assert lat["types"] == ["Dragon", "Psychic"] and lat["abilities"] == ["Levitate"] and lat["mega_stone"] == "Latiasite"
    assert los["mega_of"] == "latios" and los["base"]["spa"] == 160 and los["mega_stone"] == "Latiosite"
    assert dataio.get_pokemon("regieleki")["abilities"] == ["Transistor"]
    assert dataio.get_pokemon("regidrago")["abilities"] == ["Dragon's Maw"]
    assert dataio.get_pokemon("terrakion")["types"] == ["Rock", "Fighting"]
    for pid, move in [("latias", "Mist Ball"), ("latios", "Luster Purge"), ("regieleki", "Thunder Cage"),
                      ("regidrago", "Dragon Energy"), ("cobalion", "Sacred Sword")]:
        assert move in dataio.get_learnset(pid)["moves"], (pid, move)
    items = dataio.items()
    for sid in ("latiasite", "latiosite"):
        assert items[sid]["regulations"] == ["M-D-EXP"]


def test_transistor_and_dragons_maw_boost_their_type():
    def hit(pid, ability, move):
        atk = Combatant(pid, spread=SPSpread(spa=32), ability=ability)
        return calculate(atk, Combatant("incineroar"), move)["damage_range"][1]
    assert hit("regieleki", "Transistor", "Thunderbolt") > hit("regieleki", "Levitate", "Thunderbolt") * 1.25
    assert hit("regidrago", "Dragon's Maw", "Dragon Pulse") > hit("regidrago", "Levitate", "Dragon Pulse") * 1.45
