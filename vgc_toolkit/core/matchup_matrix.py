"""Two-way damage matchups against the regulation's most used Pokemon.

For each of your Pokemon and each common set of the top-N Pokemon (the meta
sets: tournament team sheets or the ladder), this runs every damaging move both
ways with both real spreads, compares speed, and reads the result as a
one-on-one trade: who needs fewer hits to knock the other out, and who moves
first when it is equal. It is the Damage Calc run a few thousand times.

What the trade reading leaves out, on purpose: partners, Protect, switching,
critical hits, secondary effects and accuracy. Spread moves do take the doubles
spread reduction. A weather or terrain set by either Pokemon's ability is
assumed to be up (the slower setter's when both set one).

Switch-in effects are applied as if both Pokemon had just come in facing each
other (entry_effects, on by default): Intimidate and everything that answers it
(Defiant, Competitive, Clear Body, Guard Dog, Mirror Armor, Contrary, White
Herb, Clear Amulet ...), Download, Fairy / Dark Aura, Unnerve switching off
berries, and Cloud Nine / Air Lock cancelling weather. Terrain Seeds are the
damage calc's own job. Each duel lists what was applied in "effects".
"""

from __future__ import annotations

from dataclasses import replace

from vgc_toolkit.core import dataio, speed as speed_mod
from vgc_toolkit.core.damage import WEIGHT_MOVES, Combatant, Field, calculate
from vgc_toolkit.core.matchup import SELF_TERRAIN_ABILITIES, SELF_WEATHER_ABILITIES
from vgc_toolkit.core.stats import SPSpread

LIKELY = 50.0          # a KO in n hits counts once its chance reaches this
SPREAD_TARGETS = {"allAdjacentFoes", "allAdjacent"}


def _ability(c: Combatant) -> str | None:
    mon = dataio.get_pokemon(c.pokemon_id)
    return c.ability or (mon["abilities"][0] if mon["abilities"] else None)


def _plain_speed(c: Combatant) -> int:
    return speed_mod.effective_speed(c, speed_mod.SpeedField())["speed"]


# Abilities that stop Intimidate outright.
INTIMIDATE_IMMUNE = {"Clear Body", "White Smoke", "Full Metal Body", "Hyper Cutter",
                     "Inner Focus", "Oblivious", "Own Tempo", "Scrappy"}
WEATHER_CANCEL = {"Cloud Nine", "Air Lock"}
UNNERVE = {"Unnerve", "As One (Glastrier)", "As One (Spectrier)"}


def _item(c: Combatant) -> dict | None:
    return dataio.items().get(speed_mod._slug(c.item)) if c.item else None


def _staged(c: Combatant, **changes: int) -> Combatant:
    stages = dict(c.stages)
    for stat, by in changes.items():
        stages[stat] = max(-6, min(6, stages.get(stat, 0) + by))
    return replace(c, stages=stages)


def _intimidate(user: Combatant, target: Combatant, user_label: str, target_label: str,
                notes: list[str]) -> tuple[Combatant, Combatant]:
    """`user` has Intimidate: what happens to both. Returns (user, target)."""
    ab = _ability(target)
    name = dataio.get_pokemon(user.pokemon_id)["name"]
    lead = f"{user_label} Intimidate"
    if ab in INTIMIDATE_IMMUNE or target.item == "Clear Amulet":
        notes.append(f"{lead}: blocked by {target_label} {ab if ab in INTIMIDATE_IMMUNE else 'Clear Amulet'}")
        return user, target
    if ab == "Guard Dog":
        notes.append(f"{lead}: {target_label} Guard Dog raises Attack +1 instead")
        return user, _staged(target, atk=1)
    if ab == "Mirror Armor":
        notes.append(f"{lead}: bounced back by {target_label} Mirror Armor, {name}'s Attack -1")
        return _staged(user, atk=-1), target
    if ab == "Contrary":
        notes.append(f"{lead}: {target_label} Contrary turns it into Attack +1")
        return user, _staged(target, atk=1)
    drop = -2 if ab == "Simple" else -1
    target = _staged(target, atk=drop)
    text = f"{lead}: {target_label} Attack {drop}"
    if ab == "Defiant":
        target = _staged(target, atk=2); text += ", then Defiant +2"
    elif ab == "Competitive":
        target = _staged(target, spa=2); text += ", and Competitive raises Sp. Atk +2"
    elif ab == "Rattled":
        target = _staged(target, spe=1); text += ", and Rattled raises Speed +1"
    if target.item == "White Herb" and target.stages.get("atk", 0) < 0:
        target = replace(_staged(target, atk=-target.stages["atk"]), item=None)
        text += "; White Herb restores it"
    notes.append(text)
    return user, target


def _download(user: Combatant, target: Combatant, user_label: str, notes: list[str]) -> Combatant:
    _, _, st = target.resolve()
    stat = "atk" if st["def"] < st["spd"] else "spa"
    notes.append(f"{user_label} Download: {'Attack' if stat == 'atk' else 'Sp. Atk'} +1")
    return _staged(user, **{stat: 1})


def _entry_effects(mine: Combatant, theirs: Combatant) -> tuple[Combatant, Combatant, dict, list[str]]:
    """Both Pokemon as they stand after coming in against each other, the field flags
    their abilities switch on, and a note for each thing applied."""
    notes: list[str] = []
    flags: dict = {}
    my_ab, their_ab = _ability(mine), _ability(theirs)
    if their_ab == "Intimidate":
        theirs, mine = _intimidate(theirs, mine, "Its", "your", notes)
    if my_ab == "Intimidate":
        mine, theirs = _intimidate(mine, theirs, "Your", "its", notes)
    if my_ab == "Download":
        mine = _download(mine, theirs, "Your", notes)
    if their_ab == "Download":
        theirs = _download(theirs, mine, "Its", notes)
    for ab, flag in (("Fairy Aura", "fairy_aura"), ("Dark Aura", "dark_aura")):
        if ab in (my_ab, their_ab):
            flags[flag] = True
            notes.append(f"{ab}: {ab.split()[0]} moves are stronger for both sides")
    for holder, other, who, whose in ((mine, theirs, "Your", "its"), (theirs, mine, "Its", "your")):
        if _ability(holder) in UNNERVE and (_item(other) or {}).get("category") == "berry":
            notes.append(f"{who} Unnerve: {whose} {other.item} can't be eaten")
            if other is theirs:
                theirs = replace(theirs, item=None)
            else:
                mine = replace(mine, item=None)
    return mine, theirs, flags, notes


def _shared_field(mine: Combatant, theirs: Combatant) -> tuple[str, str]:
    """(weather, terrain) set by the two abilities; the slower setter's stays up."""
    out = []
    for table in (SELF_WEATHER_ABILITIES, SELF_TERRAIN_ABILITIES):
        setters = [(c, table[_ability(c)]) for c in (mine, theirs) if _ability(c) in table]
        if not setters:
            out.append("none")
        elif len(setters) == 1:
            out.append(setters[0][1])
        else:
            # Both set one: the slower Pokemon's goes up last. A speed tie goes to theirs.
            out.append(setters[0][1] if _plain_speed(mine) < _plain_speed(theirs) else setters[1][1])
    return out[0], out[1]


def _lines(attacker: Combatant, defender: Combatant, moves: list[str], field: Field) -> list[dict]:
    """One entry per damaging move, strongest first."""
    move_db = dataio.moves()
    out = []
    for name in moves:
        m = move_db.get(name)
        if not m or m["category"] == "Status":
            continue
        base = {"move": name, "type": m["type"], "category": m["category"],
                "priority": m.get("priority", 0), "accuracy": m.get("accuracy"),
                "spread": m.get("target") in SPREAD_TARGETS}
        # Power that depends on the battle (Electro Ball, Gyro Ball ...) can't be worked out here.
        if m["base_power"] < 1 and name not in WEIGHT_MOVES:
            out.append({**base, "varies": True, "pct_range": None, "ko": {}, "hits": None, "eff": None, "notes": []})
            continue
        try:
            r = calculate(attacker, defender, name, field, max_ko_hits=4)
        except (KeyError, ValueError):
            continue
        ko = r["ko_chances"]
        hits = next((n for n in range(1, 5) if ko.get(f"{n}hko", 0.0) >= LIKELY), None)
        out.append({**base, "type": r.get("type", m["type"]), "varies": False,
                    "pct_range": r["pct_range"], "ko": ko, "hits": hits,
                    "eff": r["type_effectiveness"], "notes": r["notes"]})
    out.sort(key=lambda l: (-(l["pct_range"][1] if l["pct_range"] else -1), l["move"]))
    return out


def _fewest_hits(lines: list[dict]) -> int | None:
    hits = [l["hits"] for l in lines if l["hits"]]
    return min(hits) if hits else None


def _verdict(my_hits: int | None, their_hits: int | None, first: str) -> str:
    """'win' / 'even' / 'lose' for the one-on-one trade; 'neutral' when neither breaks through in 4 hits."""
    if my_hits is None and their_hits is None:
        return "neutral"
    if their_hits is None:
        return "win"
    if my_hits is None:
        return "lose"
    if my_hits != their_hits:
        return "win" if my_hits < their_hits else "lose"
    return {"you": "win", "them": "lose"}.get(first, "even")


def _duel(mine: Combatant, my_moves: list[str], theirs: Combatant, their_moves: list[str],
          trick_room: bool, my_tailwind: bool, their_tailwind: bool, entry_effects: bool = True) -> dict:
    weather, terrain = _shared_field(mine, theirs)
    flags, effects = {}, []
    if entry_effects:
        if weather != "none" and WEATHER_CANCEL & {_ability(mine), _ability(theirs)}:
            cancel = next(a for a in (_ability(mine), _ability(theirs)) if a in WEATHER_CANCEL)
            effects.append(f"{cancel}: the {weather} has no effect")
            weather = "none"
        mine, theirs, flags, notes = _entry_effects(mine, theirs)
        effects += notes
    field = Field(weather=weather, terrain=terrain, **flags)
    my_lines = _lines(mine, theirs, my_moves, field)
    their_lines = _lines(theirs, mine, their_moves, field)
    my_speed = speed_mod.effective_speed(
        mine, speed_mod.SpeedField(weather=weather, terrain=terrain, tailwind=my_tailwind), True)["speed"]
    their_speed = speed_mod.effective_speed(
        theirs, speed_mod.SpeedField(weather=weather, terrain=terrain, tailwind=their_tailwind), True)["speed"]
    if my_speed == their_speed:
        first = "tie"
    else:
        first = "you" if (my_speed > their_speed) != trick_room else "them"
    my_hits, their_hits = _fewest_hits(my_lines), _fewest_hits(their_lines)
    return {"mine": my_lines, "theirs": their_lines, "my_speed": my_speed, "their_speed": their_speed,
            "first": first, "my_hits": my_hits, "their_hits": their_hits,
            "verdict": _verdict(my_hits, their_hits, first),
            "weather": weather, "terrain": terrain, "effects": effects}


def matchup_matrix(team: list[dict], regulation: str = dataio.DEFAULT_REGULATION, top_n: int = 20,
                   opponents: list[str] | None = None, trick_room: bool = False,
                   my_tailwind: bool = False, their_tailwind: bool = False,
                   entry_effects: bool = True) -> dict:
    """team: [{"combatant": Combatant, "moves": [names]}]. opponents: Pokemon ids to scan
    instead of the top_n by usage. Raises KeyError for an unknown Pokemon on the team."""
    meta = dataio.meta_sets(regulation)
    pool = meta.get("pokemon", {})
    members = []
    for m in team:
        mon = dataio.get_pokemon(m["combatant"].pokemon_id)
        members.append({"id": mon["id"], "name": mon["name"]})
    if opponents:
        ids = [p for p in opponents if pool.get(p, {}).get("sets")]
        missing = [p for p in opponents if p not in ids]
    else:
        ranked = sorted(((p, e) for p, e in pool.items() if e.get("sets")), key=lambda kv: -kv[1].get("usage", 0))
        ids, missing = [p for p, _ in ranked[:top_n]], []
    out = []
    for pid in ids:
        entry = pool[pid]
        try:
            mon = dataio.get_pokemon(pid)
        except KeyError:
            missing.append(pid)
            continue
        sets = []
        for s in entry["sets"]:
            theirs = Combatant(pid, spread=SPSpread.from_dict(s["spread"]), alignment=s["alignment"],
                               ability=s.get("ability"), item=s.get("item"))
            sets.append({
                "name": s["name"], "weight": s.get("weight"), "item": s.get("item"), "ability": s.get("ability"),
                "alignment": s["alignment"], "spread": s["spread"], "moves": s["moves"],
                "spread_source": s.get("spread_source"),
                "vs": [_duel(m["combatant"], m["moves"], theirs, s["moves"], trick_room, my_tailwind, their_tailwind,
                             entry_effects)
                       for m in team],
            })
        out.append({"id": pid, "name": mon["name"], "types": mon["types"], "usage": entry.get("usage"), "sets": sets})
    info = meta.get("info", {})
    return {"members": members, "opponents": out, "missing": missing,
            "meta_label": info.get("label"), "meta_note": info.get("note"),
            "field": {"trick_room": trick_room, "my_tailwind": my_tailwind, "their_tailwind": their_tailwind,
                      "entry_effects": entry_effects}}
