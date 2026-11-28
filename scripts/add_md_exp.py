"""Add the toolkit's Regulation M-D predictions (tag M-D-EXP) to the data files.

M-D is not announced. These are leaks Maxim collected on 2026-11-27, kept under
an experimental tag so they never become the default regulation and are easy to
promote or remove when the real ruleset ships (the way add_mc_release.py
retired M-C-EXP):

* M-D-EXP = every Regulation M-C form plus the additions below.
* Tatsugiri (Curly) and Mega Tatsugiri, ability Premium Grade (leaked: Sp. Atk
  +1 every time it enters battle).
* Heatran and Mega Heatran, ability Water Compaction (leaked: Defense +2 when
  hit by a Water-type move).
* Types, base stats and weights come from the pokemon-showdown engine in sim/
  (scripts/md_species.json, made by scripts/dump_md_species.mjs); the base forms
  keep their mainline abilities.
* Dondozo (Maxim, 2026-12: confirmed for the game; which regulation is not
  announced, so it sits here), with its mainline abilities and Order Up.
* Pokemon GO event legendaries that may join M-D (Maxim, 2026-11-28): Latias,
  Latios and their Megas, Cobalion, Terrakion, Virizion, Regieleki and
  Regidrago, all with mainline abilities, plus their signature moves.
* The Mega Stones (Tatsugirinite, Heatranite, Latiasite, Latiosite), scoped to M-D-EXP.
* Provisional learnsets: the Gen 8 + 9 mainline learnset intersected with the
  Champions move pool, plus Heatran's signature Magma Storm added to the pool.

Additive and idempotent: re-running changes nothing.

Usage:  python scripts/add_md_exp.py [--dry-run]
"""

from __future__ import annotations

import argparse
import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "vgc_toolkit" / "data"
DUMP = ROOT / "scripts" / "md_species.json"

TAG, BASE = "M-D-EXP", "M-C"
LEAKED = {"tatsugiri-mega": "Premium Grade", "heatran-mega": "Water Compaction"}
NAMES = {"tatsugiri": "Tatsugiri", "tatsugiri-mega": "Mega Tatsugiri", "heatran": "Heatran", "heatran-mega": "Mega Heatran",
         "dondozo": "Dondozo", "latias": "Latias", "latias-mega": "Mega Latias", "latios": "Latios",
         "latios-mega": "Mega Latios", "cobalion": "Cobalion", "terrakion": "Terrakion", "virizion": "Virizion",
         "regieleki": "Regieleki", "regidrago": "Regidrago"}
MEGA_OF = {"tatsugiri-mega": "tatsugiri", "heatran-mega": "heatran", "latias-mega": "latias", "latios-mega": "latios"}
ADD_MOVES = ["Magma Storm", "Order Up", "Mist Ball", "Luster Purge", "Thunder Cage", "Dragon Energy"]
STONE_EFFECT = "A Mega Stone. The matching Pokemon can Mega Evolve while holding it."
LEARNSET_SOURCE = ("provisional (Regulation M-D prediction): Gen 8 + 9 mainline learnset intersected with the "
                   "Champions move pool; replace when Champions publishes it")
REGULATION_META = {
    "label": "Reg M-D (predicted)",
    "experimental": True,
    "based_on": BASE,
    "note": "Leaked Mega Tatsugiri (Premium Grade) and Mega Heatran (Water Compaction), unconfirmed as of 2026-11-27; Dondozo confirmed for the game; Pokemon GO event legendaries (Lati twins and Megas, Swords of Justice, Regieleki, Regidrago) possible.",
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
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true")
    dry = ap.parse_args().dry_run
    dump = json.loads(DUMP.read_text(encoding="utf-8"))
    dex, items, learnsets, moves = load("pokedex.json"), load("items.json"), load("learnsets.json"), load("moves.json")
    regs = load("regulations.json")

    # 1. M-D-EXP carries every M-C form.
    carried = 0
    for mon in dex.values():
        if BASE in mon.get("regulations", []) and TAG not in mon["regulations"]:
            mon["regulations"].append(TAG)
            carried += 1

    # 2. The predicted forms.
    added = []
    for pid, sp in dump["species"].items():
        entry = {"id": pid, "name": NAMES[pid], "types": sp["types"], "base": sp["base"],
                 "abilities": [LEAKED[pid]] if pid in LEAKED else sp["abilities"],
                 "regulations": [TAG], "weight_kg": sp["weight_kg"], "experimental": True}
        if pid in MEGA_OF:
            entry["mega_of"] = MEGA_OF[pid]
            entry["mega_stone"] = dump["stones"][pid]
        else:
            entry["mega_forms"] = [p for p, base in MEGA_OF.items() if base == pid]
        if dex.get(pid) != entry:
            dex[pid] = entry
            added.append(pid)

    # 3. Mega Stones, scoped to the prediction.
    for pid, stone in dump["stones"].items():
        sid = stone.lower().replace(" ", "-")
        items.setdefault(sid, {"id": sid, "name": stone, "effect": STONE_EFFECT, "category": "mega_stone",
                               "mega_form": pid, "regulations": [TAG], "experimental": True})

    # 4. Moves the pool lacks, then provisional learnsets.
    for name in ADD_MOVES:
        if name not in moves:
            moves[name] = {**dump["moves"][name], "source": "engine dump for the M-D prediction (scripts/dump_md_species.mjs)"}
    for pid, sp in dump["species"].items():
        if pid in MEGA_OF:
            continue                        # Megas share their base form's learnset
        learnsets[pid] = {"moves": sorted(m for m in sp["learnset"] if m in moves), "source": LEARNSET_SOURCE}

    regs[TAG] = REGULATION_META
    regs["_comment"] = ("Metadata for regulation tags that need more than a name (label, experimental, based_on). "
                        "Tags absent here are ordinary published regulations. M-D-EXP holds the toolkit's own "
                        "Regulation M-D predictions (scripts/add_md_exp.py).")
    for name, data in (("pokedex.json", dex), ("items.json", items), ("learnsets.json", learnsets),
                       ("moves.json", moves), ("regulations.json", regs)):
        save(name, data, dry)
    print(f"{'(dry run) ' if dry else ''}{TAG}: carried {carried} M-C forms, added/updated {added or 'none'}, "
          f"stones {list(dump['stones'].values())}, learnsets {[p for p in dump['species'] if p not in MEGA_OF]}")


if __name__ == "__main__":
    main()
