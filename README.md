# Rustfall

Co-op 3D wilderness survival + factory game that runs entirely in the browser. One standalone file: `rustfall.html`.
Strike out into the northern wilds and make them home: gather, automate, survive wolf/bear/raider nights, get better at what you do, raise a cabin, clear the Hollow, and power a radio mast to call in supply drops. Base camp can't be destroyed and the world never resets; there's no ending, just a homestead that keeps growing.
Third-person camera by default; press **V** for first person. Click the game to capture the mouse for looking around.

## Play
- **Host:** open `rustfall.html`, enter a name, click **Host new world**, share the 5-letter room code.
- **Friends:** open the same file (send it to them, or host it on GitHub Pages / itch.io / Netlify), type the code, **Join**.
- **Solo:** **Play solo (offline)**.
- **Phones and tablets:** touch controls switch on by themselves. Hold the phone sideways: drag the left side to walk, drag the right side to look, pinch to zoom; **✋ Act** (hold) gathers, attacks and places, **💪 Heavy** (hold) charges a heavy swing or picks up a building, plus **Roll**, **Use** and **Eat**. **☰** opens crafting, gear, skills, journal, the dog, chat and fullscreen. Panels fill the screen. Add `?touch` to the URL to try the touch layout on a desktop.

The host's browser runs the world and autosaves it to localStorage every 30 s (press **P** to save now).
Use *Export save file* in the lobby to back up or move a world. Keep the host's tab open; if the host leaves, the session ends.

Graphics use [three.js](https://threejs.org) and networking is peer-to-peer WebRTC via [PeerJS](https://peerjs.com); its free public server is only used to match players by room code. Both libraries load from a CDN, so an internet connection is needed even for solo play.
Very strict networks (some corporate/school/mobile) may fail to connect without a relay server.

## Skills: learn by doing (no classes)
There are no classes and no XP. Every skill runs from 0 to 100 and only rises when you **do the thing**: each meaningful action has a chance to give +1 point ("You have become better at Mining! (34)"). An action stops teaching you once your skill passes its difficulty. Stone stops teaching Mining at 20, so to keep improving you move on to coal, copper, iron, gold and quartz. Doing an action *well* teaches faster: mining crits, perfect fish, gourmet dishes, rare finds. Press **K** to see every skill and its perks.

- **Innate** (everyone, no limits). Each skill card in K shows what it gives you **right now**.
  - **Athletics** (from travel): +0.2% speed and +0.4 carry per point, less hunger.
  - **Toughness** (from being hurt by real threats, and from enduring the cold): +0.6 max health per point, and you recover health out of combat.
  - **Defense** (from being attacked): a chance to dodge (up to 10%), and your armor works better (up to +30%). At 75 a dodge staggers the attacker.
  - **Melee** (from axe hits on worthy foes): +0.6% damage and +0.3% swing speed per point.
  - **Marksmanship** (from rifle hits): damage and ammo saving.
- **Trades** (anyone can master all of them): Mining, Salvage, Scavenging, Cooking, Fishing, Crafting, Tinkering (repairs). Engineering is listed as *coming soon*.
- **Disciplines** (combat powers, restricted so nobody becomes godlike): Elementalism, Huntcraft, Guardianship, Machinist, Mending. The restrictions:
  - You can follow at most **2** disciplines. You learn or forget one while resting at a lit campfire, and learning costs materials (an Elemental Shard for Elementalism, hides and bone for Huntcraft, and so on).
  - All disciplines share a **150-point cap**: one master at 100 plus one at 50, or two at 75. Only a master (100) gets the Mastery ability, so you can have at most one.
  - There are **4 ability slots** (Z, X, G, plus B for a Mastery ability), and you can't change them during a fight.
  - At the cap, set a discipline to **fade** and it gives up points as the other grows.
  - Disciplines only grow when their abilities matter: hitting real threats, healing hurt friends, repairing damaged buildings.
  - You pick a free starting discipline in the lobby (Elementalism by default), or None.
- **Magic is special.** Elementalism and Mending can't be learned at a fire. They come from a worn item: the **Elemental Focus** and the **Verdant Charm** (both research-locked recipes). Wear one to attune, and its powers grow as you use them. Take it off and the magic goes quiet (your elemental fades) until you put it back on. If you start as an Elementalist, you're given a Focus.
- Elementalism unlocks Earth and Water first, Fire and Air at 20, and the Storm Spirit at 70. **T** commands your elemental.

## Gathering trades
Every trade works without a minigame. The minigames are optional and give a bonus.

- **Mining:** hold to mine. *Optional:* a gold glint appears on the crosshair ring once per strike. Release and click on it for a **critical hit**, and chain crits on the same rock into a **vein streak**: every 3 in a row adds ore and improves geode odds, and streaks teach faster. From 50 skill, strikes can open a **rich vein**. Gold needs an Iron Pickaxe and quartz needs a Steel Pickaxe, worn in the tool slot.
- **Salvage:** *hold* on a wreck for a **quick search**. It's safe, finds about half the parts, rarely the rare ones, and promised Radio Parts still turn up. Press **E** for a **careful search**: the push-your-luck pile with a bigger haul and rare parts, where each pull strains the wreck and you can brace it with wood. Radio Parts (4 for the Radio Mast) come from the cockpit and the old bush planes.
- **Scavenging:**
  - **Foraging:** berries, mushrooms and herbs teach Scavenging, and higher skill gives double harvests.
  - **Rummage spots:** **brush piles**, **hollow logs**, **animal dens** and **old trapper's caches** (dens and caches are far from camp, and appear on the minimap at Scavenging 50 or with a Trapper's Compass).
  - **Searching:** *hold* to rummage quickly, or press **E** to **search carefully**. That's a 4×4 deduction grid: each dig turns over a spot, and an empty spot shows how many finds are next to it. Hazards (hornets, a wolverine, a rusted trap) end the search. More skill gives more digs, a rustle hinting at a rare find, and hazards that buzz.
- **Cooking:** build a **Campfire** (resting beside it heals you) and click it. Put up to 3 ingredients in the pan (4 at Cooking 30), then cook:
  - **Heat:** hold Space to stoke.
  - **Prompts:** press **F** to *Flip*, *Stir* and *Season*.
  - **Serve:** press Enter in the PERFECT zone.
  - **Results:** 11 recipes to discover. Gourmet (3-star) dishes give stronger "Well Fed" buffs. Bigger, fussier dishes cooked well teach the most.
- **Fishing:** craft a rod and click a lake. Wait out the nibbles, click on the real bite, then hold to keep the reel zone on the fish. Pike teach more than trout.
- **Crafting:** long recipes and workbench gear teach it. It makes crafting faster, and at 100 you sometimes get a double craft. **Crafting draws on nearby storage:** anything in base camp or a chest within 8 tiles counts as if it were in your pack.

## Gear & inventory
Press **I** for your character.

- **Slots:** 8 gear slots (head, body, hands, feet, back, tool, trinket, charm). Click or drag gear onto a slot to wear it, and click a worn item to take it off. Freshly crafted gear goes straight on if the slot is empty, and ▲ marks an upgrade.
- **Gear:**
  - Fur Trapper Hat and Headlamp (a light beam at night and a wider ore glint).
  - Leather Armor and Bush Pilot Jacket.
  - Work Gloves (faster gathering, half harm from scavenging hazards).
  - Hiking Boots.
  - Hide Rucksack and Frame Pack (carry more).
  - Iron and Steel Pickaxes.
  - Trapper's Compass (shows hidden spots), Elemental Focus and Hunter's Charm.
  - All of these are made at the **Workbench**.
- **Weight:** everything you carry has weight, and worn gear weighs nothing. Your capacity is 100, plus Athletics and backpacks. Go over it and you slow down, to as little as 40% speed.
- **Dropping:** right-click an item in the panel to drop the stack (Shift: drop one) into a **satchel** on the ground. Anyone can pick it up by holding click on it.
- **Hunting** gives meat, hides and bone, and rare **★ legendary** animals are tougher and better teachers.

## Companion dog
- From day 2, a **stray Beagle** turns up in the wild (listen for the whimpering toast; it's circled on the minimap). It's wary: walk up slowly and **click it with food** (meat, fish, jerky or a bone) **3 times** to befriend it. Each player can have one dog, and it's saved with your character.
- **Bond (0–100)** grows from doing things together: feeding (once a minute), petting (click it), travelling, its finds, and fighting beside you. **Dog Biscuits** (2 bone + 2 berries at a campfire) are its favourite treat.
- **What bond unlocks:**
  - 10: barks at threats.
  - 25: **N** sends it sniffing for the nearest hidden find (caches, dens, brush piles, geode pockets, wrecks), which gets marked on your map.
  - 40: fetches things for you.
  - 50: keeps you warm when you stand still.
  - 60: joins fights (bites, sometimes staggers).
  - 80: tracks legendary animals.
  - 100: once per night, drags you clear of a killing blow.
- **Shift+N** tells it to stay or come back. **U** opens the dog panel (rename it, treats, perks).
- A hurt dog limps home and recovers; it never dies. A hungry dog still follows you, but won't work until it's fed.
- Breeds are data (`src/defs_dog.js`). The Beagle is in; a **Golden Retriever** is defined and marked *planned*.

## Making your character yours
- **Titles:** earned from skill 75 in any trade or combat skill, and from deeds (Wolfbane: 100 wolves; Survivor and Night Warden; Legend Hunter; Stormwalker: 10 minutes out in snowstorms; Master Smith: a Masterwork; Inventor; Patron; Homesteader; Naturalist; Dog's Best Friend). Your chosen title shows over your name for everyone. Pick it in the character panel (**I**); see them all under **J → Titles**.
- **Skill marks:** at skill 50 your model shows it: a pick on your back (Mining), a lure in your hat (Fishing), a tool belt (Salvage), a satchel (Scavenging), an apron (Cooking), a hammer (Crafting), a bandolier (Marksmanship), a pauldron (Melee), a scarf (Athletics), bracers (Leatherworking), an orbiting ember (Elementalism) and, at Toughness 75, scars.
- **Gems & sockets:** cut gems at a workbench from geodes (Amber, Garnet, Onyx, Jade, Topaz, Storm Opal; Clear Quartz from quartz). **Fine and Superior gear has 1 socket, Masterwork 2.** Set a gem in the character panel while at a workbench (anywhere with Tinkering 50). Prying a gem out can crack it unless you have Tinkering 40. Gems come back out if the item is reworked into an upgrade.
- **Heirlooms:** gear grows stronger the more you wear it down and repair it: **Seasoned** (one lifetime of wear) +5% stats, **Veteran** (2.5) +10%, **Heirloom** (5) +16%. Charms and trinkets grow through fights. Heirloom gear shimmers.
- **Specialities:** at **75** each trade forks into one of two paths (Prospector or Gemcutter, Scrapper or Relic Hunter, Forager or Trapper, Camp Cook or Smokehouse, Netter or Treasure Diver, Artisan or Thrifty, Mechanic or Reforger, Master Tanner or Outfitter). Choose on the skill card (**K**). The first pick is free; switching later costs an Elemental Shard, at a campfire.
- **Leatherworking:** a new trade. Build a **Tanning Rack** (Survival), tan hide into leather there, and make the Leather Cap, Bracers, Moccasins, Hunter's Bandolier and Trapper's Coat. Hide and leather gear rolls quality from your Crafting or Leatherworking, whichever is higher. Wear **3 or 4 pieces of the Trapper's Kit** (hats, coats, gloves and boots made of hide) for warmth, speed and extra hides.
- **Your cabin:** one Log Cabin each (Survival). It is a shelter against any weather and keeps you warm, more so with an Iron Stove. Furniture within 4 tiles adds **comfort**: Bed +3, Stove +3, Rug +1, Trophy Shelf +1 (+1 per Superior or Masterwork piece you own), Trophy Mount +5 (made from a **Legendary Trophy** dropped by legendary animals). Rest inside for 6 s to become **Well Rested** for 4 minutes plus 25 s per point of comfort.
- **Commissions:** at the Notice Board (**J → Orders**), post an order for any gear at a minimum quality and put up payment from your bag. A friend crafts it and hands it in; they get the payment, the camp gets 10 renown, and gear made for someone who is offline waits until they log in. **Superior and Masterwork gear carries its maker's name.**
- **Combat:** **Space** is a dodge roll, with about 0.4 s where you can't be hurt, aimed by your movement keys (back-hop if none). Rolling through a hit teaches Defense, and at Defense 75 it staggers the attacker. **Hold the right mouse button on open ground** with the multitool out to charge a **heavy swing**: 1.9–2.8× damage in a wide arc, with knockback and a stun.

## Places worth the trip: expeditions, the Deep Hollow and bosses
Expedition sites show on the map once you get within 9 tiles. Each pays out a little extra loot to everyone nearby the first time it is cleared.
- **Raider Camp:** tents, crates and a palisade, guarded by raiders and **the Warlord** (boss). He lobs **firebombs**: a marked orange circle, then a patch of fire for a few seconds. The camp is rebuilt 20 minutes after you clear it, if nobody is watching.
- **Ranger Station:** a supply locker restocked by air every 8 minutes. Everyone gets their own share of each drop: medkits, ammo, rations, wire and sometimes a schematic.
- **Hot Springs:** stand in the pools to warm up (+22°), dry off and heal fast. Herbs and mushrooms grow around them.
- **The Sinkhole:** stand on the rope for 1½ s to climb down into **the Deep Hollow**, a walled cave valley in a corner of the map lit by torches. It has three rooms that wake when you walk in: the **Wolf Den** and the **Crystal Vein** (ore, crystal and caches along the walls, plus foes), then **Old Scar's Lair**. Each cleared room pays out ore, bone and hide. Rooms refill 15 minutes after everyone leaves. Climb the rope at the entry to get out.
- **Bosses:** **Old Scar** (a giant grizzly) slams the ground in a red circle and charges along a red line. The Warlord throws fire. **Red on the ground means get out, or dodge-roll through it (Space).** At 66% and 33% health they call for help. At 50% they **enrage** (faster, harder, shorter warnings). Boss health grows by 60% for each extra player nearby. Bosses stay home: run past their patch and they walk back and heal. A boss health bar shows while you're near one.
- **Boss loot:** everyone within 35 tiles gets their own share: a **Fine, Superior or Masterwork** gear piece (Superior and better carry the boss's name), 1–2 gems, a Legendary Trophy (Old Scar), steel and more. New titles: **Giant Slayer**, **Scarbane**, **Warlord's Bane** and **Veteran** (10 bosses).

## Blueprints & quality
- **Blueprints:** advanced gear (headlamp, compass, frame pack, steel pickaxe, jacket, the magic items and all tier-2 upgrades) starts **🔒 locked**. Click a locked recipe at a workbench to **research** it. It's a deduction puzzle: pick materials and amounts and test them. Each test uses up one of every material you try, and tells you ✔ right amount, ▲ more, ▼ less, ✖ not used, plus how many materials you're still missing. Crafting 25 reveals one material for free, Crafting 60 tells you whether you're a little or a lot off, and a **Schematic Scrap** (found in wrecks and caches) reveals one material. Fewer tries teach more Crafting.
- **Quality:** every piece of crafted gear rolls **Crude (×0.75) · Standard · Fine (×1.2) · Superior (×1.4) · Masterwork (×1.65)** stats. The roll depends on your Crafting skill against the recipe's difficulty. Tick **✨ Use fine materials** in the craft panel to spend one Elemental Shard, steel, quartz or crystal per gear item for a much better roll. Upgrading a Superior item gives a better upgrade. Quality shows as a coloured gem on the icon and a coloured name.

## Weather, temperature & seasons
- **Seasons follow the host's real date** (northern hemisphere): winter Dec–Feb, spring Mar–May, summer Jun–Aug, autumn Sep–Nov. Late in a season it's more extreme. The host's real clock matters too: real nights are a little colder.
  - **Winter:** cold, snowfall and blizzards, snow on the ground, little to forage, bigger wolf packs.
  - **Spring:** mild and rainy, lots of forage and animals.
  - **Summer:** warm, with thunderstorms and heatwaves.
  - **Autumn:** cooling, fog and rain, good foraging.
- **Weather fronts** roll in every 2½–4½ minutes, with a 30-second warning: clear, overcast, rain, thunderstorm, fog, snowfall, blizzard and heatwave. Snow and blizzards slow travel (Athletics 50 and trail boots help). Fog and storms shorten how far you can see. **Lightning** strikes in the open during storms: watch for the glow on the ground and get under a roof.
- **Body:** a **🌡 Warmth** bar follows the "feels like" temperature. Air temperature, the night, wind, being **wet** (rain soaks you; an Oilskin Poncho slows it) and your gear's **warmth** all count. Chilly makes you slower and hungrier. Freezing is worse, and frozen hurts. Heatwaves can overheat you if you're bundled up in the sun.
- **Shelter:** a lit **campfire** always warms you (within 4½ tiles). A **Lean-to Shelter** (wood and hide) is a roof: you stay dry, it's +7°, and lightning can't reach you. Base camp, trapper cabins and expedition sites count as shelter too. Cold-weather gear: **Fur Coat** (warmth 5), Fur Trapper Hat, Bush Pilot Jacket, gloves and boots.
- Hover the weather badge under the clock for the details.

## Develop
Edit files in `src/`, then run `python3 build.py` to regenerate `rustfall.html`.

| File | Contents |
|---|---|
| `src/defs.js` | All balance data: items, recipes, buildings, creatures, day length, objectives |
| `src/common.js` | Shared helpers, noise, world generation |
| `src/sim.js` | Authoritative simulation (host only): machines, belts, power, creatures, waves, wildlife, XP |
| `src/skills.js` | Skills (innate, trades, disciplines), discipline rules, abilities, elemental pet data |
| `src/defs_gear.js` | Gear slots and stats, new gear recipes, item weights, satchels |
| `src/defs_crafting.js` | Professions, ingredients, dishes, food buffs, gear, salvage loot, new resources and recipes |
| `src/sim_crafting.js` | Host logic: cooking, fishing, mining crits and pickaxe tiers, salvage piles, stations, gear and food stats, forage regrowth, wreck placement |
| `src/client_crafting.js` | Fishing minigame, mining glint and crit input, wreck and lake clicks |
| `src/fx_crafting.js` | Campfire and workbench models, wrecks, forage, bobber and line, pan, effects, new item icons |
| `src/ui_crafting.js` | Cooking panel and minigame, salvage panel, fishing reel, skills panel, Well Fed HUD |
| `src/sim_skills.js` | Skill-ups, derived stats, learning/forgetting/fading disciplines, ability slots, abilities, pet AI (host) |
| `src/sim_gather.js` | Combat skill-ups, mining streaks and rich veins, salvage quick search, scavenging spots and careful search (host) |
| `src/sim_gear.js` | Worn gear, gear stats, carry weight, dropped satchels (host) |
| `src/client_skills.js` | Ability slots input, pet mirroring, skill-up events |
| `src/client_gear.js` | Gear and carry state, I key |
| `src/fx_skills.js` | Pet models, cinematic summons, ability/pet effects, discipline outfits, legendary animals |
| `src/fx_gather.js` | Scavenging spot models, satchels, rich vein and rummage effects, gear icons |
| `src/ui_skills.js` | Starting-discipline picker, ability bar, skill-up feed, pet frame, Summoning Circle, cinematic overlay, damage numbers |
| `src/ui_gather.js` | Skills panel (K), careful-search grid, vein streak counter |
| `src/ui_gear.js` | Character panel (I), gear tooltips, overload warning, headlamp light |
| `src/defs_life.js` / `sim_life.js` / `client_life.js` / `fx_life.js` / `ui_life.js` | Camp renown and bounty board, journal (J), gear wear and repair, expeditions, night types, day events, quality and blueprint data |
| `src/skills_life.js` | Defense skill, Tinkering perks, action perks, magic flags, "right now" skill summaries |
| `src/sim_mastery.js` / `client_mastery.js` / `ui_mastery.js` | Stronger innate skills, Defense (dodge, armor), magic attunement, blueprint research, quality rolls; research panel and quality icons |
| `src/defs_weather.js` / `sim_weather.js` / `client_weather.js` / `fx_weather.js` / `ui_weather.js` | Seasons, weather fronts, temperature, warmth/wetness/heat, lightning, shelter; rain/snow/sky/season visuals; HUD |
| `src/touch.js` | Touch controls (joystick, look and pinch, action buttons, menu drawer), the small-screen HUD and full-screen panels |
| `src/defs_world.js` / `sim_world.js` / `client_world.js` / `fx_world.js` / `ui_world.js` | Raider Camp, Ranger Station, Hot Springs, the Sinkhole and the Deep Hollow dungeon, bosses (telegraphed slam, charge and firebombs, enrage, adds, leashing), personal boss loot, crafting from nearby storage |
| `src/fx_look.js` | Look pass: wind-swayed trees and grass, see-through foliage near the camera and around your character, distant mountains, drifting clouds, animated water, seasonal tree colours, walk cycle |
| `src/defs_char.js` / `skills_char.js` / `sim_char.js` / `client_char.js` / `fx_char.js` / `ui_char.js` | Character investment: titles & deeds, skill marks, gems & sockets, heirlooms, specialities, Leatherworking & the Trapper's Kit, cabin & comfort, commissions & maker's marks, dodge roll & heavy swing |
| `src/defs_dog.js` / `sim_dog.js` / `client_dog.js` / `fx_dog.js` / `ui_dog.js` | Companion dogs: breeds, bond perks, strays and befriending, follow/alert/sniff/fetch/fight AI; beagle model; dog panel (U) |
| `tools/playtest/` | Headless playtest bot (`python3 tools/playtest/run.py [--season winter] [--nowx]`) |
| `src/client.js` | Snapshot mirroring, interpolation, input, movement prediction |
| `src/render3d.js` | 3D world (three.js): terrain, models, day/night lighting, effects, cameras, crosshair targeting |
| `src/render.js` | 2D procedural drawings used for item icons and the minimap |
| `src/ui.js` | HUD, crafting, machine panels, chat |
| `src/sfx.js` | Procedural sound effects |
| `src/main.js` | Lobby, PeerJS host/join, game loops, self-test |
| `src/page.html` | HTML shell + CSS |

Self-test: open `rustfall.html?test` to run a scripted simulation and print results. Add `&day`, `&fp` (first person) or `&craft` to change what is shown. Discipline tests: `&cls=huntcraft` (or `&cls=` for none), `&summon=fire&at=2.5` (screenshot a summon mid-cinematic), `&fight`, `&hunt`, `&elite`, `&avatar`, `&abil=Z`. Trade/gear tests: `&prof=cook|salv|fish|scav|char|skills|craft|scene` (`&prof=skills&tab=innate|trade|disc`) (add `&nolog` to hide the log).
