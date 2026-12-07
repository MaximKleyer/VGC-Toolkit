"""The playbook checks on a Trick Room team and on a deliberately bad team,
plus Megas pasted as base form + stone and self speed control (Speed Boost,
Unburden, speed-boosting moves)."""

import pytest

from vgc_toolkit.core import playbook, teams

GOLISOPOD_TR = """\
Golisopod-Mega @ Golisopodite
Ability: Battle Armor
Level: 50
EVs: 32 HP / 32 Atk / 2 SpD
Brave Nature
- First Impression
- Iron Head
- Close Combat
- Rock Slide

Farigiraf @ Sitrus Berry
Ability: Armor Tail
Level: 50
EVs: 29 HP / 21 Def / 16 SpD
Sassy Nature
- Trick Room
- Psychic
- Helping Hand
- Protect

Sinistcha @ Colbur Berry
Ability: Heatproof
Level: 50
EVs: 32 HP / 14 Def / 20 SpD
Relaxed Nature
- Matcha Gotcha
- Rage Powder
- Trick Room
- Protect

Tyranitar @ Life Orb
Ability: Sand Stream
Level: 50
EVs: 32 HP / 32 Atk / 2 SpD
Brave Nature
- Rock Slide
- Crunch
- Low Kick
- Protect

Primarina @ Expert Belt
Ability: Liquid Voice
Level: 50
EVs: 32 HP / 32 SpA / 2 SpD
Quiet Nature
- Hyper Voice
- Moonblast
- Icy Wind
- Protect

Azumarill @ Mystic Water
Ability: Huge Power
Level: 50
EVs: 32 HP / 32 Atk / 2 SpD
Brave Nature
- Aqua Jet
- Play Rough
- Liquidation
- Protect
"""

FIRE_STACK = """\
Charizard-Mega-Y @ Charizardite Y
Ability: Drought
Level: 50
EVs: 32 HP / 32 SpA / 2 Spe
Modest Nature
- Heat Wave
- Solar Beam
- Weather Ball
- Protect

Incineroar @ Sitrus Berry
Ability: Intimidate
Level: 50
EVs: 32 HP / 20 Def / 14 SpD
Impish Nature
- Fake Out
- Flare Blitz
- Parting Shot
- Protect

Torkoal @ Sitrus Berry
Ability: Drought
Level: 50
EVs: 32 HP / 32 SpA / 2 Def
Quiet Nature
- Eruption
- Heat Wave
- Protect
- Helping Hand

Arcanine-Hisui @ Focus Sash
Ability: Rock Head
Level: 50
EVs: 32 Atk / 32 Spe / 2 HP
Jolly Nature
- Flare Blitz
- Head Smash
- Extreme Speed
- Protect
"""


def _checks(result):
    return {c["id"]: c for c in result["checks"]}


def test_golisopod_trick_room_team_passes_the_hard_trick_room_recipe():
    team = teams.import_paste(GOLISOPOD_TR)
    result = playbook.analyze(team, "M-C", top_n=12)
    checks = _checks(result)
    assert result["speed"]["primary"] == "Trick Room"
    assert "priority" in result["speed"]["backups"]
    roles = {m["name"]: m["role"] for m in result["members"]}
    assert roles["Farigiraf"] == "support" and roles["Sinistcha"] == "support"
    assert sum(1 for r in roles.values() if r != "support") == 4
    assert checks["damage-dealers"]["status"] == "pass"
    assert checks["support-count"]["status"] == "pass"
    assert checks["megas"]["status"] == "pass"
    assert checks["tr-setters"]["status"] == "pass"          # two setters
    assert checks["tr-fake-out"]["status"] == "pass"         # Armor Tail
    assert checks["tr-support"]["status"] == "pass"          # Rage Powder
    assert checks["item-clause"]["status"] == "pass"
    assert checks["offensive-items"]["status"] == "pass"     # Life Orb, Expert Belt, Mystic Water
    assert checks["type-count"]["status"] == "pass"
    assert checks["mix"]["status"] == "pass"
    # Every attacker meets the playbook's floors with these sets.
    assert all(c["status"] == "pass" for cid, c in checks.items() if cid.startswith("stat-"))
    # Kingambit is the top threat and the team has answers for it.
    kingambit = next(r for r in result["threats"] if r["id"] == "kingambit")
    assert len(kingambit["answers"]) >= 2
    ws = result["worksheet"]["markdown"]
    assert "Speed control plan" in ws and "Trick Room" in ws and "| 1 | Mega Golisopod" in ws


def test_stacked_fire_team_fails_the_defensive_rules():
    team = teams.import_paste(FIRE_STACK)
    result = playbook.analyze(team, "M-B", top_n=8)
    checks = _checks(result)
    assert checks["type-count"]["status"] == "fail"          # four Fire types
    assert checks["item-clause"]["status"] == "fail"         # two Sitrus Berries
    assert checks["resist-all"]["status"] == "warn"          # something is unresisted
    assert result["summary"]["fail"] >= 2
    assert checks["team-size"]["status"] == "info"


def test_no_attack_and_neutral_nature_are_flagged():
    paste = """\
Farigiraf @ Sitrus Berry
Ability: Armor Tail
Level: 50
EVs: 32 HP / 32 Def / 2 SpD
Serious Nature
- Trick Room
- Helping Hand
- Protect
- Ally Switch

Sinistcha @ Colbur Berry
Ability: Hospitality
Level: 50
EVs: 32 HP / 32 SpD / 2 Def
Bold Nature
- Matcha Gotcha
- Rage Powder
- Trick Room
- Protect
"""
    result = playbook.analyze(teams.import_paste(paste), "M-C", top_n=6)
    checks = _checks(result)
    assert checks["no-attack-farigiraf"]["status"] == "fail"
    assert checks["nature-farigiraf"]["status"] == "warn"
    assert checks["damage-dealers"]["status"] == "warn"


# Showdown paste style: the base form holds its stone and keeps its own ability.
BASE_FORMS_WITH_STONES = """\
Blaziken @ Blazikenite
Ability: Blaze
Level: 50
EVs: 2 HP / 32 Atk / 32 Spe
Adamant Nature
- Flare Blitz
- Close Combat
- Rock Slide
- Detect

Charizard @ {stone}
Ability: Blaze
Level: 50
EVs: 2 HP / 32 SpA / 32 Spe
Timid Nature
- Heat Wave
- Air Slash
- Dragon Pulse
- Protect
"""


@pytest.mark.parametrize("stone, mega_id, ability, types", [
    ("Charizardite X", "charizard-mega-x", "Tough Claws", ["Fire", "Dragon"]),
    ("Charizardite Y", "charizard-mega-y", "Drought", ["Fire", "Flying"]),
])
def test_base_form_holding_its_stone_is_analysed_as_the_mega(stone, mega_id, ability, types):
    team = teams.import_paste(BASE_FORMS_WITH_STONES.format(stone=stone))
    assert [m.combatant.pokemon_id for m in team] == ["blaziken", "charizard"]
    result = playbook.analyze(team, "M-C", top_n=4)
    checks = _checks(result)
    members = {m["id"]: m for m in result["members"]}
    # Mega Blaziken's stats and ability, not base Blaziken's 132 Speed, 189
    # Attack and Blaze.
    blaziken = members["blaziken-mega"]
    assert blaziken["name"] == "Mega Blaziken" and blaziken["is_mega"]
    assert blaziken["ability"] == "Speed Boost"
    assert blaziken["stats"]["spe"] == 152 and blaziken["stats"]["atk"] == 233
    # Two-Mega species map by the stone's mega_form.
    charizard = members[mega_id]
    assert charizard["is_mega"] and charizard["ability"] == ability
    assert playbook._resolve(team[1]).types == types
    assert checks["megas"]["status"] == "pass"
    assert checks["megas"]["title"] == f"2 Mega (Mega Blaziken, {charizard['name']})"
    # The Mega's ability feeds the other sections: the speed plan sees Speed Boost.
    assert result["speed"]["primary"] == "Speed Boost"
    assert "Mega: Mega Blaziken" in result["worksheet"]["starting_point"]


SPEED_BOOST_UNBURDEN = """\
Blaziken-Mega @ Blazikenite
Ability: Speed Boost
Level: 50
EVs: 2 HP / 32 Atk / 32 Spe
Adamant Nature
- Flare Blitz
- Close Combat
- Rock Slide
- Detect

Indeedee-F @ Terrain Extender
Ability: Psychic Surge
Level: 50
EVs: 32 HP / 6 Def / 20 SpA / 8 SpD
Relaxed Nature
- Follow Me
- Helping Hand
- Expanding Force
- Protect

Sneasler @ Psychic Seed
Ability: Unburden
Level: 50
EVs: 2 HP / 32 Atk / 32 Spe
Adamant Nature
- Close Combat
- Dire Claw
- Taunt
- Protect

Incineroar @ Rocky Helmet
Ability: Intimidate
Level: 50
EVs: 32 HP / 2 Atk / 20 Def / 12 SpD
Impish Nature
- Fake Out
- Parting Shot
- Flare Blitz
- Throat Chop
"""


def test_speed_boost_and_seed_unburden_team_has_a_speed_plan():
    result = playbook.analyze(teams.import_paste(SPEED_BOOST_UNBURDEN), "M-C", top_n=6)
    plan, check = result["speed"], _checks(result)["plan"]
    assert plan["primary"] == "Speed Boost"
    assert plan["backups"] == ["Unburden"]
    # Neither is fast unboosted (152 and 172 Speed); both are after the boost.
    assert plan["fast"] == ["Mega Blaziken", "Sneasler"]
    assert plan["self_boosts"]["Sneasler"] == {
        "method": "Unburden", "effect": "x2 once Indeedee-F's Psychic Surge triggers its Psychic Seed",
        "speed": 172, "boosted": 344}
    assert check["status"] == "pass"
    assert check["title"] == "Primary speed control: Speed Boost"
    assert "Speed Boost: +1 after turn 1 behind Detect (Mega Blaziken 152 -> 228)" in check["detail"]
    assert "Unburden: x2 once Indeedee-F's Psychic Surge triggers its Psychic Seed (Sneasler 172 -> 344)" in check["detail"]
    assert "Primary: Speed Boost" in result["worksheet"]["markdown"]


def test_seed_without_a_matching_terrain_setter_does_not_trigger_unburden():
    paste = SPEED_BOOST_UNBURDEN.replace("Ability: Psychic Surge", "Ability: Own Tempo")
    result = playbook.analyze(teams.import_paste(paste), "M-C", top_n=4)
    assert "Sneasler" not in result["speed"]["self_boosts"]
    assert result["speed"]["primary"] == "Speed Boost"
    assert result["speed"]["fast"] == ["Mega Blaziken"]


UNBURDEN_PAIR = """\
Sneasler @ {item}
Ability: Unburden
Level: 50
EVs: 2 HP / 32 Atk / 32 Spe
Adamant Nature
- {move}
- Dire Claw
- Fake Out
- Protect

Incineroar @ Sitrus Berry
Ability: Intimidate
Level: 50
EVs: 32 HP / 20 Def / 14 SpD
Impish Nature
- Fake Out
- Flare Blitz
- Parting Shot
- Protect
"""


@pytest.mark.parametrize("item, move, effect", [
    ("White Herb", "Close Combat", "x2 once Close Combat uses up its White Herb"),
    ("Normal Gem", "Throat Chop", "x2 once Fake Out uses up its Normal Gem"),
    ("Focus Sash", "Close Combat", "x2 once its Focus Sash breaks"),
    ("White Herb", "Throat Chop", None),         # nothing lowers its stats
    ("Grassy Seed", "Close Combat", None),       # nobody sets Grassy Terrain
])
def test_unburden_counts_when_the_item_gets_used_up(item, move, effect):
    paste = UNBURDEN_PAIR.format(item=item, move=move)
    result = playbook.analyze(teams.import_paste(paste), "M-C", top_n=4)
    plan, check = result["speed"], _checks(result)["plan"]
    if effect:
        assert plan["primary"] == "Unburden" and check["status"] == "pass"
        assert f"Unburden: {effect} (Sneasler 172 -> 344)" in check["detail"]
        assert plan["fast"] == ["Sneasler"]
    else:
        # Adamant Sneasler (172) is not fast unboosted, so there is no plan.
        assert plan["primary"] is None and check["status"] == "fail"
        assert plan["self_boosts"] == {}


def test_speed_boosting_move_is_a_speed_control_method():
    paste = """\
Dragonite @ Sitrus Berry
Ability: Multiscale
Level: 50
EVs: 2 HP / 32 Atk / 32 Spe
Jolly Nature
- Dragon Dance
- Extreme Speed
- Dragon Claw
- Protect

Incineroar @ Rocky Helmet
Ability: Intimidate
Level: 50
EVs: 32 HP / 20 Def / 14 SpD
Impish Nature
- Fake Out
- Flare Blitz
- Parting Shot
- Protect
"""
    result = playbook.analyze(teams.import_paste(paste), "M-C", top_n=4)
    plan, check = result["speed"], _checks(result)["plan"]
    assert plan["primary"] == "speed-boosting moves"
    assert plan["self_boosts"]["Dragonite"]["effect"] == "+1 from Dragon Dance"
    assert "speed-boosting moves: +1 from Dragon Dance (Dragonite 145 -> 217)" in check["detail"]
    assert "priority" in plan["backups"]                    # Extreme Speed
