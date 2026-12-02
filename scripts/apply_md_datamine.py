"""Apply the Regulation M-D game data (scripts/md_changes.txt) to the data files.

scripts/md_changes.txt is the datamined change list for Regulation M-D
(2026-12-02): the 32 new forms with their base stats, abilities, types, weights
and Champions learnsets, and the 47 existing forms that gained moves. It
replaces the provisional mainline data scripts/add_md_release.py wrote:

1. New forms: types, base stats, abilities and weight are set from the game.
   Mega Tatsugiri's ability is Special Order (Sp. Atk +1 on entering battle),
   the release name of what the leaks called Premium Grade.
2. Learnsets of the new species are the game's lists, exactly. Megas and
   alternate formes share their species' list (the game repeats it per form;
   the script checks they match).
3. Moves the pool lacked come from scripts/md_species.json (engine definitions).
4. "Moves added" for existing Pokemon are appended to their learnsets.

Run after add_md_release.py. Idempotent.

Usage:  python scripts/apply_md_datamine.py [--dry-run]
"""

from __future__ import annotations

import argparse
import json
import re
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
from add_md_release import DATA, DUMP, load, save  # noqa: E402

SRC = Path(__file__).resolve().parent / "md_changes.txt"
LEARNSET_SOURCE = "champions: Regulation M-D game data (scripts/md_changes.txt, 2026-12-02)"
MOVE_SOURCE = "md_2026-12: gen9 mainline definition (move added to the pool with Regulation M-D)"
# Game form code -> toolkit id, where the name alone does not say it.
BY_CODE = {"0658001": "greninja-bond", "0978000": "tatsugiri", "0978001": "tatsugiri-droopy",
           "0978002": "tatsugiri-stretchy", "0978003": "tatsugiri-mega", "0978004": "tatsugiri-droopy-mega",
           "0978005": "tatsugiri-stretchy-mega", "0359002": "absol-mega-z",
           "0351000": "castform", "0351001": "castform", "0351002": "castform", "0351003": "castform",
           "0479000": "rotom", "0479001": "rotom-heat", "0479002": "rotom-wash", "0479003": "rotom-frost",
           "0479004": "rotom-fan", "0479005": "rotom-mow"}
STATS = ("hp", "atk", "def", "spa", "spd", "spe")


def form_id(name: str, code: str) -> str:
    if code in BY_CODE:
        return BY_CODE[code]
    base = re.sub(r"\s*\(.*\)$", "", name)
    pid = re.sub(r"[^a-z0-9]+", "-", base.lower()).strip("-")
    return pid + "-mega" if "(Mega " in name else pid


def parse(text: str):
    """-> (new, changed): lists of dicts keyed by toolkit id."""
    text = text.replace("\r\n", "\n").replace("’", "'")
    new_part, changed_part = text.split("CHANGED POK")
    out = []
    for part in (new_part, changed_part):
        entries = []
        for m in re.finditer(r"======\n\d+ - (.+?) \[(\d+)\]\n======\n(.*?)(?=\n======\n|\Z)", part, re.S):
            name, code, body = m.groups()
            e = {"id": form_id(name, code), "name": name, "moves": re.findall(r"^[-+] (.+)$", body, re.M)}
            if (s := re.search(r"^Base Stats: ([\d.]+)", body, re.M)):
                e["base"] = dict(zip(STATS, map(int, s.group(1).split("."))))
                abil = re.search(r"^Abilities: (.+)$", body, re.M).group(1)
                e["abilities"] = list(dict.fromkeys(re.sub(r" \((1|2|H)\)", "", a).strip() for a in abil.split("|")))
                e["types"] = [t.strip() for t in re.search(r"^Type: (.+)$", body, re.M).group(1).split("/")]
                w = float(re.search(r"^Weight: ([\d.]+)kg", body, re.M).group(1))
                e["weight_kg"] = int(w) if w == int(w) else w
            entries.append(e)
        out.append(entries)
    return out


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--dry-run", action="store_true")
    dry = ap.parse_args().dry_run
    new, changed = parse(SRC.read_text(encoding="utf-8"))
    assert len(new) == 32 and len(changed) == 47, (len(new), len(changed))
    dump = json.loads(DUMP.read_text(encoding="utf-8"))
    dex, learnsets, moves = load("pokedex.json"), load("learnsets.json"), load("moves.json")

    def root(pid):
        mon = dex[pid]
        r = mon.get("mega_of") or mon.get("forme_of") or pid
        return dex[r].get("forme_of") or r

    # moves the pool lacked
    added_moves = []
    for e in new + changed:
        for mv in e["moves"]:
            if mv not in moves:
                moves[mv] = {**dump["moves"][mv], "source": MOVE_SOURCE}
                added_moves.append(mv)

    # 1 + 2. the new forms
    stat_changes, set_changes = [], []
    for e in new:
        mon = dex[e["id"]]
        for key in ("types", "base", "abilities", "weight_kg"):
            if mon.get(key) != e[key]:
                stat_changes.append(f"{e['id']}.{key}: {mon.get(key)} -> {e[key]}")
                mon[key] = e[key]
        r = root(e["id"])
        want = {"moves": sorted(e["moves"]), "source": LEARNSET_SOURCE}
        if r != e["id"]:      # a Mega or alternate forme: must match its species
            base = next((x for x in new if x["id"] == r), None)
            have = sorted(base["moves"]) if base else learnsets[r]["moves"]
            assert have == want["moves"], f"{e['id']} learnset differs from {r}"
            continue
        if learnsets.get(r) != want:
            old = set(learnsets.get(r, {}).get("moves", []))
            set_changes.append(f"{r}: {len(old)} -> {len(want['moves'])} moves "
                               f"(+{len(set(want['moves']) - old)} / -{len(old - set(want['moves']))})")
            learnsets[r] = want

    # 4. moves added to existing Pokemon
    gained = []
    for e in changed:
        r = root(e["id"])
        ls = learnsets[r]
        for mv in e["moves"]:
            if mv not in ls["moves"]:
                ls["moves"] = sorted(ls["moves"] + [mv])
                gained.append(f"{r} +{mv}")

    for name, data in (("pokedex.json", dex), ("learnsets.json", learnsets), ("moves.json", moves)):
        save(name, data, dry)
    print(f"{'(dry run) ' if dry else ''}form data: {stat_changes or 'unchanged'}")
    print(f"learnsets: {set_changes or 'unchanged'}")
    print(f"new moves: {added_moves or 'none'}; gained: {gained or 'none'}; {len(moves)} moves in the pool")


if __name__ == "__main__":
    main()
