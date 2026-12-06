"""Regulation M-D as released (2026-12-01, scripts/add_md_release.py): M-C plus
the official additions, the prediction tag retired, the new items and the three
Tatsugiri forms."""

import pytest
from fastapi.testclient import TestClient

from vgc_toolkit.core import dataio, teams
from vgc_toolkit.core.damage import Combatant, calculate
from vgc_toolkit.core.stats import SPSpread
from vgc_toolkit.main import app

GO_EVENT = ["latias", "latias-mega", "latios", "latios-mega", "cobalion", "terrakion", "virizion", "regieleki", "regidrago"]
NEW = ["grumpig", "flygon", "zangoose", "seviper", "kecleon", "regirock", "registeel", "regice", "porygon-z",
       "regigigas", "cryogonal", "greninja-bond", "grafaiai", "flamigo",
       "tatsugiri-droopy", "tatsugiri-droopy-mega", "tatsugiri-stretchy", "tatsugiri-stretchy-mega"]
ADDED = ["tatsugiri", "tatsugiri-mega", "heatran", "heatran-mega", "dondozo", *GO_EVENT, *NEW]
NEW_ITEMS = ["Choice Band", "Choice Specs", "Assault Vest", "Flame Orb", "Weakness Policy", "Smoke Ball",
             "Adrenaline Orb", "Mirror Herb", "Latiasite", "Latiosite", "Heatranite", "Tatsugirinite"]
PASTE = """\
Tatsugiri-Mega @ Tatsugirinite
Ability: Special Order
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


def test_md_is_published_and_the_default(client):
    r = client.get("/api/regulations").json()
    tags = {x["regulation"]: x for x in r["regulations"]}
    assert "M-D-EXP" not in tags and not tags["M-D"]["experimental"]
    assert r["default"] == dataio.DEFAULT_REGULATION == "M-D"
    assert dataio.base_regulation("M-D") == "M-D"


def test_roster_is_mc_plus_the_release(client):
    mc = {m["id"] for m in client.get("/api/pokemon", params={"regulation": "M-C"}).json()}
    md = {m["id"] for m in client.get("/api/pokemon", params={"regulation": "M-D"}).json()}
    assert md - mc == set(ADDED)
    assert mc <= md and len(md) == 375
    for pid in ADDED:
        mon = dataio.get_pokemon(pid)
        assert mon["regulations"] == ["M-D"] and "experimental" not in mon, pid
        assert dataio.get_learnset(pid)["moves"], pid


def test_three_tatsugiri_forms_share_species_stone_and_learnset():
    for form in ("tatsugiri", "tatsugiri-droopy", "tatsugiri-stretchy"):
        mega = dataio.get_pokemon(form)["mega_forms"][0]
        assert dataio.get_pokemon(mega)["abilities"] == ["Special Order"], mega
        assert dataio.get_pokemon(mega)["mega_stone"] == "Tatsugirinite"
        assert teams.species_root(form) == teams.species_root(mega) == "tatsugiri"
        assert dataio.get_learnset(mega) == dataio.get_learnset("tatsugiri")
    two = teams.import_paste("Tatsugiri @ Sitrus Berry\nAbility: Commander\nLevel: 50\n- Draco Meteor\n\n"
                             "Tatsugiri-Droopy @ Leftovers\nAbility: Commander\nLevel: 50\n- Muddy Water\n")
    assert [m.combatant.pokemon_id for m in two] == ["tatsugiri", "tatsugiri-droopy"]
    assert not teams.validate_team(two, "M-D")["valid"]          # Species Clause


def test_new_species_spot_check():
    assert dataio.get_pokemon("greninja-bond")["abilities"] == ["Battle Bond"]
    assert teams.species_root("greninja-bond") == "greninja"
    assert dataio.get_pokemon("regigigas")["abilities"] == ["Slow Start"]
    assert dataio.get_pokemon("porygon-z")["abilities"] == ["Adaptability", "Download", "Analytic"]
    assert dataio.get_pokemon("flygon")["types"] == ["Ground", "Dragon"]
    assert dataio.get_pokemon("grafaiai")["abilities"][-1] == "Prankster"
    assert dataio.get_pokemon("flamigo")["types"] == ["Flying", "Fighting"]
    for pid, move in [("regigigas", "Crush Grip"), ("grafaiai", "Doodle"), ("porygon-z", "Tri Attack"),
                      ("zangoose", "Close Combat"), ("seviper", "Glare"), ("kecleon", "Fake Out")]:
        assert move in dataio.get_learnset(pid)["moves"], (pid, move)


def test_learnsets_are_the_game_lists():
    """scripts/apply_md_datamine.py: the M-D learnsets come from the game data, not mainline."""
    sizes = {"grumpig": 83, "flygon": 78, "zangoose": 78, "seviper": 77, "kecleon": 60, "regirock": 59,
             "regice": 52, "registeel": 59, "latias": 81, "latios": 80, "porygon-z": 55, "heatran": 58,
             "regigigas": 55, "cryogonal": 46, "cobalion": 56, "terrakion": 54, "virizion": 56,
             "greninja-bond": 64, "regieleki": 43, "regidrago": 37, "grafaiai": 57, "flamigo": 49,
             "dondozo": 40, "tatsugiri": 33}
    for pid, n in sizes.items():
        ls = dataio.get_learnset(pid)
        assert len(ls["moves"]) == n, (pid, len(ls["moves"]))
        assert all(m in dataio.moves() for m in ls["moves"]), pid
        if pid != "greninja-bond":
            assert ls["source"].startswith("champions:"), pid
    has = lambda pid, mv: mv in dataio.get_learnset(pid)["moves"]
    assert has("flygon", "Dragon Dance") and has("flygon", "Tailwind") and has("flygon", "Boomburst")
    assert has("tatsugiri", "Triple Axel") and has("tatsugiri-stretchy-mega", "Dragon Dance")
    assert has("kecleon", "Trick Room") and not has("kecleon", "Recover")
    assert has("heatran", "Will-O-Wisp") and not has("heatran", "Toxic")
    assert has("dondozo", "Order Up") and not has("dondozo", "Yawn")
    assert has("regigigas", "Wide Guard") and has("porygon-z", "Conversion 2") and has("terrakion", "Double Kick")
    # Moves existing Pokemon gained with M-D (Megas and formes follow their species).
    for pid, mv in [("beedrill-mega", "Roost"), ("hydreigon", "Roost"), ("emolga", "Tailwind"), ("emboar-mega", "Slack Off"),
                    ("umbreon", "Wonder Room"), ("vaporeon", "Play Rough"), ("rotom-wash", "Psych Up"),
                    ("absol-mega-z", "Psych Up"), ("annihilape", "Psych Up")]:
        assert has(pid, mv), (pid, mv)


def test_items_new_in_md_and_carried_from_mc(client):
    items = dataio.items()
    for name in NEW_ITEMS:
        it = next(i for i in items.values() if i["name"] == name)
        assert it["regulations"] == ["M-D"] and "experimental" not in it, name
        assert dataio.item_legal(it, "M-D") and not dataio.item_legal(it, "M-C"), name
    md = {i["name"] for i in client.get("/api/items", params={"regulation": "M-D"}).json()}
    mc = {i["name"] for i in client.get("/api/items", params={"regulation": "M-C"}).json()}
    assert mc < md and md - mc == set(NEW_ITEMS)                # every M-C item carries over
    ok = teams.import_paste("Dondozo @ Assault Vest\nAbility: Unaware\nLevel: 50\n- Wave Crash\n- Order Up\n")
    assert teams.validate_team(ok, "M-D")["valid"] and not teams.validate_team(ok, "M-C")["valid"]


def test_choice_items_and_assault_vest_in_the_calc():
    target = Combatant("incineroar", spread=SPSpread(hp=32))

    def top(pid, item, move):
        return calculate(Combatant(pid, spread=SPSpread(atk=32, spa=32), item=item), target, move)["damage_range"][1]
    assert 1.4 < top("dondozo", "Choice Band", "Wave Crash") / top("dondozo", None, "Wave Crash") < 1.6
    assert 1.4 < top("tatsugiri", "Choice Specs", "Draco Meteor") / top("tatsugiri", None, "Draco Meteor") < 1.6

    def hit(item):
        d = Combatant("dondozo", spread=SPSpread(hp=32), item=item)
        return calculate(Combatant("raichu-mega-y", spread=SPSpread(spa=32)), d, "Thunderbolt")["damage_range"][1]
    assert hit("Assault Vest") < hit(None) * 0.72


def test_megas_use_engine_stats_and_their_abilities():
    tat, hea = dataio.get_pokemon("tatsugiri-mega"), dataio.get_pokemon("heatran-mega")
    assert tat["abilities"] == ["Special Order"] and tat["types"] == ["Dragon", "Water"]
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


def test_stones_are_scoped_to_md():
    items = dataio.items()
    for sid in ("tatsugirinite", "heatranite"):
        assert items[sid]["regulations"] == ["M-D"]
        assert dataio.item_legal(items[sid], "M-D") and not dataio.item_legal(items[sid], "M-C")


def test_paste_is_legal_in_md_exp_only():
    team = teams.import_paste(PASTE)
    assert teams.validate_team(team, "M-D")["valid"]
    assert not teams.validate_team(team, "M-C")["valid"]
    assert "Magma Storm" in dataio.get_learnset("heatran")["moves"]


def test_calc_models_premium_grade_and_water_compaction():
    tat = Combatant("tatsugiri-mega", spread=SPSpread(spa=32), alignment="Modest", ability="Special Order")
    hea = Combatant("heatran-mega", spread=SPSpread(hp=32), ability="Water Compaction")
    boosted = calculate(tat, hea, "Draco Meteor")
    plain = calculate(Combatant("tatsugiri-mega", spread=SPSpread(spa=32), alignment="Modest",
                                ability="Special Order", stages={"spa": 0}), hea, "Draco Meteor")
    assert boosted["damage_range"][1] > plain["damage_range"][1] * 1.4
    assert any("Special Order" in n for n in boosted["notes"])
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
        assert items[sid]["regulations"] == ["M-D"]


def test_transistor_and_dragons_maw_boost_their_type():
    def hit(pid, ability, move):
        atk = Combatant(pid, spread=SPSpread(spa=32), ability=ability)
        return calculate(atk, Combatant("incineroar"), move)["damage_range"][1]
    assert hit("regieleki", "Transistor", "Thunderbolt") > hit("regieleki", "Levitate", "Thunderbolt") * 1.25
    assert hit("regidrago", "Dragon's Maw", "Dragon Pulse") > hit("regidrago", "Levitate", "Dragon Pulse") * 1.45


def test_hp_scaling_moves_follow_the_users_hp():
    """Eruption / Water Spout / Dragon Energy: 150 x current HP / max HP (min 1)."""
    from vgc_toolkit.core.damage import Combatant, calculate, user_hp_base_power
    assert user_hp_base_power("Dragon Energy", 275, 1.0)[0] == 150
    assert user_hp_base_power("Dragon Energy", 275, 0.5)[0] == 74      # 137/275
    assert user_hp_base_power("Eruption", 200, 0.01)[0] == 1
    assert [user_hp_base_power("Reversal", 100, f)[0] for f in (1.0, 0.5, 0.3, 0.2, 0.1, 0.04)] == \
        [20, 40, 80, 100, 150, 200]
    target = Combatant("incineroar")
    full = calculate(Combatant("regidrago"), target, "Dragon Energy")
    half = calculate(Combatant("regidrago", current_hp_fraction=0.5), target, "Dragon Energy")
    low = calculate(Combatant("regidrago", current_hp_fraction=0.1), target, "Dragon Energy")
    assert full["base_power"] == 150 and not any("variable base power" in n for n in full["notes"])
    assert half["base_power"] < 76 and any("BP at" in n for n in half["notes"])
    assert max(low["rolls"]) < max(half["rolls"]) < max(full["rolls"])
    for mon, move in (("heatran", "Eruption"), ("blastoise", "Water Spout")):
        hurt = calculate(Combatant(mon, current_hp_fraction=0.25), target, move)
        assert hurt["base_power"] in (36, 37), (move, hurt["base_power"])
    # an explicit override still wins
    assert calculate(Combatant("regidrago", current_hp_fraction=0.5), target, "Dragon Energy",
                     bp_override=150)["base_power"] == 150
