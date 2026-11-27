"""The weakness review: structural checks, grades, Mega conflicts and the local notes."""
from pathlib import Path

from vgc_toolkit.core import playbook, teams, weakness

ROOT = Path(__file__).resolve().parent.parent

TWO_MEGAS = """\
Blaziken-Mega @ Blazikenite
Ability: Speed Boost
Level: 50
EVs: 2 HP / 32 Atk / 32 Spe
Adamant Nature
- Flare Blitz
- Close Combat
- Rock Slide
- Detect

Gardevoir-Mega @ Gardevoirite
Ability: Pixilate
Level: 50
EVs: 32 HP / 28 Def / 6 SpA
Modest Nature
- Hyper Voice
- Expanding Force
- Calm Mind
- Protect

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
EVs: 32 HP / 32 Atk / 2 Def
Adamant Nature
- Close Combat
- Dire Claw
- Rock Slide
- Protect
"""

ALL_PHYSICAL = """\
Blaziken-Mega @ Blazikenite
Ability: Speed Boost
Level: 50
EVs: 2 HP / 32 Atk / 32 Spe
Adamant Nature
- Close Combat
- Flare Blitz
- Rock Slide
- Detect

Kingambit @ Black Glasses
Ability: Supreme Overlord
Level: 50
EVs: 32 HP / 32 Atk / 2 Spe
Adamant Nature
- Kowtow Cleave
- Iron Head
- Sucker Punch
- Protect

Garchomp @ Life Orb
Ability: Rough Skin
Level: 50
EVs: 2 HP / 32 Atk / 32 Spe
Jolly Nature
- Earthquake
- Dragon Claw
- Rock Slide
- Protect
"""


def team(text):
    return teams.import_paste(text)


def by_id(result, cid):
    return next(c for c in result["checks"] if c["id"] == cid)


def test_result_shape_and_grades():
    r = weakness.analyze(team(TWO_MEGAS), "M-C", top_n=20)
    assert len(r["threats"]) == 20
    assert sum(r["grades"].values()) == 20
    assert r["data"]["label"] and r["worksheet"].startswith("# Weakness review")
    assert r["strength"]["fundamental"]["level"] in ("high", "medium", "low")
    assert {"structural", "luck", "strength"} <= {c["section"] for c in r["checks"]}


def test_answers_and_one_shots_match_the_calcs():
    rows = {x["id"]: x for x in weakness.analyze(team(TWO_MEGAS), "M-C", top_n=20)["threats"]}
    # Earthquake one-shots Blaziken and Sneasler; Hyper Voice one-shots Garchomp back.
    chomp = rows["garchomp"]
    assert {"Mega Blaziken", "Sneasler"} <= set(chomp["victims"])
    assert "Mega Gardevoir" in chomp["answers"] and "Mega Blaziken" not in chomp["answers"]
    assert "Mega Blaziken" in rows["kingambit"]["answers"]


def test_two_megas_pulled_in_opposite_directions():
    check = by_id(weakness.analyze(team(TWO_MEGAS), "M-C", top_n=20), "mega-pickle")
    assert check["status"] == "warn"
    assert "Mega Blaziken" in check["detail"] and "Mega Gardevoir" in check["detail"]


def test_all_physical_team_is_flagged():
    check = by_id(weakness.analyze(team(ALL_PHYSICAL), "M-C", top_n=12), "damage-types")
    assert check["status"] == "fail" and check["title"].startswith("3 physical and 0 special")


def test_chip_and_pixilate_moves_do_not_count_as_normal_attacks():
    title = by_id(weakness.analyze(team(TWO_MEGAS), "M-C", top_n=20), "defensive-tools")["title"]
    assert "Normal" not in title and "Fairy" in title


def test_psychic_terrain_is_applied_for_a_surge_setter():
    assert weakness.analyze(team(TWO_MEGAS), "M-C", top_n=8)["terrain"] == "psychic"
    assert weakness.analyze(team(ALL_PHYSICAL), "M-C", top_n=8)["terrain"] == "none"


def test_notes_loader_strips_frontmatter_and_handles_missing_files(tmp_path, monkeypatch):
    monkeypatch.setattr(weakness, "NOTES_DIR", tmp_path)
    assert weakness.load_notes() == {"notes": None, "transcript": None}
    (tmp_path / weakness.NOTE_FILES["notes"]).write_text("---\ntitle: x\n---\n\n## Body\n", encoding="utf-8")
    assert weakness.load_notes()["notes"] == "## Body\n"


def test_playbook_reports_real_one_shots():
    rows = {x["id"]: x for x in playbook.analyze(team(TWO_MEGAS), "M-C", top_n=16)["threats"]}
    assert "Mega Blaziken" in rows["garchomp"]["ohkos"]
