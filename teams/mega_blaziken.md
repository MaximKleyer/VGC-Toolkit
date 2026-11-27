# Mega Blaziken for Regulation M-C

> Built 2026-09-25 with the Champions VGC Toolkit: the damage calc, the Wolfe playbook check, and about 200,000 bot-vs-bot games in the Matchup Lab.
> Pastes for the Team Builder: [`mega_blaziken_kingambit.txt`](mega_blaziken_kingambit.txt) (recommended) and [`mega_blaziken_psychic_terrain.txt`](mega_blaziken_psychic_terrain.txt) (your Indeedee-F idea).

**Five fixed members and one flex slot.**

| | Pokémon | Item | Job |
|---|---|---|---|
| ✦ | **Mega Blaziken** | Blazikenite | The burst. Speed Boost; one-shots Kingambit, Incineroar, Charizard Y, Sinistcha and Mega Raichu Y from +0 |
| | **Sneasler** | White Herb *(Psychic Seed in the terrain version)* | Second fast attacker. Close Combat, Dire Claw for Fairies, Unburden Speed |
| | **Rotom-Wash** | Sitrus Berry | Glue. Immune to Ground, resists Water and Flying; beats Basculegion, Pelipper and Garchomp |
| | **Incineroar** | Rocky Helmet | Intimidate, Fake Out and Parting Shot |
| | **Archaludon** | Leftovers | The anchor. Walls Basculegion, Farigiraf and Kingambit; after its charge turn, Electro Shot one-shots Water and Flying types |
| flex | **Kingambit** *(or Indeedee-F)* | Chople Berry *(or Terrain Extender)* | Late-game closer with Sucker Punch *(or 8 turns of Psychic Terrain and Follow Me)* |

## The short version

- **Mega Blaziken is worth building around.** Bringing it raised the win rate in every team tested, by 9 to 13 points in most. The lab put it in the chosen four against all 19 opponents, and it one-shots half the top ten from +0.
- **Your Psychic Terrain plan works mechanically, but it cost games in every test.** With Indeedee-F and a Psychic Seed Sneasler, the six won **75%** of fresh test games. Swapping Indeedee-F for Kingambit, and the Seed for White Herb, raised that to **82%**, better in 12 of the 19 matchups. In the quicker version of the test the two scored 71% and 83%, against 72% for a strong standard ladder team.
- **So ladder the Kingambit version.** Keep the Indeedee-F version as a side option; section 1 explains where the terrain still earns its slot.
- **Turn one:** your Detect plan and attacking behind Fake Out finished within three points of each other (68% and 71%). Attack into Tailwind and Trick Room teams; Detect into Incineroar with Garchomp or Charizard Y.
- **Intimidate, not Speed, is the real limit.** At −1 Attack, every Blaziken one-hit KO below becomes a two-hit KO. Incineroar is on 35% of ladder teams.

## 1 · Your three ideas, checked

### "Protect turn 1 for the Speed Boost, then outspeed everything"

| Stage | Adamant Mega Blaziken | What it outspeeds |
|---|---|---|
| +0 | 152 | Kingambit, Incineroar, Farigiraf, Sinistcha, Charizard Y (120). Loses to Garchomp and Mega Floette 169, Whimsicott 184, Sneasler 189 |
| **+1** | **228** | Every unboosted ladder set without a Choice Scarf. The fastest is Mega Aerodactyl at 222 |
| +2 | 304 | Scarf Garchomp 231, Scarf Ninetales-Alola 265 |
| +3 | 380 | Tailwind Whimsicott 368, Tailwind Mega Staraptor 356 |

- **The boost doesn't need Detect.** Blaziken Mega Evolves at the start of turn one, and Speed Boost fires at the end of every turn, attacking or not. Detect buys survival, not the boost.
- **+1 isn't quite everything.** Scarf Garchomp (231), Scarf Ninetales-Alola (265), a Sneasler whose Focus Sash has popped (378) and most Tailwind teams still move first.
- **Detect when a spread move threatens Blaziken.** Garchomp's Earthquake one-shots it from full (126-151%), and so do Mega Blastoise's Water Spout and rain Weather Ball. Redirection and Fake Out don't stop spread moves.

What the turn-one tests say, playing the same games with only turn one scripted:

**Kingambit version** (Blaziken + Incineroar lead, Archaludon + Rotom-Wash behind; 380 games per plan):

| Turn-one plan | Win rate | Clearly better into |
|---|---|---|
| Incineroar Fake Out, Blaziken attacks | 71% | Tailwind (80% vs 65% for Detect), hard Trick Room (80% vs 60%), the Basculegion, Garchomp, Kingambit core (85% vs 50%) |
| Blaziken attacks, Incineroar free | 70% | Same pattern |
| Blaziken Detects, Incineroar free | 68% | Incineroar + Garchomp + Charizard Y (75% vs 55%), Twilite's Salamence and Raichu Y team (75% vs 50%), rain (90%) |
| Let the bot decide | 67% | Nothing |

**Terrain version** (Blaziken + Indeedee-F lead, Sneasler + Rotom-Wash behind): Detect with Expanding Force won 41%, Follow Me plus a Blaziken attack 39%, and the bot's own choice 34%. Detect was far better into Garchomp teams (70% vs 40%); Follow Me was better into Mega Staraptor, Farigiraf and Mega Raichu Y teams.

**Verdict:** your Detect plan is sound, but it isn't automatically best. Attack turn one into Tailwind and Trick Room setters, and Detect into Intimidate plus Earthquake or sun.

### "Indeedee-F's Psychic Terrain to block priority"

The mechanic works. Every priority move aimed at a grounded Pokémon fails, and Blaziken, Sneasler, Indeedee-F, Incineroar, Archaludon and Kingambit are all grounded.

- **Blocked:** Fake Out (Incineroar, Sneasler, Mega Raichu Y, Rillaboom), Sucker Punch (Kingambit, Mega Mawile), Aqua Jet (Basculegion), Extreme Speed (Arcanine-Hisui, Dragonite), Quick Attack (Sylveon), Grassy Glide, and Prankster status moves such as Whimsicott's Encore and Grimmsnarl's Taunt.
- **Not blocked:** spread moves, Trick Room, Tailwind, Rage Powder and Follow Me.
- **Terrain Extender stretches it to 8 turns**, most of a game, even after Indeedee-F faints.

In testing, bringing Indeedee-F lowered the win rate by 12 to 20 points in each of ten candidate teams and against all 19 opponents. The likely reasons:

- **It turns off your own priority.** Incineroar's and Sneasler's Fake Out, and Kingambit's Sucker Punch, fail into grounded targets while your terrain is up.
- **It powers up their Psychic moves** into your two Psychic-weak attackers. Farigiraf's Psychic one-shots Blaziken inside your terrain (108-130%) and only 6% of the time outside it (85-101%).
- **It's a slot with little damage, and it's weak to Dark.** Expanding Force does 45-54% to Garchomp. Indeedee-F is Psychic/Normal in Champions, not Fairy, so Kingambit's Kowtow Cleave (48% of teams) one-shots it (112-132%). Only a maxed-Defense spread survives it most of the time.
- **Terrain wars:** when two Surge users lead, the slower one's terrain stays. At 94 Speed, Indeedee-F beats a 105-Speed Rillaboom and loses to Pincurchin.

The bot may under-use Follow Me, so a human pilot will do better than these numbers. The terrain version lost least against Fake Out and Prankster teams (Whimsicott, Sneasler, Mega Raichu Y and Rillaboom squads). If you try it, bring it there.

### "Sneasler with Psychic Seed for speed and bulk"

Also right. The Seed pops as soon as Sneasler is on the field with Psychic Terrain up. Unburden doubles its Speed to **344**, faster than every ladder set except Tailwind users and another boosted Sneasler, and it gains +1 Sp. Def, which turns these one-hit KOs into survivals:

| Hit on Sneasler in the terrain | Without the boost | With the Seed's +1 Sp. Def |
|---|---|---|
| Mega Charizard Y Weather Ball (sun) | 126-149% | 85-100% |
| Mega Floette Light of Ruin | 104-123% | 69-83% |
| Sylveon Hyper Beam | 122-144% | 81-96% |
| Pelipper Hurricane (rain) | 119-139% | 78-93% |
| Farigiraf Psychic | 217-260% | 148-176%, still a KO |

- **Psychic moves still kill it** (4× weak, and your terrain boosts them). Physical hits are unchanged: Earthquake, Brave Bird and Wave Crash all one-shot it.
- **Without Indeedee-F in the four, the Seed does nothing.** That's why the Kingambit version switches to **White Herb**: Close Combat's defense drops pop the Herb, and Unburden doubles Speed from the second turn. Fake Out comes back too, since there's no terrain to block it.
- **Adamant over Jolly.** After Unburden it outspeeds everything anyway, and Adamant makes Close Combat a 62% one-hit KO on Kingambit, Incineroar and Mega Raichu Y, where Jolly rolls only 6-12%.

## 2 · The team

```
Blaziken-Mega @ Blazikenite
Ability: Speed Boost
Level: 50
EVs: 2 HP / 32 Atk / 32 Spe
Adamant Nature
- Flare Blitz
- Close Combat
- Rock Slide
- Detect

Sneasler @ White Herb
Ability: Unburden
Level: 50
EVs: 2 HP / 32 Atk / 32 Spe
Adamant Nature
- Close Combat
- Dire Claw
- Fake Out
- Protect

Rotom-Wash @ Sitrus Berry
Ability: Levitate
Level: 50
EVs: 32 HP / 4 Def / 22 SpA / 6 SpD / 2 Spe
Modest Nature
- Hydro Pump
- Thunderbolt
- Will-O-Wisp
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

Archaludon @ Leftovers
Ability: Stamina
Level: 50
EVs: 32 HP / 1 Def / 1 SpA / 29 SpD / 3 Spe
Bold Nature
- Electro Shot
- Flash Cannon
- Protect
- Dragon Pulse

Kingambit @ Chople Berry
Ability: Defiant
Level: 50
EVs: 32 HP / 32 Atk / 1 SpD / 1 Spe
Adamant Nature
- Kowtow Cleave
- Iron Head
- Sucker Punch
- Protect
```

| Pokémon | HP / Atk / Def / SpA / SpD / Spe | Why this set |
|---|---|---|
| Mega Blaziken | 157 / 233 / 100 / 135 / 100 / 152 | Exactly the set the 1760+ ladder's Blaziken players run. Adamant makes Flare Blitz and Close Combat guaranteed one-hit KOs on Chople Berry Kingambit and on Incineroar; Jolly only rolls them. Rock Slide is for Charizard Y (106-125%) |
| Sneasler | 157 / 200 / 80 / 54 / 100 / 172 (344 after the Herb) | Dire Claw one-shots Mega Floette and does 88-104% to Sylveon. Fake Out buys Blaziken a safe turn |
| Rotom-Wash | 157 / 76 / 131 / 161 / 133 / 108 | Hydro Pump for Garchomp, Incineroar and Arcanine-Hisui. Thunderbolt for Basculegion, Pelipper, Staraptor and Aerodactyl. Will-O-Wisp for Kingambit and Garchomp |
| Incineroar | 202 / 137 / 143 / 90 / 122 / 80 | Throat Chop because Champions' Incineroar has no Knock Off. Rocky Helmet punishes Fake Out and Close Combat |
| Archaludon | 197 / 112 / 166 / 146 / 114 / 108 | Stamina raises Defense with every hit. Electro Shot charges one turn (+1 Sp. Atk), then one-shots Basculegion, Pelipper, Mega Staraptor and Mega Blastoise. It fires instantly in rain |
| Kingambit | 207 / 205 / 140 / 72 / 106 / 71 | Kowtow Cleave one-shots Basculegion, Mega Delphox and Gholdengo; Iron Head one-shots Mega Floette. Sucker Punch closes games |

**The terrain version** swaps Kingambit for Indeedee-F and Sneasler's White Herb for a Psychic Seed (Taunt instead of Fake Out):

```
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
```

Indeedee-F is Relaxed with 32 HP / 6 Def / 8 SpD, which always survives Scarf Basculegion's Wave Crash, Sylveon's Hyper Beam and sun Weather Ball. The rest goes into Expanding Force, which hits both foes in the terrain. Sneasler's Taunt stops Trick Room: it lands before Trick Room's −7 priority.

## 3 · Speed tiers

| Speed | Pokémon |
|---|---|
| 378 | An opposing Sneasler after its Sash or Herb pops |
| **344** | **Your Sneasler after its Herb or Seed** |
| **304** | **Your Blaziken at +2** |
| 265 | Scarf Ninetales-Alola |
| 231 | Scarf Garchomp |
| **228** | **Your Blaziken at +1** |
| 222 | Mega Aerodactyl |
| 214 | Scarf Basculegion |
| 204 | Mega Delphox |
| 190 | Mega Raichu Y |
| 189 | Sneasler, Mega Froslass |
| 184 | Whimsicott |
| 178 | Mega Staraptor, Mega Metagross |
| **172** | **Your Sneasler before its item pops** |
| 169 | Garchomp, Mega Floette |
| **152** | **Your Blaziken at +0** |
| **108** | **Your Rotom-Wash and Archaludon** |
| **80** | **Your Incineroar** |
| **71** | **Your Kingambit** |

Tailwind doubles speed: Garchomp and Mega Floette reach 338, Mega Staraptor 356, Whimsicott 368. Your boosted Sneasler (344) still outruns Tailwind Garchomp and Mega Floette, but not Whimsicott or Mega Staraptor; Blaziken needs +3 for those.

## 4 · How to play it

**Leads.** Blaziken with Incineroar is the classic: Fake Out plus Intimidate covers Blaziken's first turn. Blaziken with Sneasler is the fast lead, with Sneasler providing the Fake Out. The lab's picks for each opponent are in section 5.

**Turn-one rules**

1. **Into Garchomp, Mega Blastoise or rain:** Blaziken Detects while its partner Fake Outs or attacks. Next turn it is at 228 and outruns everything except Choice Scarf users and a boosted Sneasler.
2. **Into single-target leads** (Kingambit, Mega Staraptor, Farigiraf, Mega Raichu Y): Fake Out the biggest threat and attack at once. Blaziken outspeeds Kingambit (152 against 71) and one-shots it; its only faster move, Sucker Punch, is resisted.
3. **Kingambit on their side:** it Sucker Punches whatever attacks. Detect or Protect baits it; Rotom-Wash's Will-O-Wisp cripples it.

**Intimidate.** After it, Close Combat does 73-87% to Kingambit and 74-87% to Incineroar, no longer a KO. Your options:

- Pivot Blaziken out and back in, which clears the drop but also the Speed Boosts.
- Let Rotom-Wash and Archaludon, your special attackers, handle their Incineroar.
- Run Swords Dance over Rock Slide. One Swords Dance after Intimidate still leaves +1, enough to one-shot Garchomp, Kingambit, Incineroar, Archaludon, Sylveon and Mega Floette. In testing it scored about the same as Rock Slide (section 7), so it's a matter of taste.

**Trick Room** (Sinistcha 25%, Farigiraf 18%): Fake Out the setter on turn one while Blaziken hits it. If the room goes up, Protect and switch to stall its four turns. Kingambit (71) and Incineroar (80) are your best attackers under it.

**Tailwind:** Detect through it or remove the setter; boosted Sneasler at 344 still outruns Tailwind Garchomp and Mega Floette (338).

**Garchomp** is the matchup to respect. Five of your six are weak to Ground. Rotom-Wash is immune and Archaludon takes Earthquake at 61-73%, and Intimidate plus Dragon Pulse or Hydro Pump removes it.

## 5 · Team preview guide

The lead and back two the Matchup Lab settled on against each opponent in the test set, with the win rate over 80 fresh games. The hardest matchups are at the top.

| Their six | Lead | Back | Win rate | Their best lead against you |
|---|---|---|---|---|
| Mega Raichu Y, Farigiraf, Basculegion, Sylveon, Garchomp, Incineroar | **Blaziken + Rotom-W** | Archaludon, Kingambit | 60% | Sylveon + Garchomp (64% for them) |
| Basculegion, Garchomp, Kingambit, Incineroar, Mega Floette Eternal, Sneasler | **Blaziken + Archaludon** | Sneasler, Incineroar | 71% | Garchomp + Sneasler (52% for them) |
| Incineroar, Garchomp, Mega Charizard Y, Whimsicott, Kingambit, Sinistcha | **Sneasler + Archaludon** | Blaziken, Incineroar | 75% | Incineroar + Charizard (50% for them) |
| Excadrill, Milotic, Gholdengo, Mega Staraptor, Sinistcha, Incineroar | **Rotom-W + Kingambit** | Blaziken, Sneasler | 75% | Gholdengo + Staraptor (58% for them) |
| Mega Staraptor, Sinistcha, Kingambit, Sneasler, Mega Delphox, Mega Blastoise | **Incineroar + Kingambit** | Blaziken, Sneasler | 76% | Staraptor + Sneasler (44% for them) |
| Mega Staraptor, Sylveon, Mega Charizard Y, Kingambit, Mega Floette Eternal, Farigiraf | **Incineroar + Archaludon** | Blaziken, Kingambit | 78% | Sylveon + Farigiraf (53% for them) |
| Mega Golisopod, Indeedee-F, Primarina, Kingambit, Farigiraf, Araquanid | **Sneasler + Incineroar** | Blaziken, Kingambit | 78% | Indeedee-F + Kingambit (32% for them) |
| Mega Gengar, Incineroar, Kingambit, Garchomp, Whimsicott, Sylveon | **Blaziken + Rotom-W** | Sneasler, Kingambit | 79% | Garchomp + Sylveon (41% for them) |
| Pelipper, Mega Swampert, Basculegion, Archaludon, Kingambit, Incineroar | **Archaludon + Kingambit** | Blaziken, Rotom-W | 79% | Swampert + Incineroar (40% for them) |
| Whimsicott, Mega Staraptor, Garchomp, Basculegion, Kingambit, Sneasler | **Sneasler + Rotom-W** | Blaziken, Archaludon | 80% | Staraptor + Garchomp (69% for them) |
| Ninetales-Alola, Mega Froslass, Garchomp, Kingambit, Incineroar, Archaludon | **Sneasler + Incineroar** | Blaziken, Archaludon | 81% | Garchomp + Incineroar (43% for them) |
| Mega Golisopod, Farigiraf, Sinistcha, Tyranitar, Primarina, Azumarill | **Blaziken + Sneasler** | Rotom-W, Archaludon | 88% | Farigiraf + Azumarill (15% for them) |
| Mega Tyranitar, Sinistcha, Gholdengo, Kingambit, Sneasler, Basculegion | **Blaziken + Rotom-W** | Sneasler, Kingambit | 89% | Gholdengo + Sneasler (43% for them) |
| Mega Floette Eternal, Whimsicott, Sneasler, Mega Charizard Y, Mega Delphox, Kingambit | **Sneasler + Incineroar** | Blaziken, Rotom-W | 89% | Floette-Eternal + Sneasler (36% for them) |
| Farigiraf, Sinistcha, Torkoal, Kingambit, Mega Mawile, Incineroar | **Blaziken + Rotom-W** | Incineroar, Archaludon | 90% | Farigiraf + Torkoal (49% for them) |
| Mega Salamence, Mega Raichu Y, Gholdengo, Rillaboom, Sneasler, Sylveon | **Incineroar + Kingambit** | Blaziken, Archaludon | 90% | Raichu + Rillaboom (49% for them) |
| Politoed, Mega Swampert, Sinistcha, Mega Charizard Y, Sneasler, Incineroar | **Sneasler + Archaludon** | Blaziken, Incineroar | 92% | Charizard + Incineroar (48% for them) |
| Mega Salamence, Rillaboom, Sneasler, Sylveon, Kingambit, Mega Raichu Y | **Incineroar + Kingambit** | Blaziken, Archaludon | 94% | Rillaboom + Raichu (58% for them) |
| Mega Salamence, Sylveon, Kingambit, Basculegion, Whimsicott, Pawmot | **Incineroar + Kingambit** | Blaziken, Archaludon | 99% | Sylveon + Pawmot (34% for them) |

**Reading it**

- **Blaziken made the four against all 19 teams**, but it starts in the back in 13 of them. The lab's favorite plan is to open with Fake Out, Intimidate or Kingambit, then bring Blaziken in to clean up once the Fake Outs and Intimidates are spent. That's your "remove the threats for the rest" idea, from the other direction.
- **Incineroar + Kingambit** is the lead into Mega Salamence and Mega Staraptor teams: Intimidate first, Sucker Punch and Kowtow Cleave behind it.
- **Sneasler + Incineroar**, double Fake Out, is the lead into snow, Mega Floette and Indeedee-F Trick Room teams.
- **Blaziken + Rotom-Wash** is the lead into Garchomp and Sylveon teams. Rotom-Wash ignores Earthquake while Blaziken boosts.
- **The hardest team** is Mega Raichu Y, Farigiraf, Basculegion, Sylveon, Garchomp and Incineroar (60%). It has two Psychic- and Ground-type threats to your fast attackers plus Intimidate and Fake Out. Keep Kingambit and Archaludon for Farigiraf and Sylveon.

<details><summary>The same guide for the Indeedee-F version</summary>

| Their six | Lead | Back | Win rate | Their best lead against you |
|---|---|---|---|---|
| Mega Raichu Y, Farigiraf, Basculegion, Sylveon, Garchomp, Incineroar | **Blaziken + Rotom-W** | Incineroar, Archaludon | 35% | Sylveon + Garchomp (76% for them) |
| Excadrill, Milotic, Gholdengo, Mega Staraptor, Sinistcha, Incineroar | **Indeedee-F + Archaludon** | Rotom-W, Incineroar | 59% | Staraptor + Incineroar (59% for them) |
| Mega Salamence, Mega Raichu Y, Gholdengo, Rillaboom, Sneasler, Sylveon | **Incineroar + Archaludon** | Blaziken, Sneasler | 64% | Salamence + Sylveon (82% for them) |
| Mega Gengar, Incineroar, Kingambit, Garchomp, Whimsicott, Sylveon | **Sneasler + Incineroar** | Blaziken, Archaludon | 64% | Garchomp + Sylveon (73% for them) |
| Ninetales-Alola, Mega Froslass, Garchomp, Kingambit, Incineroar, Archaludon | **Indeedee-F + Rotom-W** | Blaziken, Archaludon | 65% | Froslass + Garchomp (69% for them) |
| Mega Salamence, Rillaboom, Sneasler, Sylveon, Kingambit, Mega Raichu Y | **Incineroar + Archaludon** | Blaziken, Sneasler | 66% | Salamence + Sylveon (69% for them) |
| Farigiraf, Sinistcha, Torkoal, Kingambit, Mega Mawile, Incineroar | **Blaziken + Archaludon** | Indeedee-F, Incineroar | 70% | Torkoal + Mawile (70% for them) |
| Incineroar, Garchomp, Mega Charizard Y, Whimsicott, Kingambit, Sinistcha | **Indeedee-F + Rotom-W** | Blaziken, Archaludon | 70% | Garchomp + Charizard (62% for them) |
| Basculegion, Garchomp, Kingambit, Incineroar, Mega Floette Eternal, Sneasler | **Sneasler + Incineroar** | Blaziken, Archaludon | 72% | Garchomp + Floette-Eternal (74% for them) |
| Mega Floette Eternal, Whimsicott, Sneasler, Mega Charizard Y, Mega Delphox, Kingambit | **Blaziken + Sneasler** | Rotom-W, Archaludon | 76% | Whimsicott + Sneasler (57% for them) |
| Whimsicott, Mega Staraptor, Garchomp, Basculegion, Kingambit, Sneasler | **Blaziken + Rotom-W** | Incineroar, Archaludon | 78% | Staraptor + Garchomp (78% for them) |
| Mega Staraptor, Sylveon, Mega Charizard Y, Kingambit, Mega Floette Eternal, Farigiraf | **Incineroar + Archaludon** | Blaziken, Sneasler | 80% | Sylveon + Floette-Eternal (65% for them) |
| Mega Staraptor, Sinistcha, Kingambit, Sneasler, Mega Delphox, Mega Blastoise | **Sneasler + Incineroar** | Blaziken, Archaludon | 85% | Staraptor + Sneasler (57% for them) |
| Pelipper, Mega Swampert, Basculegion, Archaludon, Kingambit, Incineroar | **Incineroar + Archaludon** | Blaziken, Rotom-W | 86% | Archaludon + Incineroar (51% for them) |
| Mega Golisopod, Farigiraf, Sinistcha, Tyranitar, Primarina, Azumarill | **Rotom-W + Archaludon** | Blaziken, Indeedee-F | 88% | Sinistcha + Tyranitar (36% for them) |
| Politoed, Mega Swampert, Sinistcha, Mega Charizard Y, Sneasler, Incineroar | **Blaziken + Incineroar** | Rotom-W, Archaludon | 89% | Swampert + Sneasler (42% for them) |
| Mega Tyranitar, Sinistcha, Gholdengo, Kingambit, Sneasler, Basculegion | **Blaziken + Incineroar** | Sneasler, Archaludon | 91% | Sinistcha + Sneasler (49% for them) |
| Mega Golisopod, Indeedee-F, Primarina, Kingambit, Farigiraf, Araquanid | **Rotom-W + Archaludon** | Blaziken, Indeedee-F | 92% | Indeedee-F + Kingambit (44% for them) |
| Mega Salamence, Sylveon, Kingambit, Basculegion, Whimsicott, Pawmot | **Incineroar + Archaludon** | Blaziken, Rotom-W | 94% | Salamence + Sylveon (64% for them) |

</details>

## 6 · Threats

Your best two hits on each of the 22 most-used ladder sets, and its best hit on your six. Weather is included where the set brings it; Sneasler is shown before its Herb pops.

| Threat (usage) | Our best hits on it | Its best hit on us |
|---|---|---|
| Kingambit (48%) | Blaziken Flare Blitz 108-128% KO; Sneasler Close Combat 94-111% (62% KO) | Iron Head on Sneasler 74-88%; Kowtow Cleave on Rotom-W 48-57% |
| Incineroar (35%) | Blaziken Close Combat 110-131% KO; Sneasler Close Combat 93-111% (62% KO) | Flare Blitz on Sneasler 73-87%; Flare Blitz on Kingambit 64-75% |
| Garchomp (34%) | Blaziken Close Combat 74-88%; Archaludon Dragon Pulse 72-88% | Earthquake on Sneasler 159-188%; Earthquake on Blaziken 126-151% |
| Basculegion (33%) | Kingambit Kowtow Cleave 119-140% KO; Archaludon Electro Shot (charged) 115-135% KO | Wave Crash on Blaziken 188-224%; Wave Crash on Sneasler 118-140%; Wave Crash on Incineroar 103-123% |
| Sneasler (31%) | Blaziken Flare Blitz 125-148%; Kingambit Iron Head 74-88% | Close Combat on Incineroar 86-102%; Close Combat on Kingambit 85-101% |
| Mega Charizard Y (29%) [sun] | Blaziken Rock Slide 106-125% KO; Archaludon Electro Shot (charged) 85-102% (12% KO) | Weather Ball on Kingambit 180-213%; Weather Ball on Sneasler 126-149%; Solar Beam on Rotom-W 101-120% |
| Sinistcha (25%) | Blaziken Flare Blitz 115-136% KO; Incineroar Flare Blitz 67-81% | Matcha Gotcha on Rotom-W 46-55%; Matcha Gotcha on Sneasler 15-18% |
| Whimsicott (25%) | Sneasler Dire Claw 254-301%; Blaziken Flare Blitz 220-260% | Moonblast on Sneasler 44-52%; Moonblast on Blaziken 44-52% |
| Sylveon (19%) | Sneasler Dire Claw 88-104% (25% KO); Kingambit Iron Head 88-105% (31% KO) | Hyper Beam on Sneasler 122-144%; Hyper Beam on Blaziken 122-144% |
| Mega Floette Eternal (19%) | Kingambit Iron Head 115-136% KO; Sneasler Dire Claw 111-132% KO | Light of Ruin on Sneasler 104-123%; Light of Ruin on Blaziken 104-123% |
| Farigiraf (18%) | Kingambit Kowtow Cleave 80-95%; Blaziken Flare Blitz 63-75% | Psychic on Sneasler 171-201% |
| Mega Staraptor (16%) | Archaludon Electro Shot (charged) 100-118% (94% KO); Rotom-W Thunderbolt 76-90% | Brave Bird on Sneasler 173-206%; Brave Bird on Blaziken 139-166% |
| Mega Delphox (12%) | Kingambit Kowtow Cleave 109-128% KO; Rotom-W Hydro Pump 84-99% | Psychic on Sneasler 232-275%; Psychic on Blaziken 116-138% |
| Mega Raichu Y (11%) | Blaziken Flare Blitz 110-130% KO; Sneasler Close Combat 94-111% (62% KO) | Zap Cannon on Sneasler 78-92%; Zap Cannon on Blaziken 78-92% |
| Mega Blastoise (10%) | Archaludon Electro Shot (charged) 101-120% KO; Rotom-W Thunderbolt 78-94% | Water Spout on Blaziken 166-196%; Water Spout on Incineroar 105-125% |
| Archaludon (10%) | Blaziken Close Combat 98-116% (88% KO); Sneasler Close Combat 83-98% | Electro Shot on Sneasler 46-54%; Electro Shot on Blaziken 46-54% |
| Venusaur (10%) [sun] | Blaziken Flare Blitz 292-345% KO; Incineroar Flare Blitz 173-206% KO | Leaf Storm on Rotom-W 154-180% |
| Pelipper (8%) [rain] | Archaludon Electro Shot (charged) 347-412% KO; Rotom-W Thunderbolt 266-315% KO | Weather Ball on Blaziken 160-188%; Hurricane on Sneasler 118-139%; Weather Ball on Incineroar 102-122% |
| Mega Aerodactyl (8%) | Archaludon Electro Shot (charged) 109-129% KO; Kingambit Iron Head 103-123% KO | Dual Wingbeat on Sneasler 82-97%; Dual Wingbeat on Blaziken 65-78% |
| Mega Froslass (7%) [snow] | Blaziken Flare Blitz 149-176% KO; Kingambit Kowtow Cleave 93-111% (56% KO) | Blizzard on Sneasler 59-69%; Shadow Ball on Blaziken 57-68% |
| Mega Swampert (7%) [rain] | Blaziken Close Combat 68-81%; Rotom-W Hydro Pump 65-77% | Wave Crash on Blaziken 288-340%; Wave Crash on Sneasler 180-212%; Wave Crash on Incineroar 155-184% |
| Gholdengo (7%) | Blaziken Flare Blitz 166-198% KO; Kingambit Kowtow Cleave 104-124% KO | Make It Rain on Sneasler 77-92%; Shadow Ball on Blaziken 69-83% |

## 7 · How the team was chosen

**Partners.** Ten trios were tested with your Blaziken, Indeedee-F and Sneasler core, against the 19-team test set:

| Last three with Blaziken, Indeedee-F, Sneasler | Lab, best four | Fresh games |
|---|---|---|
| **Rotom-Wash, Incineroar, Archaludon** | 90% | **73%** |
| Rotom-Wash, Incineroar, Kingambit | 89% | 71% |
| Rotom-Wash, Kingambit, Basculegion | 88% | 68% |
| Rotom-Wash, Gholdengo, Kingambit | 86% | 68% |
| Rotom-Wash, Gholdengo, Incineroar | 85% | |
| Rotom-Wash, Incineroar, Garchomp | 82% | |
| Rotom-Wash, Incineroar, Primarina | 79% | |
| Rotom-Wash, Incineroar, Corviknight | 79% | |
| Rotom-Wash, Incineroar, Hydreigon | 76% | |
| Rotom-Wash, Incineroar, Whimsicott | 74% | |
| *A strong standard ladder team, for scale* | *93%* | *72%* |

The lab number is the best four's record while the lab was still choosing it, which flatters every team the same way. The fresh-game number replays that four on new seeds.

**Variants of the final six:**

| Six | Fresh games |
|---|---|
| **Kingambit version** (Kingambit over Indeedee-F, White Herb Sneasler with Fake Out) | **83%** (deeper run: **82%**) |
| Terrain version (your idea, with Rotom-Wash, Incineroar, Archaludon) | 71% (deeper run: 75%) |
| Terrain version, Kingambit over Rotom-Wash | 75% |
| Terrain version, Trick Room over Helping Hand on Indeedee-F | 73% |
| Terrain version, Kingambit over Archaludon | 72% |
| Terrain version, Kingambit over Incineroar | 71% |
| Terrain version, Swords Dance over Rock Slide on Blaziken | 70% |

Everything within about three points of another is a tie at this sample size. The same six scored 71% and 73% in two runs of the quick test. The Kingambit version's lead is well outside that.

**Who pulls weight** in the recommended six, from the lab's first round, where every four played equally often:

| Pokémon | In the chosen four | Win rate brought | Win rate benched | KOs per game |
|---|---|---|---|---|
| Archaludon | 13 of 19 | 65% | 62% | 1.22 |
| Blaziken | 19 of 19 | 65% | 62% | 0.83 |
| Kingambit | 11 of 19 | 64% | 64% | 0.92 |
| Sneasler | 12 of 19 | 64% | 64% | 0.62 |
| Rotom-Wash | 9 of 19 | 64% | 65% | 0.68 |
| Incineroar | 12 of 19 | 62% | 68% | 0.46 |

## 8 · Wolfe playbook check

The Team Builder's playbook check, on the Kingambit version: **14 pass, 7 warn, 2 fail**. The terrain version gets 13 pass, 6 warn, 2 fail.

| Result | Check | Verdict |
|---|---|---|
| ✗ fail | No speed-control plan | **A blind spot in the check, not the team.** It doesn't count Speed Boost or Unburden yet. Your speed control is Speed Boost, Unburden and two Fake Outs |
| ✗ fail | Stacked weaknesses: five weak to Ground, three to Fighting (Incineroar, Archaludon, Kingambit) | **Real.** Garchomp and Close Combat users are the matchups to respect. Rotom-Wash is immune to Ground, and Archaludon takes Earthquake at 61-73%. In testing, the six Garchomp teams still went 60-81% |
| ! warn | No Fairy resistance | Real, but your Fairy answers hit hard: Kingambit's Iron Head and Sneasler's Dire Claw both one-shot Mega Floette |
| ! warn | Rotom-Wash (161) and Archaludon (146) below the 165 attacking-stat floor | They are the glue, not the damage. Electro Shot gets +1 Sp. Atk on its charge turn |
| ! warn | Best STAB only 85 BP on Archaludon (Dragon Pulse) and Kingambit (Kowtow Cleave) | Electro Shot at 130 BP does Archaludon's work. Kowtow Cleave never misses |
| ! warn | Fewer than two resistances to Garchomp's, Sneasler's and Whimsicott's attacking types | Covered by speed and Intimidate rather than resistances |
| ! warn | 0 offensive items | The Mega Stone and utility items take the budget. That's normal for a Mega team |

## Method and caveats

- **Damage** comes from the toolkit's Champions calc (SP spreads, Level 50) against the 2026-08 M-B ladder sets (1760+, 1.45 million battles). M-C's own usage stats aren't out yet, so M-C newcomers such as Rillaboom, Mega Salamence and Indeedee enter only through the five playtest teams in `teams/`.
- **Bot testing** used the sidecar's Pokémon Showdown engine with the toolkit's bot on both sides. The 19-team test set: 9 generated from ladder usage and teammate data, 5 hand-built archetypes (rain, hard Trick Room, snow, Tailwind, Mega Gengar), and the 5 M-C playtest teams. For each team the lab searched every lead and four for your side. The chosen four then replayed fresh-seed games against the opponent's likely picks, so the quoted win rates aren't inflated by picking the luckiest four.
- **Bot play is not human play.** Treat the numbers as evidence about matchups, not predictions. Opponents pick fours at random three times in four, which is kinder than a real player, so absolute win rates run high; the comparisons between teams are the useful part. The bot doesn't plan across turns and doesn't yet model Unburden's doubled Speed, which undersells Sneasler, and it may under-use Follow Me, which undersells Indeedee-F.
