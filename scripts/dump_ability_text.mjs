// Build vgc_toolkit/data/ability_text.json: what every ability in the data set
// does, plus what it boosts, what it stops, and what stops it.
//
//   node scripts/dump_ability_text.mjs
//
// Descriptions come from the pokemon-showdown engine in sim/ (its `champions`
// mod first, so Champions-new abilities read as the game has them). OVERRIDES
// covers abilities the engine build does not know or that Champions changed.
// NOTES is hand-written doubles context; an ability without an entry simply
// shows its description.
import { createRequire } from 'node:module';
import fs from 'node:fs';

const require = createRequire(new URL('../sim/package.json', import.meta.url));
const { Dex } = require('pokemon-showdown');
const champions = Dex.mod('champions');
const gen9 = Dex.mod('gen9');
const DATA = new URL('../vgc_toolkit/data/', import.meta.url);
const read = (f) => JSON.parse(fs.readFileSync(new URL(f, DATA), 'utf8'));

const OVERRIDES = {
  'Aura Guard': 'Halves the damage this Pokemon takes from contact moves.',
  'Premium Grade': "Raises this Pokemon's Sp. Atk by 1 stage every time it enters battle. (Leaked, unconfirmed.)",
  'Water Compaction': "Raises this Pokemon's Defense by 2 stages after it is hit by a Water-type move.",
  'Run Away': 'This Pokemon can always switch out: trapping abilities and binding moves do not hold it.',
};

// boosts: what it powers up. counters: what it stops or punishes. countered_by: what shuts it down.
const NOTES = {
  'Intimidate': { counters: 'Physical attackers (their Attack drops one stage on entry).', countered_by: 'Defiant and Competitive (they gain +2), Guard Dog, Inner Focus, Own Tempo, Oblivious, Scrappy, Clear Body, White Smoke, Hyper Cutter, Mirror Armor, special attackers.' },
  'Defiant': { boosts: 'Attack +2 whenever a foe lowers one of its stats.', counters: 'Intimidate, Icy Wind, Snarl, Parting Shot, Electroweb.' },
  'Competitive': { boosts: 'Sp. Atk +2 whenever a foe lowers one of its stats.', counters: 'Intimidate, Icy Wind, Snarl, Parting Shot, Electroweb.' },
  'Guard Dog': { boosts: 'Attack +1 when Intimidated.', counters: 'Intimidate, and moves that force a switch.' },
  'Prankster': { boosts: 'Status moves get +1 priority: Tailwind, Taunt, Encore, screens.', countered_by: 'Dark types (immune to its status moves), Psychic Terrain, Armor Tail, Dazzling, Queenly Majesty.' },
  'Armor Tail': { counters: 'Priority moves aimed at its side: Fake Out, Sucker Punch, Extreme Speed, Aqua Jet, Grassy Glide, Prankster moves.', countered_by: 'Mold Breaker.' },
  'Psychic Surge': { boosts: 'Psychic moves x1.3 for grounded Pokemon; Expanding Force becomes a 120-power spread move.', counters: 'Priority into grounded targets: Fake Out, Sucker Punch, Grassy Glide, Extreme Speed.', countered_by: 'Another terrain or weather setter coming in later.' },
  'Grassy Surge': { boosts: 'Grass moves x1.3 for grounded Pokemon; Grassy Glide gains priority; grounded Pokemon heal 1/16 each turn.', counters: 'Earthquake, Bulldoze and Magnitude (halved).', countered_by: 'Another terrain setter coming in later.' },
  'Electric Surge': { boosts: 'Electric moves x1.3 for grounded Pokemon; Rising Voltage doubles.', counters: 'Sleep on grounded Pokemon (Spore, Yawn).', countered_by: 'Another terrain setter coming in later.' },
  'Misty Surge': { counters: 'Status conditions on grounded Pokemon; Dragon moves into them (halved).', countered_by: 'Another terrain setter coming in later.' },
  'Drought': { boosts: 'Fire moves x1.5; Solar Beam fires at once; Chlorophyll, Solar Power.', counters: 'Water moves (halved).', countered_by: 'Rain, sand or snow set afterwards.' },
  'Drizzle': { boosts: 'Water moves x1.5; Hurricane and Thunder never miss; Swift Swim.', counters: 'Fire moves (halved).', countered_by: 'Sun, sand or snow set afterwards.' },
  'Sand Stream': { boosts: 'Rock types get x1.5 Sp. Def; Sand Rush, Sand Force.', counters: 'Focus Sash and Multiscale (chip damage each turn), Solar Beam.', countered_by: 'Other weather set afterwards.' },
  'Snow Warning': { boosts: 'Ice types get x1.5 Defense; Blizzard never misses; Aurora Veil can be set.', countered_by: 'Other weather set afterwards.' },
  'Swift Swim': { boosts: 'Speed doubles in rain.', countered_by: 'Changing the weather, Trick Room.' },
  'Chlorophyll': { boosts: 'Speed doubles in sun.', countered_by: 'Changing the weather, Trick Room.' },
  'Sand Rush': { boosts: 'Speed doubles in sand.', countered_by: 'Changing the weather, Trick Room.' },
  'Unburden': { boosts: 'Speed doubles once its item is used or lost: terrain Seeds, Focus Sash, White Herb.', countered_by: 'Switching it out (the boost ends), Trick Room, priority.' },
  'Speed Boost': { boosts: 'Speed +1 at the end of every turn.', countered_by: 'Trick Room, Fake Out on the first turn, priority.' },
  'Aerilate': { boosts: 'Normal moves become Flying with x1.2 power: Double-Edge, Hyper Voice, Return.', countered_by: 'Rock, Steel and Electric types; Intimidate for the physical moves.' },
  'Pixilate': { boosts: 'Normal moves become Fairy with x1.2 power: Hyper Voice, Hyper Beam, Quick Attack.', countered_by: 'Steel, Fire and Poison types; Soundproof for Hyper Voice.' },
  'Refrigerate': { boosts: 'Normal moves become Ice with x1.2 power.', countered_by: 'Steel, Fire and Water types; Thick Fat.' },
  'Dragonize': { boosts: 'Normal moves become Dragon with x1.2 power.', countered_by: 'Fairy types (immune), Steel types.' },
  'Liquid Voice': { boosts: 'Sound moves become Water: Hyper Voice is a Water spread move.', countered_by: 'Water Absorb, Storm Drain, Dry Skin, Soundproof.' },
  'Tough Claws': { boosts: 'Contact moves x1.3.', countered_by: 'Rocky Helmet, Rough Skin, Aura Guard, Intimidate.' },
  'Adaptability': { boosts: 'Same-type attack bonus is x2 in place of x1.5.' },
  'Huge Power': { boosts: 'Attack is doubled.', countered_by: 'Intimidate, burns, Skill Swap, Neutralizing Gas.' },
  'Pure Power': { boosts: 'Attack is doubled.', countered_by: 'Intimidate, burns, Skill Swap, Neutralizing Gas.' },
  'Parental Bond': { boosts: 'Every attack hits twice, the second hit at a quarter power; secondary effects get two chances.', counters: 'Focus Sash, Multiscale, Sturdy, Substitute.', countered_by: 'Rocky Helmet and Rough Skin (they trigger twice), Intimidate.' },
  'Technician': { boosts: 'Moves of 60 power or less x1.5: Bullet Punch, Fake Out, Mach Punch, Aqua Jet.' },
  'Sheer Force': { boosts: 'Moves with a secondary effect x1.3, without the effect; no Life Orb recoil on them.' },
  'Iron Fist': { boosts: 'Punching moves x1.2: Drain Punch, Ice Hammer, Double Shock, Mach Punch.' },
  'Sharpness': { boosts: 'Slicing moves x1.5: Night Slash, Psycho Cut, Sacred Sword, Leaf Blade.' },
  'Strong Jaw': { boosts: 'Biting moves x1.5: Crunch, Ice Fang, Psychic Fangs.' },
  'Mega Launcher': { boosts: 'Pulse and aura moves x1.5: Water Pulse, Aura Sphere, Dark Pulse, Dragon Pulse.' },
  'Punk Rock': { boosts: 'Its sound moves x1.3: Overdrive, Boomburst.', counters: 'Sound moves into it (halved): Hyper Voice.' },
  'Skill Link': { boosts: 'Multi-hit moves always hit five times: Pin Missile, Rock Blast, Bullet Seed.', counters: 'Focus Sash, Multiscale, Substitute.' },
  'Fairy Aura': { boosts: 'Fairy moves from every Pokemon on the field x1.33.' },
  'Steely Spirit': { boosts: 'Steel moves from itself and its ally x1.5.' },
  'Fire Mane': { boosts: 'Its offensive stat is x1.5 when using a Fire move.' },
  'Water Bubble': { boosts: 'Its Water moves are doubled.', counters: 'Fire moves into it (halved); burns.' },
  'Solar Power': { boosts: 'Sp. Atk x1.5 in sun, at the cost of 1/8 HP a turn.', countered_by: 'Changing the weather.' },
  'Sand Force': { boosts: 'Rock, Ground and Steel moves x1.3 in sand.', countered_by: 'Changing the weather.' },
  'Supreme Overlord': { boosts: 'Attack and Sp. Atk +10% for each fainted ally, up to +50%.' },
  'Contrary': { boosts: 'Stat changes are reversed: Close Combat and Superpower raise its stats.', counters: 'Intimidate (raises its Attack).' },
  'Protean': { boosts: 'Becomes the type of the first move it uses each time it enters, so that move gets the same-type bonus.' },
  'Libero': { boosts: 'Becomes the type of the first move it uses each time it enters, so that move gets the same-type bonus.' },
  'Multiscale': { counters: 'The first hit it takes at full HP (halved).', countered_by: 'Chip damage first: Fake Out, sand, Rocky Helmet, multi-hit moves, Mold Breaker.' },
  'Levitate': { counters: 'Ground moves, Spikes; terrain does not affect it either.', countered_by: 'Mold Breaker, Gravity, Iron Ball.' },
  'Eelevate': { boosts: 'Highest stat +1 when it knocks out a Pokemon.', counters: 'Ground moves.', countered_by: 'Mold Breaker, Gravity.' },
  'Flash Fire': { boosts: 'Its Fire moves x1.5 after absorbing one.', counters: 'Fire moves (immune).', countered_by: 'Mold Breaker.' },
  'Lightning Rod': { boosts: 'Sp. Atk +1 for each Electric move absorbed.', counters: "Electric moves aimed at either Pokemon on its side.", countered_by: 'Mold Breaker, spread moves of other types.' },
  'Storm Drain': { boosts: 'Sp. Atk +1 for each Water move absorbed.', counters: "Water moves aimed at either Pokemon on its side.", countered_by: 'Mold Breaker.' },
  'Water Absorb': { counters: 'Water moves (heals a quarter HP).', countered_by: 'Mold Breaker.' },
  'Volt Absorb': { counters: 'Electric moves (heals a quarter HP).', countered_by: 'Mold Breaker.' },
  'Sap Sipper': { boosts: 'Attack +1 for each Grass move absorbed.', counters: 'Grass moves, Spore, Rage Powder.', countered_by: 'Mold Breaker.' },
  'Thick Fat': { counters: 'Fire and Ice moves (halved).', countered_by: 'Mold Breaker.' },
  'Heatproof': { counters: 'Fire moves and burn damage (halved).', countered_by: 'Mold Breaker.' },
  'Thermal Exchange': { boosts: 'Attack +1 when hit by a Fire move.', counters: 'Burns (immune).' },
  'Filter': { counters: 'Super effective hits (x0.75).', countered_by: 'Mold Breaker.' },
  'Solid Rock': { counters: 'Super effective hits (x0.75).', countered_by: 'Mold Breaker.' },
  'Aura Guard': { counters: 'Contact moves (halved): Close Combat, Wave Crash, Kowtow Cleave, Fake Out.', countered_by: 'Special attacks, Earthquake, Rock Slide and other non-contact moves.' },
  'Magic Bounce': { counters: 'Taunt, Encore, Spore, Will-O-Wisp, Thunder Wave, Parting Shot (bounced back).', countered_by: 'Mold Breaker.' },
  'Good as Gold': { counters: 'Every status move aimed at it: Taunt, Encore, Spore, Will-O-Wisp, Fake Tears.' },
  'Inner Focus': { counters: 'Flinching (Fake Out, Rock Slide) and Intimidate.' },
  'Own Tempo': { counters: 'Confusion and Intimidate.' },
  'Oblivious': { counters: 'Taunt, Attract and Intimidate.' },
  'Scrappy': { boosts: 'Normal and Fighting moves hit Ghost types.', counters: 'Intimidate.' },
  'Clear Body': { counters: 'Stat drops from foes: Intimidate, Icy Wind, Snarl.' },
  'Mirror Armor': { counters: 'Stat drops from foes (bounced back): Intimidate, Icy Wind, Snarl.' },
  'Mold Breaker': { counters: 'Defensive abilities: Levitate, Multiscale, Magic Bounce, Flash Fire, Armor Tail, Unaware, Sturdy.' },
  'Unaware': { counters: 'Stat boosts on the opponent: Swords Dance, Nasty Plot, Defiant, Calm Mind.', countered_by: 'Mold Breaker.' },
  'Shadow Tag': { counters: 'Switching (foes cannot switch out).', countered_by: 'Ghost types, Run Away, U-turn, Volt Switch, Parting Shot, Shed Shell.' },
  'Rough Skin': { counters: 'Contact attackers (1/8 HP each hit): Fake Out, multi-hit and Parental Bond moves.', countered_by: 'Special and non-contact moves.' },
  'Poison Touch': { boosts: '30% chance to poison with each contact move.' },
  'Regenerator': { boosts: 'Heals a third of its HP when it switches out.', countered_by: 'Trapping (Shadow Tag).' },
  'Stalwart': { counters: 'Redirection: Follow Me, Rage Powder, Lightning Rod, Storm Drain.' },
  'Unseen Fist': { counters: 'Protect and Detect, when it uses a contact move.' },
  'Piercing Drill': { counters: 'Protect and Detect: its contact moves go through for a quarter damage.' },
  'No Guard': { boosts: 'Every move used by or against it hits: Zap Cannon, Focus Blast, Hurricane, Dynamic Punch.', countered_by: 'It cannot dodge either: opposing inaccurate moves always land.' },
  'Hospitality': { boosts: 'Heals its ally a quarter HP when it enters.' },
  'Spicy Spray': { counters: 'Physical attackers that hit it (they are burned).', countered_by: 'Fire types, Guts, Water Bubble, Thermal Exchange.' },
  'Mega Sol': { boosts: 'Its own moves act as if in sun: Fire x1.5, Solar Beam at once, whatever the real weather.' },
  'Commander': { boosts: 'Inside an allied Dondozo it cannot be hit and Dondozo gets +2 to every stat.', countered_by: 'Knocking out Dondozo, Haze, Unaware, Clear Smog.' },
  'Premium Grade': { boosts: 'Sp. Atk +1 on every entry, so pivoting keeps re-arming it.', countered_by: 'Haze, Unaware, Clear Smog, Snarl.' },
  'Water Compaction': { boosts: 'Defense +2 after a Water hit.', counters: 'Repeated physical Water moves: Aqua Jet, Liquidation, Wave Crash, if it survives the first.', countered_by: 'Special Water moves, which ignore the Defense boost.' },
  'Sturdy': { counters: 'One-hit knockouts from full HP.', countered_by: 'Chip damage first, multi-hit moves, Mold Breaker.' },
  'Stamina': { boosts: 'Defense +1 every time it is hit.', countered_by: 'Special attackers.' },
  'Friend Guard': { counters: 'Damage to its ally (x0.75).' },
  'Neutralizing Gas': { counters: 'Every other ability on the field while it is out.' },
  'Trace': { boosts: "Copies a foe's ability on entry." },
  'Moxie': { boosts: 'Attack +1 for each knockout.' },
  'Sniper': { boosts: 'Critical hits deal x2.25 in place of x1.5.' },
  'Guts': { boosts: 'Attack x1.5 while statused; burn does not cut its Attack.', counters: 'Will-O-Wisp, Spicy Spray.' },
  'Berserk': { boosts: 'Sp. Atk +1 when it drops below half HP.' },
  'Bulletproof': { counters: 'Ball and bomb moves: Shadow Ball, Sludge Bomb, Aura Sphere, Weather Ball, Focus Blast.' },
  'Soundproof': { counters: 'Sound moves: Hyper Voice, Boomburst, Overdrive, Perish Song.' },
  'Purifying Salt': { counters: 'Status conditions; Ghost moves (halved).' },
  'Cursed Body': { boosts: '30% chance to disable a move that hits it.' },
  'Infiltrator': { counters: 'Substitute, Reflect, Light Screen, Aurora Veil, Safeguard.' },
  'Innards Out': { boosts: 'When knocked out, the attacker loses HP equal to what it had left.' },
};

const names = new Set();
for (const mon of Object.values(read('pokedex.json'))) for (const a of mon.abilities || []) names.add(a);
for (const a of Object.keys(read('speed_abilities.json'))) if (!a.startsWith('_')) names.add(a);
for (const a of Object.keys(OVERRIDES)) names.add(a);

const out = { _note: 'Generated by scripts/dump_ability_text.mjs: engine descriptions plus hand-written doubles notes (boosts / counters / countered_by).' };
const missing = [];
for (const name of [...names].sort()) {
  const a = champions.abilities.get(name).exists ? champions.abilities.get(name) : gen9.abilities.get(name);
  const desc = OVERRIDES[name] || (a.exists ? (a.shortDesc || a.desc) : '');
  if (!desc) missing.push(name);
  out[name] = { desc, ...(NOTES[name] || {}) };
}
const unknownNotes = Object.keys(NOTES).filter((n) => !names.has(n));
fs.writeFileSync(new URL('ability_text.json', DATA), JSON.stringify(out, null, 1) + '\n');
console.log(`ability_text.json: ${names.size} abilities, ${Object.keys(NOTES).filter((n) => names.has(n)).length} with notes`);
if (missing.length) console.log('no description for:', missing.join(', '));
if (unknownNotes.length) console.log('notes for abilities not in the data (skipped):', unknownNotes.join(', '));
