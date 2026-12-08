"""Tournament stats from Limitless (play.limitlesstcg.com), by regulation.

Pulls public online VGC tournaments through Limitless's public API and writes
vgc_toolkit/data/tournament_stats.json: per regulation, for the whole
regulation and for its past 30 days, each Pokemon's usage, win rate, top-cut
rate, trend, common items/abilities/moves, best teammates, head-to-head
matchups ("weak against"), and the best cores.

* Regulation is decided by the event date (Limitless still labels M-D events
  "M-C"), and a team only counts if every Pokemon on it is legal there.
* A Mega counts as its Mega form when the Pokemon holds its stone.
* Win rates are match records from the standings (a tie counts half).
  Matchups come from the pairings: how a Pokemon's teams did against teams
  carrying the other Pokemon.
* Only aggregates are written. Player names never leave the local cache
  (.cache/limitless/, git-ignored), which also makes re-runs cheap: a finished
  event is fetched once.

Usage:  python scripts/ingest_limitless.py [--min-players 16] [--regulations M-C M-D] [--offline]

The API allows 50 requests per 5 minutes, so a first full pull of a long
regulation takes a while (two requests per event); later runs only fetch new events.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import time
import urllib.error
import urllib.request
from collections import Counter, defaultdict
from datetime import date, datetime, timedelta, timezone
from itertools import combinations
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
DATA = ROOT / "vgc_toolkit" / "data"
CACHE = ROOT / ".cache" / "limitless"
OUT = DATA / "tournament_stats.json"
API = "https://play.limitlesstcg.com/api"
UA = "vgc-toolkit-ingest (personal team builder)"

# First day of each regulation; one ends the day before the next starts.
REG_START = {"M-C": "2026-09-08", "M-D": "2026-12-01"}
WINDOW_DAYS = 30
TREND_DAYS = 15
FRESH_DAYS = 3          # events this recent may still change: refetch them

ID_FIXES = {"basculegion": "basculegion-m", "indeedee": "indeedee-m", "meowstic": "meowstic-m",
            "lycanroc": "lycanroc-day", "lycanroc-midnight": "lycanroc-night", "palafin": "palafin-zero",
            "tatsugiri-curly": "tatsugiri", "floette": "floette-eternal"}


def _reset_seconds(headers) -> int:
    """Seconds until the rate-limit window resets, from 'RateLimit: "50-in-5min"; r=0; t=6'."""
    m = re.search(r"\bt=(\d+)", headers.get("RateLimit", "") or "")
    return int(m.group(1)) if m else 30


def fetch(path: str, tries: int = 8):
    """GET from the API. Limitless allows 50 requests per 5 minutes without a key:
    when the window is spent, wait for it to reset rather than hammer the server."""
    req = urllib.request.Request(API + path, headers={"User-Agent": UA})
    for attempt in range(tries):
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                body = json.load(r)
                if re.search(r"\br=0\b", r.headers.get("RateLimit", "") or ""):
                    time.sleep(_reset_seconds(r.headers) + 1)
                return body
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None
            if e.code == 429:
                time.sleep(_reset_seconds(e.headers) + 1)
                continue
            if e.code >= 500:
                time.sleep(5 * (attempt + 1))
                continue
            raise
        except (urllib.error.URLError, TimeoutError):
            time.sleep(3 * (attempt + 1))
    raise RuntimeError(f"Limitless API kept failing for {path}")


def list_tournaments(since: str) -> list[dict]:
    out, page = [], 1
    while True:
        batch = fetch(f"/tournaments?game=VGC&limit=500&page={page}") or []
        out += batch
        if not batch or batch[-1]["date"][:10] < since or len(batch) < 500:
            return out
        page += 1


def event_data(t: dict, today: date, delay: float, offline: bool = False) -> dict | None:
    """Standings + pairings for one event, from the local cache when it is settled."""
    path = CACHE / f"{t['id']}.json"
    day = date.fromisoformat(t["date"][:10])
    if path.exists() and (offline or (today - day).days > FRESH_DAYS):
        return json.loads(path.read_text(encoding="utf-8"))
    if offline:
        return None
    standings = fetch(f"/tournaments/{t['id']}/standings")
    time.sleep(delay)
    if not standings:
        return None
    pairings = fetch(f"/tournaments/{t['id']}/pairings") or []
    time.sleep(delay)
    data = {"standings": standings, "pairings": pairings}
    CACHE.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data), encoding="utf-8")
    return data


class Resolver:
    """Limitless Pokemon id + held item -> toolkit pokedex id (Mega when it holds its stone)."""

    def __init__(self):
        self.dex = json.loads((DATA / "pokedex.json").read_text(encoding="utf-8"))
        self.megas = defaultdict(dict)        # base id -> {stone name: mega id}
        for pid, mon in self.dex.items():
            if mon.get("mega_of") and mon.get("mega_stone"):
                self.megas[mon["mega_of"]][mon["mega_stone"].lower()] = pid
        self.unknown = Counter()

    def resolve(self, lim_id: str, item: str | None) -> str | None:
        pid = ID_FIXES.get(lim_id, lim_id)
        if pid not in self.dex:
            flat = pid.replace("-", "")
            pid = next((k for k in self.dex if k.replace("-", "") == flat), None)
            if pid is None:
                self.unknown[lim_id] += 1
                return None
        return self.megas.get(pid, {}).get((item or "").lower(), pid)

    def legal(self, pid: str, reg: str) -> bool:
        return reg in self.dex[pid].get("regulations", [])

    def name(self, pid: str) -> str:
        return self.dex[pid]["name"]


def regulation_of(day: str, regs: list[str]) -> str | None:
    found = None
    for reg in sorted(REG_START, key=REG_START.get):
        if day >= REG_START[reg]:
            found = reg
    return found if found in regs else None


def reg_end(reg: str, today: date) -> date:
    later = sorted(d for d in REG_START.values() if d > REG_START[reg])
    return min(today, date.fromisoformat(later[0]) - timedelta(days=1)) if later else today


def rate(wins: float, games: float) -> float | None:
    return round(wins / games * 100, 1) if games else None


def top_shares(counter: Counter, total: int, n: int) -> list[list]:
    return [[k, round(v / total * 100, 1)] for k, v in counter.most_common(n)]


def aggregate(teams: list[dict], matches: list[tuple], start: date, end: date, events: int,
              resolver: Resolver) -> dict:
    """Stats for one regulation window. A team: {mons, sets, w, l, t, placing, day}.
    A match: (team a, team b, result for a: 1 win / 0 loss / 0.5 tie)."""
    n_teams = len(teams)
    mon = defaultdict(lambda: {"teams": 0, "w": 0.0, "g": 0, "top8": 0, "recent": 0, "earlier": 0,
                               "items": Counter(), "abilities": Counter(), "moves": Counter(),
                               "natures": Counter(), "mates": defaultdict(lambda: [0, 0.0, 0]),
                               "vs": defaultdict(lambda: [0.0, 0])})
    pairs, trios = defaultdict(lambda: [0, 0.0, 0]), defaultdict(lambda: [0, 0.0, 0])
    sixes = defaultdict(lambda: [0, 0.0, 0, 0, 999])    # entries, wins, games, top 8s, best placing
    split = end - timedelta(days=TREND_DAYS)
    floor = end - timedelta(days=2 * TREND_DAYS)
    recent_teams = sum(1 for t in teams if t["day"] > split)
    earlier_teams = sum(1 for t in teams if floor < t["day"] <= split)
    for t in teams:
        games = t["w"] + t["l"] + t["t"]
        wins = t["w"] + 0.5 * t["t"]
        for pid in t["mons"]:
            m = mon[pid]
            m["teams"] += 1; m["w"] += wins; m["g"] += games
            m["top8"] += 1 if (t["placing"] or 99) <= 8 else 0
            if t["day"] > split:
                m["recent"] += 1
            elif t["day"] > floor:
                m["earlier"] += 1
            s = t["sets"][pid]
            if s["item"]: m["items"][s["item"]] += 1
            if s["ability"]: m["abilities"][s["ability"]] += 1
            if s["nature"]: m["natures"][s["nature"]] += 1
            for mv in s["moves"]: m["moves"][mv] += 1
            for other in t["mons"]:
                if other != pid:
                    x = m["mates"][other]; x[0] += 1; x[1] += wins; x[2] += games
        if len(t["mons"]) == 6:
            x = sixes[tuple(sorted(t["mons"]))]
            x[0] += 1; x[1] += wins; x[2] += games
            x[3] += 1 if (t["placing"] or 99) <= 8 else 0
            x[4] = min(x[4], t["placing"] or 999)
        for size, store in ((2, pairs), (3, trios)):
            for combo in combinations(sorted(t["mons"]), size):
                x = store[combo]; x[0] += 1; x[1] += wins; x[2] += games
    for a, b, res in matches:
        for x in a["mons"]:
            for y in b["mons"]:
                v = mon[x]["vs"][y]; v[0] += res; v[1] += 1
                v = mon[y]["vs"][x]; v[0] += 1 - res; v[1] += 1

    top8_base = sum(1 for t in teams if (t["placing"] or 99) <= 8) / n_teams if n_teams else 0
    min_teams = max(8, round(n_teams * 0.004))
    out_mons = {}
    for pid, m in mon.items():
        if m["teams"] < min_teams:
            continue
        mates = sorted(((o, v) for o, v in m["mates"].items() if v[0] >= max(5, m["teams"] * 0.04)),
                       key=lambda kv: -kv[1][0])[:30]
        # Shrink toward 50% so a 3-0 sample doesn't top the matchup lists.
        shrunk = lambda v: (v[0] + 10) / (v[1] + 20)
        vs = sorted(((o, v) for o, v in m["vs"].items() if v[1] >= 20 and o in mon and mon[o]["teams"] >= min_teams),
                    key=lambda kv: shrunk(kv[1]))
        trend = None
        if recent_teams >= 50 and earlier_teams >= 50:
            trend = round((m["recent"] / recent_teams - m["earlier"] / earlier_teams) * 100, 1)
        out_mons[pid] = {
            "name": resolver.name(pid), "teams": m["teams"], "usage": round(m["teams"] / n_teams * 100, 1),
            "win_rate": rate(m["w"], m["g"]), "games": m["g"],
            "top_cut": round(m["top8"] / m["teams"] * 100, 1), "trend": trend,
            "items": top_shares(m["items"], m["teams"], 6), "abilities": top_shares(m["abilities"], m["teams"], 3),
            "moves": top_shares(m["moves"], m["teams"], 10), "natures": top_shares(m["natures"], m["teams"], 3),
            "teammates": [[o, round(v[0] / m["teams"] * 100, 1), rate(v[1], v[2]), v[2]] for o, v in mates],
            # Every opposing Pokemon with 20+ matches, worst matchup first.
            "matchups": [[o, rate(v[0], v[1]), v[1]] for o, v in vs],
        }

    def cores(store, keep):
        floor_teams = max(8, round(n_teams * 0.006))
        rows = []
        for combo, (n, w, g) in store.items():
            if n < floor_teams or g < 40 or any(p not in out_mons for p in combo):
                continue
            wr = rate(w, g)
            best_member = max(out_mons[p]["win_rate"] or 0 for p in combo)
            rows.append({"mons": list(combo), "teams": n, "usage": round(n / n_teams * 100, 1),
                         "win_rate": wr, "games": g, "lift": round(wr - best_member, 1)})
        return sorted(rows, key=lambda r: -r["teams"])[:keep]

    # The same six Pokemon entered at least three times. `score` is the win rate pulled
    # toward 50% (as if it had 20 more even matches), so a short hot streak doesn't lead.
    full = [{"mons": list(combo), "names": [resolver.name(p) for p in combo], "teams": n,
             "win_rate": rate(w, g), "games": g, "score": round((w + 10) / (g + 20) * 100, 1),
             "top8": top8, "best": best if best < 999 else None}
            for combo, (n, w, g, top8, best) in sixes.items() if n >= 3 and g >= 20]
    full = sorted(full, key=lambda r: (-r["score"], -r["teams"]))[:60]

    ranked = dict(sorted(out_mons.items(), key=lambda kv: -kv[1]["teams"]))
    for rank, entry in enumerate(ranked.values(), 1):
        entry["rank"] = rank
    return {"from": start.isoformat(), "to": end.isoformat(), "events": events, "teams": n_teams,
            "matches": len(matches), "top_cut_base": round(top8_base * 100, 1),
            "pokemon": ranked, "pairs": cores(pairs, 250), "trios": cores(trios, 200), "sixes": full}


# ---------- meta sets from team sheets ----------
# Open team sheets show item, ability, nature and moves but not SP spreads. A
# spread comes from the ladder file when the same Pokemon runs the same nature
# there; otherwise it is the standard one for the nature.
NATURES = {  # nature -> (boosted, lowered)
    "Adamant": ("atk", "spa"), "Brave": ("atk", "spe"), "Lonely": ("atk", "def"), "Naughty": ("atk", "spd"),
    "Modest": ("spa", "atk"), "Quiet": ("spa", "spe"), "Mild": ("spa", "def"), "Rash": ("spa", "spd"),
    "Timid": ("spe", "atk"), "Jolly": ("spe", "spa"), "Hasty": ("spe", "def"), "Naive": ("spe", "spd"),
    "Bold": ("def", "atk"), "Impish": ("def", "spa"), "Relaxed": ("def", "spe"), "Lax": ("def", "spd"),
    "Calm": ("spd", "atk"), "Careful": ("spd", "spa"), "Sassy": ("spd", "spe"), "Gentle": ("spd", "def"),
}


def assumed_spread(nature: str, moves: list[str], base: dict, move_db: dict) -> dict:
    """The textbook spread for a nature: fast attackers 2/32/32, slow or Trick
    Room attackers 32 HP / 32 attack, defensive natures 32 HP / 32 in the boosted stat."""
    up, down = NATURES.get(nature, (None, None))
    cats = [move_db[m]["category"] for m in moves if m in move_db]
    phys = cats.count("Physical") > cats.count("Special") or (
        cats.count("Physical") == cats.count("Special") and base["atk"] >= base["spa"])
    attack = "atk" if phys else "spa"
    if down in ("atk", "spa") and up not in ("atk", "spa"):
        attack = "spa" if down == "atk" else "atk"
    spread = {"hp": 0, "atk": 0, "def": 0, "spa": 0, "spd": 0, "spe": 0}
    offensive = bool(cats) and (cats.count("Physical") + cats.count("Special")) >= 2
    if up == "spe":
        spread.update({"hp": 2, attack: 32, "spe": 32})
    elif up in ("atk", "spa"):
        if down == "spe" or "Trick Room" in moves or base["spe"] < 75:
            spread.update({"hp": 32, up: 32, "spd": 2})
        else:
            spread.update({"hp": 2, up: 32, "spe": 32})
    elif up in ("def", "spd"):
        spread.update({"hp": 32, up: 32, ("spd" if up == "def" else "def"): 2})
    else:
        spread.update({"hp": 32, attack: 32, "def": 2} if offensive else {"hp": 32, "def": 17, "spd": 17})
    return spread


def build_meta_sets(teams: list[dict], reg: str, resolver: Resolver, label: str, max_sets: int = 3,
                    min_usage: float = 1.0) -> dict:
    """meta_sets.json-shaped data from tournament team sheets (see dataio.meta_sets)."""
    sys.path.insert(0, str(ROOT))
    from vgc_toolkit.core import teams as team_rules
    from vgc_toolkit.core.damage import Combatant
    from vgc_toolkit.core.stats import SPSpread

    move_db = json.loads((DATA / "moves.json").read_text(encoding="utf-8"))
    ladder_path = DATA / "meta_sets.json"
    ladder = json.loads(ladder_path.read_text(encoding="utf-8")) if ladder_path.exists() else {"info": {}, "pokemon": {}}
    n_teams = len(teams)
    seen = defaultdict(lambda: {"teams": 0, "groups": defaultdict(lambda: {"n": 0, "abilities": Counter(),
                                                                        "movesets": Counter()}),
                                "mates": Counter()})
    for t in teams:
        for pid in t["mons"]:
            s, e = t["sets"][pid], seen[pid]
            e["teams"] += 1
            g = e["groups"][(s["item"] or "", s["nature"] or "Serious")]
            g["n"] += 1
            g["abilities"][s["ability"] or ""] += 1
            g["movesets"][tuple(sorted(s["moves"]))] += 1
            for other in t["mons"]:
                if other != pid:
                    e["mates"][other] += 1

    out, dropped, assumed, borrowed = {}, 0, 0, 0
    for pid, e in sorted(seen.items(), key=lambda kv: -kv[1]["teams"]):
        usage = e["teams"] / n_teams * 100
        if usage < min_usage:
            continue
        mon = resolver.dex[pid]
        sets = []
        groups = sorted(e["groups"].items(), key=lambda kv: -kv[1]["n"])[:max_sets]
        shown = sum(g["n"] for _, g in groups) or 1
        for (item, nature), g in groups:
            if g["n"] < max(2, e["teams"] * 0.04):
                continue
            moves = list(g["movesets"].most_common(1)[0][0])
            ability = g["abilities"].most_common(1)[0][0] or None
            if ability not in mon["abilities"]:
                ability = mon["abilities"][0] if mon["abilities"] else None
            same = [s for s in ladder["pokemon"].get(pid, {}).get("sets", []) if s["alignment"] == nature]
            if same:
                spread, source = same[0]["spread"], f"ladder ({ladder['info'].get('label', 'ladder')})"
                borrowed += 1
            else:
                spread, source = assumed_spread(nature, moves, mon["base"], move_db), "assumed"
                assumed += 1
            member = team_rules.TeamMember(
                combatant=Combatant(pid, spread=SPSpread.from_dict(spread), alignment=nature,
                                    ability=ability, item=item or None), moves=moves)
            if team_rules.validate_member(member, reg):
                dropped += 1
                continue
            sets.append({"name": f"{item or 'No item'} {nature}", "alignment": nature, "spread": spread,
                         "item": item or None, "ability": ability, "moves": moves,
                         "weight": round(g["n"] / shown, 3), "spread_source": source})
        if sets:
            out[pid] = {"name": mon["name"], "usage": round(usage, 2), "sets": sets, "_mates": e["mates"],
                        "_teams": e["teams"]}
    for pid, entry in out.items():
        mates, total = entry.pop("_mates"), entry.pop("_teams")
        entry["teammates"] = [{"pokemon_id": o, "share": round(n / total, 4)}
                              for o, n in mates.most_common(30) if o in out][:12]
    print(f"{reg} meta sets: {len(out)} Pokemon, {sum(len(v['sets']) for v in out.values())} sets "
          f"({borrowed} with ladder spreads, {assumed} with assumed spreads, {dropped} dropped as not legal)")
    return {"info": {"label": label, "regulation": reg, "source": "tournaments",
                     "note": "Sets from Limitless open team sheets. Team sheets don't show SP spreads: each "
                             "set's spread_source says whether its spread comes from the ladder file "
                             "(same Pokemon and nature) or is the standard spread for its nature.",
                     "sources": [{"metagame": "Limitless online tournaments", "teams": n_teams}]},
            "pokemon": out}


def main() -> None:
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--min-players", type=int, default=16)
    ap.add_argument("--regulations", nargs="+", default=list(REG_START))
    ap.add_argument("--delay", type=float, default=0.35, help="seconds between API requests")
    ap.add_argument("--no-meta-sets", action="store_true",
                    help="don't write meta_sets_<REG>.json for regulations the ladder file doesn't cover")
    ap.add_argument("--offline", action="store_true",
                    help="rebuild from cached events only (one request, for the event list)")
    args = ap.parse_args()
    today = datetime.now(timezone.utc).date()
    resolver = Resolver()
    since = min(REG_START[r] for r in args.regulations)

    tournaments = [t for t in list_tournaments(since)
                   if t["players"] >= args.min_players and t["date"][:10] >= since
                   and date.fromisoformat(t["date"][:10]) <= today]
    print(f"{len(tournaments)} events with {args.min_players}+ players since {since}", flush=True)

    by_reg = defaultdict(lambda: {"teams": [], "matches": [], "events": []})
    skipped_events = illegal_teams = 0
    for i, t in enumerate(tournaments, 1):
        day = t["date"][:10]
        reg = regulation_of(day, args.regulations)
        if not reg:
            continue
        data = event_data(t, today, args.delay, args.offline)
        if i % 50 == 0:
            print(f"  {i}/{len(tournaments)} events read", flush=True)
        if not data:
            continue
        teams, listed = {}, 0
        for p in data["standings"]:
            deck = p.get("decklist")
            if not deck or not isinstance(deck, list):
                continue
            listed += 1
            sets, ok = {}, len(deck) == 6
            for m in deck:
                pid = resolver.resolve(m.get("id") or "", m.get("item"))
                if pid is None or not resolver.legal(pid, reg) or pid in sets:
                    ok = False
                    break
                sets[pid] = {"item": m.get("item"), "ability": m.get("ability"), "nature": m.get("nature"),
                             "moves": [x for x in (m.get("attacks") or []) if x]}
            if not ok:
                illegal_teams += 1
                continue
            rec = p.get("record") or {}
            teams[p.get("player")] = {"mons": tuple(sets), "sets": sets, "w": rec.get("wins", 0),
                                      "l": rec.get("losses", 0), "t": rec.get("ties", 0),
                                      "placing": p.get("placing"), "day": date.fromisoformat(day)}
        # An event where most lists aren't legal here ran other rules (or another game).
        if listed < 8 or len(teams) < listed * 0.7:
            skipped_events += 1
            continue
        bucket = by_reg[reg]
        bucket["events"].append(date.fromisoformat(day))
        bucket["teams"] += teams.values()
        for m in data["pairings"]:
            a, b = teams.get(m.get("player1")), teams.get(m.get("player2"))
            w = m.get("winner")
            if not a or not b or w in (-1, None, ""):
                continue
            res = 1.0 if w == m["player1"] else 0.0 if w == m["player2"] else 0.5
            bucket["matches"].append((a, b, res, date.fromisoformat(day)))

    out = {"info": {"source": "Limitless (play.limitlesstcg.com) public online tournaments",
                    "generated": today.isoformat(), "min_players": args.min_players,
                    "window_days": WINDOW_DAYS,
                    "note": "Match win rates from standings; a Mega counts as its Mega form when it holds its stone."},
           "regulations": {}}
    if OUT.exists():                       # keep regulations this run didn't touch
        out["regulations"] = json.loads(OUT.read_text(encoding="utf-8")).get("regulations", {})
    for reg in args.regulations:
        b = by_reg.get(reg)
        if not b or not b["teams"]:
            print(f"{reg}: no events found")
            continue
        start, end = date.fromisoformat(REG_START[reg]), reg_end(reg, today)
        cut = end - timedelta(days=WINDOW_DAYS)
        windows = {}
        for key, lo in (("all", start - timedelta(days=1)), ("30d", cut)):
            ts = [t for t in b["teams"] if t["day"] > lo]
            ms = [(a, c, r) for a, c, r, d in b["matches"] if d > lo]
            ev = sum(1 for d in b["events"] if d > lo)
            windows[key] = aggregate(ts, ms, max(start, lo + timedelta(days=1)), end, ev, resolver)
            if reg != max(REG_START, key=REG_START.get):     # full teams only for the current regulation
                windows[key].pop("sixes", None)
        out["regulations"][reg] = windows
        # A regulation the ladder file doesn't cover yet gets tournament-built meta sets,
        # so the Threat Scan, Weakness review and Team Preview know its metagame.
        ladder_reg = None
        if (DATA / "meta_sets.json").exists():
            ladder_reg = json.loads((DATA / "meta_sets.json").read_text(encoding="utf-8")).get("info", {}).get("regulation")
        if reg != ladder_reg and not args.no_meta_sets:
            recent = [t for t in b["teams"] if t["day"] > cut]
            label = f"tournaments {max(start, cut + timedelta(days=1)).isoformat()} to {end.isoformat()}"
            meta = build_meta_sets(recent, reg, resolver, label)
            if meta["pokemon"]:
                (DATA / f"meta_sets_{reg}.json").write_text(json.dumps(meta, indent=1) + "\n", encoding="utf-8")
        w = windows["all"]
        print(f"{reg}: {w['events']} events, {w['teams']} teams, {w['matches']} matches, "
              f"{len(w['pokemon'])} Pokemon ({w['from']} to {w['to']}); "
              f"past {WINDOW_DAYS} days: {windows['30d']['teams']} teams")
    OUT.write_text(json.dumps(out, separators=(",", ":"), ensure_ascii=False) + "\n", encoding="utf-8")
    print(f"wrote {OUT.relative_to(ROOT)} ({OUT.stat().st_size // 1024} KB); "
          f"skipped {skipped_events} events and {illegal_teams} teams not legal in their regulation")
    if resolver.unknown:
        print("unrecognised Pokemon ids:", dict(resolver.unknown.most_common(15)), file=sys.stderr)


if __name__ == "__main__":
    main()
