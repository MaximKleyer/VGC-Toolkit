"""Finding a team's weaknesses.

The checks follow the framework in Wolfe Glick's October 2026 Patreon video
"Identifying Weaknesses in a Team" (Maxim's own notes and transcript live in the
git-ignored notes/wolfe/ folder and are served by load_notes):

* structural weaknesses: how the Pokemon fit together, whatever the opponent is
* exposure to luck: speed, status, critical hits, offensive pressure
* metagame weaknesses: what the team does against what people actually use,
  graded so a near-unplayable matchup counts for more than a merely difficult one
* context: threats whose only answer is a single Pokemon, and threats that pull
  a two-Mega team in opposite directions at team preview
* fundamental strength against matchup strength

Theory only finds candidates. The video's first point is that playing games
against capable opponents is what confirms them, so the result ends with a
worksheet for logging that testing. The grades are one-on-one estimates, not
matchup win rates.
"""
from __future__ import annotations

import math
from dataclasses import asdict
from pathlib import Path

from vgc_toolkit.core import dataio, matchup, playbook
from vgc_toolkit.core.damage import Field, calculate
from vgc_toolkit.core.playbook import ALL_TYPES, Check, Member
from vgc_toolkit.core.teams import TeamMember

# Fake Out is a tempo tool rather than a way of winning the exchange.
NON_ATTACKS = {"Fake Out"}
INTIMIDATE_GUARDS = {"Defiant", "Competitive", "Contrary", "Clear Body", "White Smoke", "Hyper Cutter",
                     "Full Metal Body", "Mirror Armor", "Guard Dog"}
INTIMIDATE_GUARD_ITEMS = {"White Herb", "Clear Amulet"}
# Sets built around a partner's weather: their speed and damage assume it.
WEATHER_ABILITIES = {"Swift Swim": "rain", "Chlorophyll": "sun", "Sand Rush": "sand", "Slush Rush": "snow"}
STATUS_TOOLS = {"Spore": "sleep", "Sleep Powder": "sleep", "Hypnosis": "sleep", "Yawn": "sleep",
                "Zap Cannon": "paralysis", "Thunder Wave": "paralysis", "Glare": "paralysis",
                "Stun Spore": "paralysis", "Nuzzle": "paralysis", "Will-O-Wisp": "burn",
                "Scald": "burn", "Toxic": "poison", "Dire Claw": "mixed status"}
STATUS_GUARD_ITEMS = {"Lum Berry", "Safety Goggles", "Chesto Berry", "Cheri Berry", "Rawst Berry"}
STATUS_GUARD_ABILITIES = {"Insomnia", "Vital Spirit", "Sweet Veil", "Limber", "Water Veil", "Water Bubble",
                          "Thermal Exchange", "Good as Gold", "Purifying Salt", "Comatose", "Misty Surge",
                          "Electric Surge", "Natural Cure", "Shed Skin"}
SCREEN_MOVES = {"Reflect", "Light Screen", "Aurora Veil"}
DAMAGE_REDUCTION_MOVES = SCREEN_MOVES | {"Parting Shot", "Snarl"}
WEATHER_BALL_TYPES = {"sun": "Fire", "rain": "Water", "sand": "Rock", "snow": "Ice"}
GRADES = ("comfortable", "playable", "difficult", "scary")

NOTES_DIR = Path(__file__).resolve().parents[2] / "notes" / "wolfe"
NOTE_FILES = {"notes": "identifying-weaknesses.md", "transcript": "identifying-weaknesses-transcript.md"}


def _weather_of(s: dict) -> str:
    return playbook.WEATHER_SETTERS.get(s["ability"]) or WEATHER_ABILITIES.get(s["ability"]) or "none"


def _foe_speed(c, s: dict, weather: str) -> float:
    spe = float(c.resolve()[2]["spe"])
    if s["item"] == "Choice Scarf":
        spe *= 1.5
    if WEATHER_ABILITIES.get(s["ability"]) == weather:
        spe *= 2
    return spe


def _best(attacker, moves: list[str], defender, field: Field) -> dict | None:
    """The hit with the highest minimum roll, and its one- and two-hit KO chances."""
    move_db, best = dataio.moves(), None
    for name in moves:
        mv = move_db.get(name)
        if not mv or mv["category"] == "Status" or name in NON_ATTACKS or not playbook._listed_bp(mv):
            continue
        try:
            r = calculate(attacker, defender, name, field, max_ko_hits=2)
        except KeyError:
            continue
        if best is None or r["pct_range"][0] > best["pct_range"][0]:
            ko = r["ko_chances"]
            one = ko.get("1hko", 0.0)
            best = {"move": name, "type": r["type"], "pct_range": r["pct_range"], "ko1": one,
                    "ko2": 100.0 if one >= 100 else ko.get("2hko", 0.0)}
    return best


def _threat_rows(ms: list[Member], plan: dict, terrain: str, regulation: str, top_n: int) -> list[dict]:
    """Every ladder threat against every member, graded on who wins the exchange.

    An answer one-shots the threat while moving first or surviving its best hit,
    or two-shots it after surviving, moving first or taking less than a two-hit KO.
    """
    boosts = plan.get("self_boosts", {})
    rows = []
    for th in playbook._threat_sets(regulation, top_n):
        s = th["set"]
        foe = playbook._combatant_from_set(th["id"], s)
        weather = _weather_of(s)
        field = Field(weather=weather, terrain=terrain)
        foe_speed = _foe_speed(foe, s, weather)
        answers, victims, cells = [], [], []
        for m in ms:
            ours = _best(m.combatant, [d["name"] for d in m.damaging], foe, field)
            theirs = _best(foe, s["moves"], m.combatant, field)
            first = boosts.get(m.name, {}).get("boosted", m.stats["spe"]) > foe_speed
            t1, t2 = (theirs["ko1"], theirs["ko2"]) if theirs else (0.0, 0.0)
            if t1 > 0:
                victims.append(m.name)
            verdict = None
            if ours:
                if ours["ko1"] >= 100 and (first or t1 == 0):
                    verdict = "KO"
                elif ours["ko2"] >= 100 and t1 == 0 and (first or t2 < 100):
                    verdict = "2HKO"
            if verdict:
                answers.append(m.name)
            cells.append({"member": m.name, "verdict": verdict, "first": first, "ours": ours, "theirs": theirs})
        if len(answers) >= 2:
            grade = "comfortable"
        elif answers:
            grade = "playable"
        elif len(victims) >= max(2, math.ceil(len(ms) / 2)):
            grade = "scary"
        else:
            grade = "difficult"
        rows.append({"id": th["id"], "name": th["name"], "usage": th["usage"],
                     "types": dataio.get_pokemon(th["id"])["types"],
                     "bulk": sum(foe.resolve()[2][k] for k in ("hp", "def", "spd")),
                     "speed": round(foe_speed), "moves": s["moves"], "ability": s["ability"],
                     "grade": grade, "answers": answers, "victims": victims, "cells": cells})
    return rows


def _structural(ms: list[Member], plan: dict, rows: list[dict]) -> list[Check]:
    checks = []
    dealers = [m for m in ms if m.role != "support"]
    support = [m for m in ms if m.role == "support"]
    move_types = sorted({d["type"] for m in ms for d in m.damaging})

    # Offensive coverage: threats nothing on the team hits super effectively.
    unhit = [r for r in rows if not any(dataio.type_effectiveness(t, r["types"]) > 1 for t in move_types)]
    status = "warn" if len(move_types) < 5 or sum(r["usage"] for r in unhit) >= 15 else "pass"
    detail = "Too few attack types lets one resistant Pokemon stop the whole team."
    if unhit:
        detail = "No super-effective move on: " + ", ".join(f"{r['name']} ({r['usage']:.0f}%)" for r in unhit) + ". " + detail
    checks.append(Check("structural", "coverage", status,
                        f"{len(move_types)} attacking types: {', '.join(move_types) or 'none'}", detail))

    # Breaking through Steel types and very bulky Pokemon.
    bulky = sorted(rows, key=lambda r: -r["bulk"])[:max(3, len(rows) // 4)]
    defensive = {r["id"]: r for r in rows if "Steel" in r["types"]} | {r["id"]: r for r in bulky}
    walls = []
    for r in defensive.values():
        hits = [c["ours"] for c in r["cells"] if c["ours"]]
        if not hits or max(h["ko2"] for h in hits) < 100:
            walls.append(r)
    status = "pass" if not walls else "fail" if any(r["usage"] >= 15 for r in walls) else "warn"
    title = ("Nothing two-shots: " + ", ".join(f"{r['name']} ({r['usage']:.0f}%)" for r in walls)) if walls \
        else f"Every Steel type or bulky top threat can be two-shot ({len(defensive)} checked)"
    checks.append(Check("structural", "breakers", status, title,
                        "Defensive Pokemon stall your momentum unless you have explosive answers to them."))

    # Damage-type mitigation.
    phys = [m for m in dealers if m.side in ("Physical", "Mixed")]
    spec = [m for m in dealers if m.side in ("Special", "Mixed")]
    guards = [m for m in phys if m.ability in INTIMIDATE_GUARDS or m.item in INTIMIDATE_GUARD_ITEMS]
    intimidators = [r["name"] for r in rows if r["ability"] == "Intimidate"]
    status = "pass" if spec and phys else "warn"
    if dealers and not spec and len(phys) >= 3 and len(guards) < 2:
        status = "fail"
    checks.append(Check("structural", "damage-types", status,
                        f"{len(phys)} physical and {len(spec)} special damage dealers",
                        f"Physical attackers that shrug off Intimidate: {playbook._names(guards)}. "
                        + (f"Intimidate among the top sets: {', '.join(intimidators)}. " if intimidators else "")
                        + "All one damage type loses to Intimidate, screens or Defense boosts."))

    # Speed control.
    backups = plan.get("backups") or []
    checks.append(Check("structural", "speed-control", "pass" if plan.get("primary") else "fail",
                        f"Speed control: {plan.get('primary') or 'none'}"
                        + (f" (backups: {', '.join(backups)})" if backups else ""),
                        "Being able to move first is often the most important factor in a matchup."))

    # Too much support.
    status = "pass" if len(support) <= 2 and len(dealers) >= min(4, max(1, len(ms) - 2)) else "warn"
    checks.append(Check("structural", "offense-balance", status,
                        f"{len(dealers)} offensive, {len(support)} support (aim for 4 and 2)",
                        f"Support: {playbook._names(support)}. With too little offense, two bad matchups "
                        "leave one attacker carrying the game."))

    # Defensive tools: popular attack types the team does not resist.
    pressure: dict[str, float] = {}
    for r in rows:
        seen = set()
        for mv in r["moves"]:
            info = dataio.moves().get(mv)
            # Real attacks only: chip like Fake Out and Quick Attack does not make a type a threat.
            if not info or info["category"] == "Status" or mv in NON_ATTACKS or playbook._listed_bp(info) < 50:
                continue
            kind = info["type"]
            if mv == "Weather Ball":
                kind = WEATHER_BALL_TYPES.get(playbook.WEATHER_SETTERS.get(r["ability"]), kind)
            elif kind == "Normal" and r["ability"] in playbook.ATE_ABILITIES:
                kind = playbook.ATE_ABILITIES[r["ability"]]
            if kind not in seen:
                seen.add(kind)
                pressure[kind] = pressure.get(kind, 0.0) + r["usage"]
    resist = {t: [m for m in ms if matchup.defensive_profile(m.id, m.ability)["matchups"][t] < 1] for t in ALL_TYPES}
    open_types = sorted(((t, u) for t, u in pressure.items() if not resist[t] and u >= 15), key=lambda x: -x[1])
    title = ("No resistance to popular attack types: " + ", ".join(f"{t} (combined usage {u:.0f}%)" for t, u in open_types)) \
        if open_types else "A resistance to every popular attack type"
    checks.append(Check("structural", "defensive-tools", "warn" if open_types else "pass", title,
                        "With no resistance to a type, the team that specialises in it runs straight through you."))
    return checks


def _luck(ms: list[Member], plan: dict, rows: list[dict]) -> list[Check]:
    checks = []
    boosts = plan.get("self_boosts", {})
    speeds = sorted(r["speed"] for r in rows)
    median = speeds[len(speeds) // 2] if speeds else 0
    slow = [m for m in ms if boosts.get(m.name, {}).get("boosted", m.stats["spe"]) < median]
    trick_room = plan.get("primary") == "Trick Room"
    status = "info" if trick_room else "warn" if len(slow) * 2 > len(ms) else "pass"
    checks.append(Check("luck", "slow", status,
                        f"{len(slow)} of {len(ms)} slower than the median top threat ({median} Speed)",
                        f"Slower: {playbook._names(slow)}. Moving second means taking flinches, burns and crits "
                        "before you act." + (" Trick Room is your answer to this." if trick_room else "")))

    tools = sorted({f"{STATUS_TOOLS[mv]} from {r['name']}" for r in rows for mv in r["moves"] if mv in STATUS_TOOLS})
    guards = [m for m in ms if m.item in STATUS_GUARD_ITEMS or m.ability in STATUS_GUARD_ABILITIES
              or "Safeguard" in m.moves]
    status = "pass" if guards else "warn" if tools else "info"
    checks.append(Check("luck", "status", status,
                        f"{len(guards)} status guard{'s' if len(guards) != 1 else ''}: {playbook._names(guards)}",
                        ("Status among the top sets: " + "; ".join(tools) + ". " if tools else "")
                        + "Status used offensively forces reactive plays, such as Protecting a partner instead of taking a KO."))

    reducers = [m for m in ms if m.ability == "Intimidate" or any(mv in DAMAGE_REDUCTION_MOVES for mv in m.moves)]
    screens = [m for m in ms if any(mv in SCREEN_MOVES for mv in m.moves)]
    checks.append(Check("luck", "crits", "warn" if screens or len(reducers) * 2 > len(ms) else "pass",
                        f"{len(reducers)} Pokemon rely on damage reduction: {playbook._names(reducers)}",
                        "Critical hits ignore screens and stat drops, so the more of the plan rests on reduction, the more a crit costs."))

    total = sum(r["usage"] for r in rows) or 1
    share = sum(r["usage"] for r in rows if any(c["ours"] and c["ours"]["ko1"] >= 50 for c in r["cells"])) / total
    checks.append(Check("luck", "pressure", "pass" if share >= 0.5 else "warn",
                        f"Can one-shot {share:.0%} of the top sets, weighted by usage",
                        "A threatened opponent Protects, switches or faints, which means fewer attacks and fewer chances to get unlucky."))
    return checks


def _metagame(ms: list[Member], rows: list[dict]) -> list[Check]:
    checks = []
    label = lambda group: ", ".join(f"{r['name']} ({r['usage']:.0f}%)" for r in group)
    scary = [r for r in rows if r["grade"] == "scary"]
    if scary:
        checks.append(Check("metagame", "scary", "fail", "Scary: " + label(scary),
                            "No answer, and it one-shots at least half the team. Near-unplayable matchups are the ones to "
                            "remove; several slightly losing ones are acceptable because you can outplay them."))
    difficult = [r for r in rows if r["grade"] == "difficult"]
    if difficult:
        checks.append(Check("metagame", "difficult", "warn", "Difficult: " + label(difficult),
                            "No clean answer, but not a blowout. Test these against capable players before changing the team."))
    single = [r for r in rows if r["grade"] == "playable"]
    if single:
        checks.append(Check("metagame", "single-answer", "info" if len(single) <= 3 else "warn",
                            f"{len(single)} threats rest on one answer: "
                            + ", ".join(f"{r['name']} ({r['answers'][0]})" for r in single),
                            "Context can flip these: a teammate that removes your one answer, or the same threat on a "
                            "different kind of team, turns playable into difficult."))
    megas = [m for m in ms if m.is_mega]
    if len(megas) >= 2:
        only = {m.name: [r["name"] for r in rows if r["answers"] and set(r["answers"]) <= {m.name}] for m in megas}
        pulled = {k: v for k, v in only.items() if v}
        if len(pulled) >= 2:
            checks.append(Check("metagame", "mega-pickle", "warn", "Your two Megas can be pulled in opposite directions",
                                "; ".join(f"only {k} answers {', '.join(v)}" for k, v in pulled.items())
                                + ". Only one Mega Evolves per game, so a team with threats from both lists forces a guess at preview."))
    return checks


def _strength(ms: list[Member], rows: list[dict], regulation: str | None = None) -> tuple[dict, list[Check]]:
    meta = dataio.meta_sets(regulation)["pokemon"]
    strong = [m for m in ms if meta.get(m.id, {}).get("usage", 0.0) >= 3.0]
    fund_share = len(strong) / len(ms) if ms else 0.0
    fund = "high" if fund_share >= 2 / 3 else "medium" if fund_share >= 1 / 3 else "low"
    total = sum(r["usage"] for r in rows) or 1
    covered = sum(r["usage"] for r in rows if r["grade"] in ("comfortable", "playable")) / total
    match = "high" if covered >= 0.8 else "medium" if covered >= 0.6 else "low"
    data = {"fundamental": {"level": fund, "members": [m.name for m in strong],
                            "others": [m.name for m in ms if m not in strong]},
            "matchup": {"level": match, "covered": round(covered * 100)}}
    status = "fail" if fund == match == "low" else "pass" if "high" in (fund, match) else "info"
    checks = [Check("strength", "profile", status, f"Fundamental strength {fund}, matchup strength {match}",
                    f"Fundamental is estimated from ladder usage of 3% or more ({playbook._names(strong)}), a stand-in for "
                    f"raw power and flexibility. Matchup is the {covered:.0%} of top-set usage graded comfortable or playable. "
                    "Good-stuff teams stay playable when the meta shifts; matchup teams can lose their edge. Low on both is the worst case.")]
    return data, checks


def _worksheet(ms: list[Member], rows: list[dict], checks: list[Check], strength: dict, data: dict) -> str:
    lines = ["# Weakness review", "", f"Team: {', '.join(m.name for m in ms)}",
             f"Ladder data: {data['label']} ({data['regulation']})",
             f"Fundamental strength: {strength['fundamental']['level']} · Matchup strength: {strength['matchup']['level']}",
             "", "## From the Team Builder", ""]
    lines += [f"- [{c.status}] {c.title}" for c in checks if c.status in ("fail", "warn")]
    lines += ["", "## Threats to test", "", "| Threat | Usage | Grade | Answers | One-shots |", "|---|---|---|---|---|"]
    for r in sorted(rows, key=lambda x: (-GRADES.index(x["grade"]), -x["usage"])):
        lines.append(f"| {r['name']} | {r['usage']:.0f}% | {r['grade']} | {', '.join(r['answers']) or '-'} | {', '.join(r['victims']) or '-'} |")
    lines += ["", "## After playing", "", "Play real games against capable opponents, then fill this in.", "",
              "- Which teams were hardest to beat, and why?",
              "- Which Pokemon could you not beat, and what made them hard?",
              "- Even in wins: did you lack four reliable Pokemon, or have to gamble?",
              "- Was each loss a bad matchup, or a missing game plan? What could you have done differently?",
              "- Which structural weaknesses showed up in play?",
              "- Is the team's strength fundamental, matchup, or neither?",
              "- Top 8 teams from the last two Report Worm events: how many would you be happy to face, how many are scary, how many seem unwinnable?"]
    return "\n".join(lines)


def analyze(team: list[TeamMember], regulation: str = dataio.DEFAULT_REGULATION, top_n: int = 20) -> dict:
    ms = [playbook._resolve(m) for m in team]
    plan, _ = playbook._speed_plan(ms, regulation)
    terrains = playbook._terrain_sources(ms)
    terrain = next((t for t, (m, src) in terrains.items() if src == m.ability), "none")
    rows = _threat_rows(ms, plan, terrain, regulation, top_n)
    info = dataio.meta_sets(regulation).get("info", {})
    data = {"label": info.get("label", "unknown"), "regulation": info.get("regulation", "unknown"),
            "stale": info.get("regulation") != regulation}
    checks = _structural(ms, plan, rows) + _luck(ms, plan, rows) + _metagame(ms, rows)
    strength, strength_checks = _strength(ms, rows, regulation)
    checks += strength_checks
    return {"regulation": regulation, "data": data, "terrain": terrain, "checks": [asdict(c) for c in checks],
            "summary": {s: sum(1 for c in checks if c.status == s) for s in ("pass", "warn", "fail", "info")},
            "threats": rows, "strength": strength,
            "grades": {g: sum(1 for r in rows if r["grade"] == g) for g in GRADES},
            "worksheet": _worksheet(ms, rows, checks, strength, data)}


def _strip_frontmatter(text: str) -> str:
    if text.startswith("---"):
        end = text.find("\n---", 3)
        if end != -1:
            return text[end + 4:].lstrip()
    return text


def load_notes() -> dict:
    """The local notes and transcript, or None for a file not on this machine."""
    out = {}
    for key, name in NOTE_FILES.items():
        path = NOTES_DIR / name
        out[key] = _strip_frontmatter(path.read_text(encoding="utf-8")) if path.exists() else None
    return out
