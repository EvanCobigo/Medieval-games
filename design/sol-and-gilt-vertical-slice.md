# Sol and Gilt: Vertical Slice

All numbers are starting values for tuning. **[P]** marks a proposal where the world isn't defined yet.

## 1. Overview and pitch

An economy-first RTS in a feudal world without electricity, where magic does the work of machines. Lens gardens catch sunlight, the noctum mint binds it into sol, and sol fires your knights' ceramic armor and keeps golems and runes working. Gilt pays your people. Knights fight as real knights did: they hold land for service or take wages, and yield for ransom. Every battle is over the economy: a burned fief, a starved mint, a knight sent back out in cracked armor because the sol ran short. Win by taking the rival castle, or by being richer at the audit.

## 2. Core loop

1. Peasants tend lens gardens, and each garden's light flows to the nearest mint within reach.
2. The mint binds light into sol, or casts it into mason golems.
3. Sol fires and refires knights' ceramic armor and keeps masons awake and runes burning. Stored sol dims, so you sell the surplus at the night market for gilt or lock it into golem bodies.
4. Gilt buys buildings and arms and pays your knights.
5. Gardens also hold your knights. Grant one to a knight as a fief and that knight costs no wages, but the garden makes a third less light.
6. Fights follow the economy:
   - Raid a fief and its knight loses their living.
   - Capture a knight and their ransom pays for your next one.
   - Crack a knight's armor and its owner pays sol to refire it.

## 3. Economy: sol and gilt

There are two pooled resources, run as streams the way Beyond All Reason runs them. Income and spending are per second, building drains both at build-power rate, and a shortfall slows everything proportionally.

**Two kinds of upkeep.** Gilt pays for people (wages). Sol pays for things (firing ceramic, golem words, runes). A knight costs both: gilt to arm and pay them, and sol to fire and refire their armor.

**Sol (energy, volatile)**
- **Income:** comes only from mints, at 1 light → 1 sol, up to 4 light/s per mint. Gardens make light by site: 1.2/s on a hillside, 0.8/s when sheltered, 2.0/s on the High Noon hill.
  - **[P]** A garden feeds the nearest mint within 20, and light is never stored. Whatever a mint can't take is lost, so gardens and mints are placed as pairs.
- **Spending:** firing knights' armor and swords, refiring cracked armor, golem words, rune enchanting and burn, and part of every building's cost.
- **Storage:** castle 300, mint 200, each sol vault +500.
  - **[P]** Stored sol dims at 0.1%/s, about 6% a minute.
  - A destroyed vault bursts for 1 damage per 2 sol it held, in a radius of 6, so clustered vaults set each other off.
- **Golems as savings [P]:** sol cast into a golem never dims.
  - Unmaking your own golem at a mint returns 70% of its light as sol.
  - A destroyed golem drops 50% of its light as shards, which either side's masons can reclaim.

**Gilt (stable)**
- **Income:** castle tithe of 1.5/s, selling sol, ransoms, and the gilded blades of prisoners.
- **Spending:** buildings, arming knights, wages, buying sol, decrees and ransoms.
- **Storage:** 2,000 at the castle. Gilt never decays.

**The exchange rate [P]**
- Sol and gilt trade at the neutral night market in the market town, instantly, at the rate R (gilt per sol). R is pegged at 1.0.
- Every 100 sol sold by either house lowers R by 0.04, and every 100 bought raises it by 0.04. R drifts back toward the peg by 0.01 every 10 s.
- Buying costs R × 1.25: the merchants' cut.
- **The lever:** the counting house in the market town is a capture point. Its holder pays no merchants' cut and can send decrees to raise or lower the peg by 0.2.
  - A decree costs 100 gilt and can be sent once every 180 s. The peg stays between 0.4 and 2.0.
  - Decrees travel by bird, so they arrive about 20 s later and can be intercepted.
  - Raise the peg when the rival has to buy sol to refire their armor. Lower it when they are selling sol to pay wages.

**Start:** 600 sol, 800 gilt, the castle, the wizard's tower, 2 hillside gardens, 1 mint, 2 mason golems, 2 birds and the lord.

## 4. Units and buildings

| Building | Where | Cost (gilt / sol) | Role |
|---|---|---|---|
| Castle | Home, pre-placed | none | The lord's seat. 1.5 gilt/s tithe. Arms knights (60 s each), refires armor, holds prisoners. Gate 4,000 HP |
| Wizard's tower | Castle grounds, pre-placed | none | Renews words and runes within 10, automatically |
| Lens garden | Lens sites | 150 / 60 | Extractor. Can be granted to a knight as a fief |
| Noctum mint | Mint sites | 400 / 150 | Factory: takes light from gardens within 20, then either mints sol or casts mason golems **[P]**, never both at once. Knights can refire armor here **[P]** |
| Sol vault | Anywhere | 100 / 0 | +500 sol storage; bursts when destroyed |
| Counting house | Market town, neutral | Capture: hold it 45 s with no rival knights near | The charter: decrees, no merchants' cut |

**The slice has one fighting unit: the knight.** Every battle is knights against knights. Mason golems build and messenger birds carry letters; neither fights.

### The knight [P]

Modeled on real medieval practice: fief service and paid contracts, armored foot combat, and ransom instead of killing. Every knight is the same: on foot, in ceramic armor, with a ceramic sword.

| | Value |
|---|---|
| Cost | 150 gilt (the smith and squire) + 80 sol (firing the ceramic). 60 s to arm at the castle |
| Upkeep | A fief (a third of one garden's light) or wages of 0.5 gilt/s |
| Body | 300 HP |
| Ceramic armor | 300 points |
| Ceramic sword | A blow of 30 every 1.5 s (20 per second) |
| Speed | Castle to the market town in about 90 s |
| Height | About 5 ft (1.52 m) |

- **Raising a knight:** arm them at the castle, then pay for them one of two ways:
  - **A fief:** grant one of your lens gardens. There are no wages, but the knight keeps a third of that garden's light as their living, and each garden supports one knight. If the garden is destroyed, the knight leaves your service after 120 s, unless you grant another fief or start paying wages.
  - **Wages (a paid contract):** 0.5 gilt/s, with no land needed and no limit on numbers.
- **One knight against another:** in melee, each knight locks onto one foe. Two fresh knights of equal standing take about 30 s to settle it. A second knight on the same foe adds 25% to their blows, so two on one ends it in about 13 s.
- **Ceramic cracks; it doesn't dent:** blows land on the armor first, and every blow it stops cracks it. At 0 it shatters and falls away, and from then on every blow lands on the body. The plates visibly crack, then drop.
- **Armor doesn't mend in the field:** a knight at the castle or at one of your mints is refired at 5 points/s for 0.2 sol a point, so a full refire takes 60 s and 60 sol. The body heals there too, for free, at 5 HP/s. Battles become rotations: pull cracked knights back, send fresh ones at bare ones. Every crack is a sol bill.
- **Yield and ransom:** a knight at 0 HP yields instead of dying.
  - An enemy knight standing within 3 for 5 s takes the yielded knight prisoner.
  - If nobody takes them, the knight walks home and can be rearmed for half the cost (75 gilt + 40 sol).
  - Prisoners stay in the captor's castle until their owner pays 200 gilt, and that gilt goes to the captor.
- **The lord** is one of your knights, with the same armor and sword and a golden blade that does nothing in a fight. A captured lord costs 600 gilt to ransom, and until it is paid the house can't send decrees.
- **Knights don't flee.** A knight fights until they yield or you order them back.
- **What decides a fight when every knight is the same:**
  - numbers: the +25% for a second knight on one foe
  - fresh armor against cracked
  - runes: Keen (+40% sword damage) and Swift (+30% speed)
  - ground: the bridge holds 3 knights abreast, and the ford halves speed

### The knight's look [P]

The knight follows the reference images supplied for it: layered fantasy plate, with a plumed close helm, translated into ceramic. A 3D sketch you can turn and switch between states is at `prototypes/knight-viewer/index.html` (open it in a browser; it loads three.js from a CDN).

- **Height:** about 5 ft (1.52 m), with ordinary human proportions, only smaller.
- **Built in fired lames:** ceramic can't be hinged or beaten thin, so the armor is overlapping plates:
  - a close helm with a grille visor, a comb and a pointed prow
  - three-step pauldrons with upswept points
  - a raised chest plate over banded belly plates
  - pointed couters and knee plates, fluted greaves, pointed sabatons and flared gauntlet cuffs
  - every edge rimmed in lustre glaze
- **Painted, not engraved:** the flowing swirls on the plates are painted under the glaze, like a lord's tableware.
- **Tied, strapped and belted:** the plates are laced and strapped over a quilted gambeson, and the joints stay cloth. A belt with pouches sits at the waist and a baldric crosses the chest.
- **House colors:**
  - **Aurel:** ivory porcelain, gold lustre, madder-red cloth and plume, and a gold sun.
  - **Vesper:** dusk-blue glaze, platinum lustre, periwinkle cloth and plume, and a silver evening star.
  - The cloth is a split, pleated skirt, a front tabard with a dagged hem that bears the emblem, a collar and arm bands. The emblem is also in roundels on both shoulders and both sides of the helm. The plume is dyed horsehair.
- **Sword:** a white ceramic longsword with a fuller, swept quillons, a wrapped grip and a ring pommel in lustre. A gilded sword is gold leaf; the lord's is solid gold, and the lord's helm wears a crown.
- **Armor state reads at RTS distance:**
  - intact plates are glossy and catch the sun
  - cracked (150 points or less): the glaze dulls and dark cracks run through it
  - shattered (0): the plates and plume fall away, leaving quilting and cloth, shards at the feet and a thinner outline
- **Runes glow sol-gold:** Keen runs down the fuller, and Swift rings the greaves.
- **Yield:** the knight kneels with the sword point in the earth and head bowed.

### Support units

| Unit | Cost and upkeep | Role |
|---|---|---|
| Mason golem | 100 light + 40 gilt, plus its word | Builds at 6/s, reclaims shards. Never fights; a knight can cut it down (300 HP) |
| Messenger bird | 20 gilt | Carries one letter. Can be caught near enemy castles and mints |

**Golem words [P].** Every golem (in this slice, only masons) runs on an animating word that lasts 300 s.
- Renewing a word costs 60 sol, plus 5% for every golem the house owns beyond 4: the wizards' volume pricing.
- Within a wizard's reach, renewal is automatic. Beyond it, the tower sends a word bird timed to arrive before the word expires, and a renewal sent by bird costs double: the hardship fee. One bird carries words for up to 12 golems.
- When a word lapses, the golem has 30 s of grace, then goes dormant: an inert statue still worth its light. The owner can wake it at the normal price.

**Runes** are rented upgrades. Each lasts 420 s and is renewed the same way as a word.

| Rune | Enchant (sol) | Burn | Effect |
|---|---|---|---|
| Keen | 30 | 0.3/s | +40% sword damage (a blow of 42) |
| Swift | 25 | 0.2/s | +30% speed |
| Lens | 60 | 0.5/s | +50% garden light |
| Seal | 50 | 0.5/s | Stops dimming in one vault |

When sol runs out, runes fail first, then words, then refiring. The player can change this order.

**Shields: shelved.** The ward rune blocks only ranged attacks (a ward stops what is thrown, never what is held), and nothing in this slice throws. It returns with crossbows.

**Weapons and armor** are plain ceramic. Gilding a blade costs 50 gilt and changes nothing in a fight, but whoever takes a gilded knight prisoner takes the 50 gilt. The lord's golden blade is status only.

## 5. Map and match structure

**Map: The Gilt March [P]** (a march is a borderland). Two players play a mirror match, House Aurel (west) against House Vesper (east) **[P]**, with identical rosters for the slice.

- **Each home:** the castle with its wizard's tower, 2 hillside lens sites (1.2), 2 sheltered sites inside the outer wall (0.8, safe) and 2 mint sites.
- **The center:**
  - The High Noon hill, with 4 lens sites at 2.0. Its gardens are too far from either home's mints, so the hill only pays if you also hold a mint beside it.
  - The market town, with the night market and the counting house.
  - 2 mint sites by the town.
- **A river** runs north to south through the middle. The bridge at the market town holds 3 knights abreast **[P]**, so a few can hold it against many. The ford to the south halves speed.
- **Size:** a knight walks from the castle to the market town in about 90 s (about 70 s with Swift).

**A match lasts at most 45 minutes:**
- **0–8 min: the economy.** Build a third garden, a vault and a second mint. Your first knight is armed around minute 4–5, and arming them means choosing between a fief and wages.
- **8–20 min: the center.** Take the High Noon hill, a mint by the town and the counting house. The first duels are fought.
- **20–38 min: the long war.** Raid fiefs, rotate cracked knights home to refire, take prisoners and ransoms, and send decrees.
- **38–45 min:** besiege the castle, or play for the audit.

## 6. Communication and logistics: birds

- **Orders are instant everywhere.** Commands to your knights have no delay.
- **Birds carry magic and politics, not orders:**
  - words for masons beyond a wizard's reach
  - rune renewals for knights beyond a wizard's reach
  - decrees
- **Light needs no carrying.** It flows from each garden to the nearest mint within 20, so the logistics decision is where you build.
- **Travel:** a bird crosses the map in about 40 s and reaches the market town from a castle in about 20 s. Each house can have at most 12 birds.
- **Interception [P]:** a castle or mint catches enemy birds that fly within 12 of it.
  - A caught word letter means those golems lapse.
  - A caught rune renewal means those runes lapse.
  - A caught decree is read by the interceptor, and the peg doesn't move.
- **Defending your birds:** route them around enemy castles and mints, or hold the mint by the town, which opens the short route.
- **What a catch buys:** a raid deep in enemy land runs on rune birds. Cut them, and the raiders lose Keen and Swift far from home.

## 7. Win and loss conditions

- **Seizure:** break the rival castle's gate (4,000 HP; knights batter it at a quarter of their sword damage, so ten knights take about 80 s), then hold its throne court with no enemy knights inside for 90 s.
- **Darkness:** a house loses if, for 120 s, it has no working mint and less than 50 sol. Its golems can no longer be kept awake and its armor can't be refired.
- **Audit at 45:00:** the house with the higher ledger wins. The ledger is gilt + (sol + light held in golem bodies) × R + ransoms owed to you. R is taken at that moment, so a decree that lands in the last minute can swing the result.
- **Lords are ransomed, not killed:** golems are destroyed; lords get an invoice.

## 8. Open questions for the designer

1. Gilt and sol: a floating market with a political peg (as proposed), a fixed rate set at the mint, or gilt as pure fiat money?
2. Should there be a day and night cycle, with gardens making light only by day and the mint and night market working only at night? It would give the match a rhythm and fit the names, but it adds a new system.
3. Who owns the wizards: each house (as proposed), or a neutral guild that sells to both houses at its own prices?
4. No quarter: may a side kill yielded knights instead of ransoming them? If so, what should it cost?
5. Should knights ride later? The golem destrier and the charge are shelved. Bringing them back returns golem upkeep to the army, and the charge is the hardest thing in the game to tune.
6. Should knights who go unpaid, or who lose their fief, be able to change sides, as real knights sometimes did?
7. Should ceramic swords chip or snap against armor, or stay simple?
8. Which comes back first after knights: crossbows (bringing back wards) or destriers?
9. The slice uses mirror houses. Should later houses have different rosters?
10. Should knights carry a shield, as one of the reference images does? The slice knight fights with the sword alone, and a shield would need its own blocking rule.

## 9. Risks and scope concerns

- **One unit type:** fights may come down to whoever has more knights. The levers against that are the +25% for focusing one foe, the bridge, Keen and Swift, and rotating cracked knights home. If playtests show the bigger blob always wins, tune those first.
- **Armor state must read at a glance:** glossy, cracked or bare, from RTS distance.
- **Yield and ransom must read at a glance:** who has yielded, who can take them, and what is owed.
- **Fiefs tie the army to the gardens,** so a single raid can cripple income and army at once. That makes for good drama, but it can snowball. Tune the fief share in playtests.
- **Death spiral:** a sol shortfall stops refiring and runes, cracked knights lose fights, and lost fights lose more sol. Mitigation: knights need no sol to keep fighting, so a broke house still has its army, just a worn one.
- **Dead time:** a slow opening can turn into waiting. The first real decision (fief or wages) should still come by minute 4–5, and the first fight by minute 8–10.
- **Fewer playtests:** a 45-minute match means fewer test runs in a day. A game-speed setting lets playtests run faster without changing the design.
- **The decree lever** may turn out dominant or ignored. Only playtest numbers will tell.
- **An AI opponent** that runs this economy in real time is a project of its own. The slice should be two players on one machine, or one player against a scripted build order.
- **Content:** 6 buildings, 1 fighting unit, 2 support units, 4 runes and 1 map. If the slice runs late, cut in this order: the Seal rune, gilded blades, bird interception, golem shards.
- **Shelved, not deleted:** levies, crossbowmen, golem men-at-arms, the field wizard, the golem destrier and the charge, the ward rune and shields, rebinding golems, hunting birds.
- **Tone:** the satire lives in names, prices and tooltips (the merchants' cut, the hardship fee, volume pricing, the lord's invoice), never in rules the player has to decode.
