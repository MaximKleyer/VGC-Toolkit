"""Damage Calc extras: residual damage in KO chances, per-move overrides, Ruin
abilities, Neutralizing Gas, Aura Break, Flower Gift and weight overrides."""

import pytest
from fastapi.testclient import TestClient

from vgc_toolkit.core.damage import Combatant, Field, calculate, describe
from vgc_toolkit.core.stats import SPSpread
from vgc_toolkit.main import app

CHOMP = Combatant("garchomp", spread=SPSpread(atk=32), alignment="Adamant")
INCIN = Combatant("incineroar", spread=SPSpread(hp=32), item="Leftovers")


def hi(a, d, move, **kw):
    return calculate(a, d, move, **kw)["damage_range"][1]


def test_stealth_rock_and_leftovers_change_the_ko_count():
    plain = calculate(CHOMP, Combatant("incineroar", spread=SPSpread(hp=32)), "Dragon Claw")
    assert plain["ko_chances"].get("2hko", 0) < 100
    r = calculate(CHOMP, INCIN, "Dragon Claw", Field(stealth_rock=True))
    assert r["residual"]["hazard"] == 202 // 4          # Rock is super effective on Fire
    assert r["ko_chances"]["2hko"] == 100.0
    assert "after Stealth Rock and Leftovers recovery" in describe(CHOMP, INCIN, r)


def test_salt_cure_doubles_on_water_and_steel():
    steel = Combatant("archaludon")
    r = calculate(CHOMP, steel, "Earthquake", Field(salt_cure=True))
    hp = steel.resolve()[2]["hp"]
    assert r["residual"]["per_turn"] == hp // 4


def test_magic_guard_ignores_residual_damage():
    r = calculate(CHOMP, Combatant("incineroar", ability="Magic Guard"), "Dragon Claw", Field(stealth_rock=True, salt_cure=True))
    assert "residual" not in r


def test_hazard_breaks_focus_sash():
    sash = Combatant("whimsicott", item="Focus Sash")
    assert calculate(CHOMP, sash, "Iron Head")["ko_chances"]["1hko"] == 0.0
    assert calculate(CHOMP, sash, "Iron Head", Field(stealth_rock=True))["ko_chances"]["1hko"] > 0


def test_per_move_overrides():
    base = hi(CHOMP, INCIN, "Dragon Claw")
    assert hi(CHOMP, INCIN, "Dragon Claw", double_bp=True) > base * 1.9
    assert hi(CHOMP, INCIN, "Dragon Claw", type_override="Ground") > base * 1.9   # SE + STAB
    assert hi(CHOMP, INCIN, "Dragon Claw", category_override="Special") < base
    with pytest.raises(ValueError):
        calculate(CHOMP, INCIN, "Dragon Claw", type_override="Sound")


def test_ruin_abilities_gas_and_aura_break():
    dfn = Combatant("incineroar")
    base = hi(CHOMP, dfn, "Dragon Claw")
    assert hi(CHOMP, dfn, "Dragon Claw", field=Field(tablets_of_ruin=True)) < base * 0.8
    assert hi(CHOMP, dfn, "Dragon Claw", field=Field(sword_of_ruin=True)) > base * 1.25
    assert hi(CHOMP, dfn, "Dragon Claw", field=Field(vessel_of_ruin=True)) == base
    # Neutralizing Gas switches off Intimidate-free but damage-relevant abilities, e.g. Thick Fat
    fat = Combatant("snorlax", ability="Thick Fat")
    fire = Combatant("charizard-mega-y", spread=SPSpread(spa=32))
    assert hi(fire, fat, "Flamethrower", field=Field(neutralizing_gas=True)) > hi(fire, fat, "Flamethrower") * 1.9
    fairy = Combatant("floette-eternal-mega", spread=SPSpread(spa=32))
    aura = hi(fairy, dfn, "Moonblast", field=Field(fairy_aura=True))
    broken = hi(fairy, dfn, "Moonblast", field=Field(fairy_aura=True, aura_break=True))
    assert broken < hi(fairy, dfn, "Moonblast") < aura


def test_flower_gift_needs_sun():
    dfn = Combatant("incineroar")
    assert hi(CHOMP, dfn, "Dragon Claw", field=Field(flower_gift_attacker=True)) == hi(CHOMP, dfn, "Dragon Claw")
    assert (hi(CHOMP, dfn, "Dragon Claw", field=Field(flower_gift_attacker=True, weather="sun"))
            > hi(CHOMP, dfn, "Dragon Claw", field=Field(weather="sun")) * 1.4)


def test_weight_override_and_api():
    assert calculate(CHOMP, Combatant("incineroar", weight_kg=250), "Low Kick")["base_power"] == 120
    c = TestClient(app)
    body = {"attacker": {"pokemon_id": "garchomp"}, "defender": {"pokemon_id": "incineroar", "item": "Leftovers"},
            "move": "Dragon Claw", "double_bp": True, "type_override": "Ground",
            "field": {"stealth_rock": True, "spikes": 2}}
    r = c.post("/api/damage", json=body)
    assert r.status_code == 200 and r.json()["residual"]["hazard"] > 0
    assert c.post("/api/damage", json={**body, "category_override": "Status"}).status_code in (400, 422)
