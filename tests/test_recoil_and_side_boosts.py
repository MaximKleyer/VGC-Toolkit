"""Recoil/drain in the damage result, and the Damage Calc's per-side field boosts."""

from vgc_toolkit.core.damage import Combatant, Field, calculate, describe
from vgc_toolkit.core.stats import SPSpread

FLOETTE = Combatant("floette-eternal-mega", spread=SPSpread(hp=2, spa=32, spe=32), alignment="Timid",
                    item="Floettite")
GHOLDENGO = Combatant("gholdengo", spread=SPSpread(hp=27, def_=9, spa=17, spd=1, spe=12), alignment="Modest")


def test_light_of_ruin_recoil_is_half_the_damage_dealt():
    r = calculate(FLOETTE, GHOLDENGO, "Light of Ruin")
    lo, hi = r["damage_range"]
    assert r["recoil"]["hp"] == [(lo + 1) // 2, (hi + 1) // 2]
    assert "% recoil)" in describe(FLOETTE, GHOLDENGO, r)
    assert "recoil" not in calculate(FLOETTE, GHOLDENGO, "Moonblast")


def test_recoil_counts_only_the_hp_the_target_had():
    inc = Combatant("incineroar", spread=SPSpread(hp=32, atk=32), alignment="Adamant")
    r = calculate(inc, GHOLDENGO, "Flare Blitz")
    assert r["damage_range"][0] > r["defender_current_hp"]          # overkill
    assert r["recoil"]["hp"] == [int(r["defender_current_hp"] * 33 / 100 + 0.5)] * 2


def test_life_orb_and_rock_head_and_magic_guard():
    inc = Combatant("incineroar", spread=SPSpread(hp=32, atk=32), alignment="Adamant", item="Life Orb")
    lo_only = calculate(inc, GHOLDENGO, "Knock Off")["recoil"]["hp"]
    max_hp = inc.resolve()[2]["hp"]
    assert lo_only == [max_hp // 10] * 2
    rock = Combatant("garchomp", ability="Rock Head")
    assert "recoil" not in calculate(rock, GHOLDENGO, "Double-Edge")
    steel = Combatant("archaludon", spread=SPSpread(spa=32))
    assert calculate(steel, Combatant("garchomp"), "Steel Beam")["recoil"]["hp"] == [(steel.resolve()[2]["hp"] + 1) // 2] * 2


def test_drain_moves_report_healing():
    r = calculate(Combatant("rillaboom", spread=SPSpread(atk=32)), Combatant("garchomp"), "Drain Punch")
    lo, hi = r["damage_range"]
    assert r["drain"]["hp"] == [(lo + 1) // 2, (hi + 1) // 2]


def test_side_boosts():
    atk = Combatant("archaludon", spread=SPSpread(spa=32))
    dfn = Combatant("garchomp")
    hi = lambda move, **f: calculate(atk, dfn, move, Field(**f))["damage_range"][1]
    assert hi("Flash Cannon", steely_spirit=True) > hi("Flash Cannon") * 1.45
    assert hi("Flash Cannon", battery=True) > hi("Flash Cannon") * 1.25
    assert hi("Flash Cannon", power_spot=True) > hi("Flash Cannon") * 1.25
    assert hi("Draco Meteor", steely_spirit=True) == hi("Draco Meteor")
    elec = Combatant("raichu-mega-y", spread=SPSpread(spa=32))
    assert (calculate(elec, Combatant("incineroar"), "Thunderbolt", Field(charge=True))["damage_range"][1]
            > calculate(elec, Combatant("incineroar"), "Thunderbolt")["damage_range"][1] * 1.9)
    fire = Combatant("charizard-mega-y", spread=SPSpread(spa=32))
    assert (calculate(fire, dfn, "Heat Wave", Field(flash_fire=True))["damage_range"][1]
            > calculate(fire, dfn, "Heat Wave")["damage_range"][1] * 1.45)
    # Single Target drops the doubles spread penalty
    assert (calculate(fire, dfn, "Heat Wave", Field(is_spread=False))["damage_range"][1]
            > calculate(fire, dfn, "Heat Wave")["damage_range"][1] * 1.3)
