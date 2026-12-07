// Bot-vs-bot duel: the "search" bot against the "smart" evaluator on mirror
// matches (both sides bring the same team, so the team can't decide it), each
// pairing played from both seats.
//   node duel.mjs [games-per-team=20] [format=gen9championsvgc2026regmd] [team.txt ...]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import ps from 'pokemon-showdown';
import { patchChampionsData, normalizeTeam, resolveFormat } from './server.mjs';
import { playGame, wilson } from './lab.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
const [, , nArg = '20', FMT = 'gen9championsvgc2026regmd', ...files] = process.argv;
const N = Number(nArg);
patchChampionsData();
const formatid = resolveFormat(FMT);
const dex = ps.Dex.forFormat(formatid);
const teamDir = path.join(here, '..', 'teams');
const paths = files.length ? files : fs.readdirSync(teamDir).filter((f) => f.endsWith('.txt')).map((f) => path.join(teamDir, f));
let W = 0, G = 0, errors = 0;
const t0 = Date.now();
for (const f of paths) {
  const load = () => { const t = ps.Teams.import(fs.readFileSync(f, 'utf8')) || []; return normalizeTeam(t, FMT).length ? null : t; };
  if (!load()) { console.log(`${path.basename(f)}: not legal in ${FMT}, skipped`); continue; }
  let w = 0, g = 0;
  for (let k = 0; k < N; k++) {
    const searchSeat = k % 2 ? 'p2' : 'p1';
    const seed = [(k * 131 + 17) & 0xffff, (k * 71 + 5) & 0xffff, (k * 29 + 3) & 0xffff, (k + 1) & 0xffff];
    const res = await playGame({ formatid, dex, p1: { name: 'A', team: load() }, p2: { name: 'B', team: load() }, seed,
      bots: { [searchSeat]: 'search', [searchSeat === 'p1' ? 'p2' : 'p1']: 'smart' }, timeoutMs: 180000,
      searchOpts: process.env.DUEL_FLAT ? { flat: true } : null });
    errors += res.errors.length; if (res.errors.length && process.env.DUEL_DEBUG) console.log('  ', k, res.errors.slice(0, 2), 'turns', res.turns);
    if (!res.winner) continue;
    g += 1; if (res.winner === searchSeat) w += 1;
  }
  W += w; G += g;
  console.log(`${path.basename(f).padEnd(40)} search ${w}-${g - w}`);
}
const iv = wilson(W, G);
console.log(`TOTAL search ${W}-${G - W}: ${(iv.rate * 100).toFixed(1)}% (95% range ${(iv.lo * 100).toFixed(0)}-${(iv.hi * 100).toFixed(0)}%), ${errors} errors, ${((Date.now() - t0) / 1000 / Math.max(1, G)).toFixed(1)}s per game`);
process.exit(0);
