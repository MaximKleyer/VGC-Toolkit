"""Apply the Regulation M-D release (2026-12-01) to the canonical data files.

Regulation M-D shipped with the Pokemon and items below (Maxim's list from the
game, 2026-12-01). Every form the toolkit had predicted under M-D-EXP made it,
so this script promotes the prediction and adds the rest:

1. M-D = every Regulation M-C form plus the additions. The experimental tag
   M-D-EXP is retired: its forms and Mega Stones become plain M-D entries and
   regulations.json loses the tag.
2. New species from scripts/md_species.json (the pokemon-showdown engine in
   sim/, dumped by scripts/dump_md_species.mjs): Grumpig, Flygon, Zangoose,
   Seviper, Kecleon, Regirock, Registeel, Regice, Porygon-Z, Regigigas,
   Cryogonal, Greninja with Battle Bond, Grafaiai and Flamigo, next to the
   promoted Tatsugiri, Heatran, Dondozo, Latias, Latios, Cobalion, Terrakion,
   Virizion, Regieleki and Regidrago. Tatsugiri has all three forms (Curly is
   the plain id, plus Droopy and Stretchy), each with its own Mega; one
   Tatsugirinite serves all three.
3. Abilities are the mainline ones. The Megas: Mega Tatsugiri Special Order
   and Mega Heatran Water Compaction, Mega Latias / Latios Levitate.
4. Learnsets are provisional: each species' latest mainline learnset (Gen 8 + 9,
   or Gen 7 for the four that were in neither) intersected with the Champions
   move pool, plus the signature moves the pool lacked (Crush Grip, Doodle).
   scripts/apply_md_datamine.py then replaces them with the game's own lists
   (run it after this script; do not pass --force-learnsets any more).
5. Items: Choice Band, Choice Specs, Assault Vest, Flame Orb, Weakness Policy,
   Smoke Ball, Adrenaline Orb, Mirror Herb and the four Mega Stones, scoped to
   M-D. The items Regulation M-C introduced carry over (regulations M-C + M-D).

Additive and idempotent: re-running changes nothing.

Usage:  python scripts/add_md_release.py [--dry-run] [--force-learnsets]
"""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from ingest_items import categorize  # noqa: E402

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "vgc_toolkit" / "data"
DUMP = ROOT / "scripts" / "md_species.json"

REG, PREV, OLD_EXP = "M-D", "M-C", "M-D-EXP"
MEGA_ABILITY = {"tatsugiri-mega": "Special Order", "tatsugiri-droopy-mega": "Special Order",
                "tatsugiri-stretchy-mega": "Special Order", "heatran-mega": "Water Compaction"}
NAMES = {
    "tatsugiri": "Tatsugiri", "tatsugiri-mega": "Mega Tatsugiri",
    "tatsugiri-droopy": "Tatsugiri-Droopy", "tatsugiri-droopy-mega": "Mega Tatsugiri-Droopy",
    "tatsugiri-stretchy": "Tatsugiri-Stretchy", "tatsugiri-stretchy-mega": "Mega Tatsugiri-Stretchy",
    "heatran": "Heatran", "heatran-mega": "Mega Heatran", "dondozo": "Dondozo",
    "latias": "Latias", "latias-mega": "Mega Latias", "latios": "Latios", "latios-mega": "Mega Latios",
    "cobalion": "Cobalion", "terrakion": "Terrakion", "virizion": "Virizion",
    "regieleki": "Regieleki", "regidrago": "Regidrago",
    "grumpig": "Grumpig", "flygon": "Flygon", "zangoose": "Zangoose", "seviper": "Seviper", "kecleon": "Kecleon",
    "regirock": "Regirock", "registeel": "Registeel", "regice": "Regice", "porygon-z": "Porygon-Z",
    "regigigas": "Regigigas", "cryogonal": "Cryogonal", "greninja-bond": "Greninja-Bond",
    "grafaiai": "Grafaiai", "flamigo": "Flamigo",
}
MEGA_OF = {"tatsugiri-mega": "tatsugiri", "tatsugiri-droopy-mega": "tatsugiri-droopy",
           "tatsugiri-stretchy-mega": "tatsugiri-stretchy", "heatran-mega": "heatran",
           "latias-mega": "latias", "latios-mega": "latios"}
# Alternate formes of one species (Species Clause, shared learnset).
FORME_OF = {"tatsugiri-droopy": "tatsugiri", "tatsugiri-stretchy": "tatsugiri", "greninja-bond": "greninja"}
# One stone serves all three Tatsugiri; items.json names the Curly Mega.
STONE_FORM = {"Tatsugirinite": "tatsugiri-mega", "Heatranite": "heatran-mega",
              "Latiasite": "latias-mega", "Latiosite": "latios-mega"}
ADD_MOVES = ["Magma Storm", "Order Up", "Mist Ball", "Luster Purge", "Thunder Cage", "Dragon Energy",
             "Crush Grip", "Doodle"]
STONE_EFFECT = "A Mega Stone. The matching Pokemon can Mega Evolve while holding it."
LEARNSET_SOURCE = ("provisional: latest mainline learnset (pokemon-showdown engine; Gen 8 + 9, or the species' "
                   "newest generation) intersected with the Champions move pool; replace when the Champions "
                   "M-D learnsets are published")
MOVE_SOURCE = "md_2026-12: gen9 mainline definition (move added to the pool with Regulation M-D)"
NEW_ITEMS = {
    "Choice Band": "An item to be held by a Pokemon. This curious headband boosts Attack but only allows the use of one move.",
    "Choice Specs": "An item to be held by a Pokemon. These curious glasses boost Sp. Atk but only allow the use of one move.",
    "Assault Vest": "An item to be held by a Pokemon. This offensive vest raises Sp. Def but prevents the use of status moves.",
    "Flame Orb": "An item to be held by a Pokemon. It is a bizarre orb that will afflict the holder with a burn during battle.",
    "Weakness Policy": "An item to be held by a Pokemon. The holder's Attack and Sp. Atk sharply increase if it is hit by a move it is weak to.",
    "Smoke Ball": "An item to be held by a Pokemon. It enables the holder to flee from any wild Pokemon encounter without fail.",
    "Adrenaline Orb": "An item to be held by a Pokemon. It boosts Speed when the holder is intimidated. It can be used only once.",
    "Mirror Herb": "An item to be held by a Pokemon. It copies an opponent's stat increases once, then is consumed.",
}


def load(name):
    return json.loads((DATA / name).read_text(encoding="utf-8"))


def save(name, data, dry):
    """Write in the file's existing style (indent width, escaped or raw non-ASCII)."""
    if dry:
        return
    path = DATA / name
    old = path.read_text(encoding="utf-8")
    lines = old.replace("\r\n", "\n").split("\n")
    second = lines[1] if len(lines) > 1 else ""
    indent = (len(second) - len(second.lstrip(" "))) or 1
    raw_unicode = any(ord(ch) > 127 for ch in old)
    trailing = "\n" if old.endswith("\n") else ""
    path.write_text(json.dumps(data, indent=indent, ensure_ascii=not raw_unicode) + trailing, encoding="utf-8")


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--dry-run", action="store_true")
    ap.add_argument("--force-learnsets", action="store_true", help="rewrite the provisional learnsets")
    args = ap.parse_args()
    dry = args.dry_run
    dump = json.loads(DUMP.read_text(encoding="utf-8"))
    dex, items, learnsets, moves = load("pokedex.json"), load("items.json"), load("learnsets.json"), load("moves.json")
    regs = load("regulations.json")

    # 1. carry-over and the end of M-D-EXP
    carried = retired = 0
    for mon in dex.values():
        r = mon.setdefault("regulations", [])
        if OLD_EXP in r:
            r.remove(OLD_EXP)
            retired += 1
            if not r:
                r.append(REG)              # a prediction that came true
        if PREV in r and REG not in r:
            r.append(REG)
            carried += 1
        r.sort()
        mon.pop("experimental", None)

    # 2. the release's forms
    added = []
    for pid, sp in dump["species"].items():
        old = dex.get(pid, {})
        entry = {"id": pid, "name": NAMES[pid], "types": sp["types"], "base": sp["base"],
                 "abilities": [MEGA_ABILITY[pid]] if pid in MEGA_ABILITY else sp["abilities"],
                 "regulations": [REG], "weight_kg": sp["weight_kg"]}
        if pid in MEGA_OF:
            entry["mega_of"] = MEGA_OF[pid]
            entry["mega_stone"] = dump["stones"][pid]
        megas = [p for p, base in MEGA_OF.items() if base == pid]
        if megas:
            entry["mega_forms"] = megas
        if pid in FORME_OF:
            entry["forme_of"] = FORME_OF[pid]
        if old != entry:
            dex[pid] = entry
            added.append(pid)

    # 3. moves the pool lacked, then provisional learnsets (formes share their species')
    new_moves = []
    for name in ADD_MOVES:
        if name not in moves:
            moves[name] = {**dump["moves"][name], "source": MOVE_SOURCE}
            new_moves.append(name)
    written = []
    for pid, sp in dump["species"].items():
        if pid in MEGA_OF or pid in FORME_OF:
            continue
        legal = sorted(m for m in sp["learnset"] if m in moves)
        cur = learnsets.get(pid)
        if cur is None or args.force_learnsets or "prediction" in str(cur.get("source", "")):
            if cur is None or cur.get("moves") != legal or cur.get("source") != LEARNSET_SOURCE:
                learnsets[pid] = {"moves": legal, "source": LEARNSET_SOURCE}
                written.append(pid)

    # 4. items: M-C's carry over, the stones are confirmed, the new ones are M-D
    mega_stones = {m["mega_stone"]: m["id"] for m in dex.values() if m.get("mega_stone")}
    new_items = []
    for it in items.values():
        r = it.get("regulations")
        if not r:
            continue
        if OLD_EXP in r:
            it["regulations"] = [REG]
        elif PREV in r and REG not in r:
            it["regulations"] = sorted(r + [REG])
        it.pop("experimental", None)
    for stone, form in STONE_FORM.items():
        sid = stone.lower().replace(" ", "-")
        want = {"id": sid, "name": stone, "effect": STONE_EFFECT, "category": "mega_stone",
                "mega_form": form, "regulations": [REG]}
        if items.get(sid) != want:
            items[sid] = want
    for name, effect in NEW_ITEMS.items():
        sid = name.lower().replace(" ", "-")
        if sid not in items:
            items[sid] = {"id": sid, "name": name, "effect": effect, **categorize(name, mega_stones),
                          "regulations": [REG]}
            new_items.append(name)

    # 5. regulations.json
    if OLD_EXP in regs:
        regs.pop(OLD_EXP)
    regs["_comment"] = ("Metadata for regulation tags that need more than a name (label, experimental, based_on). "
                        "Tags absent here are ordinary published regulations. Empty since Regulation M-D shipped "
                        "on 2026-12-01 and replaced the toolkit's M-D-EXP prediction.")

    for name, data in (("pokedex.json", dex), ("items.json", items), ("learnsets.json", learnsets),
                       ("moves.json", moves), ("regulations.json", regs)):
        save(name, data, dry)
    n = sum(1 for m in dex.values() if REG in m["regulations"])
    print(f"{'(dry run) ' if dry else ''}{REG}: carried {carried} {PREV} forms, retired {OLD_EXP} on {retired}, "
          f"added/updated {len(added)} forms {added or ''}; moves {new_moves or 'none'}; "
          f"learnsets {written or 'kept'}; items {new_items or 'none'}; {len(dex)} forms, {n} legal in {REG}, "
          f"{len(items)} items, {len(moves)} moves")


if __name__ == "__main__":
    main()
