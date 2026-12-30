# DEMIURGE — Roadmap

Source of truth: [DESIGN.md](DESIGN.md). Structure: [ARCHITECTURE.md](ARCHITECTURE.md).

## Phase 1 — Foundation and living nature (complete)

- [x] **1.1 Engine core & app shell** — loop at 60 FPS, speeds and pause, hotkeys on a Russian layout, error isolation
- [x] **1.2 World generation** — L in < 2 s; every river reaches the sea or a lake; no islands or lakes under 3 tiles
- [x] **1.3 Palette, terrain rendering, camera, minimap, map modes** — zoom 1 → 48 without seams, holes or shimmer
- [x] **1.4 World Creator & world flow** — live preview, generation overlay, reveal; DoD 1
- [x] **1.5 Sprites, atlas, trees on the map, gallery** — species readable by silhouette; lush forests at every zoom
- [x] **1.6 Wind, vegetation, fire, particles, effects** — forests spread, burn and regrow during `ff`
- [x] **1.7 Animals, steering, bodies, ecology** — `ecotest` passes on 3 seeds
- [x] **1.8 God powers & Inspector** — DoD 4, 6 and 7
- [x] **1.9 UI completion** — DoD 8
- [x] **1.10 Audio & music** — every action has a sound; the ambience follows the view; nothing clips or spams
- [x] **1.11 Polish, performance, verification** — full Definition of Done, final report

## Phase 2 — Civilizations (complete)

- [x] **2.1 The four races** — people are bodies in the creature pool: sprites in kingdom colors, needs, a utility mind, spawn powers, Inspector. *Done when* the races are told apart by silhouette, a band lives 20 years off the land alone, and hand, fire, wolves and meteors treat people like every other body
- [x] **2.2 Buildings** — registry, layer, art for four races, foundation → scaffolding → finished, damage and fire, all three tiers, gallery. *Done when* every building is recognized by race and purpose, walkers go around it, and it can burn down
- [x] **2.3 Settlements and work** — campfire, stock, jobs by shortage, carrying, fields with crop stages, houses, organic layout, growth, city Inspector with blockers. *Done when* two humans become a village of 40 within 30 years on 3 seeds
- [x] **2.4 Desire paths** — traffic with decay → path → road → stone road, autotiled, faster to walk on. *Done when* roads appear between the places people really go to, and fade when nobody does
- [x] **2.5 Kingdoms, territory, expansion** — influence, borders, capitals, city names, settlers, suitability and political map modes. *Done when* two humans hold ≥ 3 cities within 60 years on 3 seeds
- [x] **2.6 Industry and trade** — quarry, mine, smithy, tools, weapons, gold, market and traders, famine. *Done when* every good has a source, a use and a visible carrier, and the Inspector explains each shortage
- [x] **2.7 Knowledge and eras** — Stone → Bronze → Iron → Medieval → Renaissance; scholars, equipment, walls and towers, new building looks. *Done when* a kingdom reaches the Renaissance on its own and looks the part
- [x] **2.8 Four ways of life** — archers and replanting, mines and smiths, raids, guards; arrows and melee. *Done when* the same start with each race ends in four measurably different histories
- [x] **2.9 Powers over peoples** — Fertility, Bless, Curse, Gift of Knowledge, visible auras. *Done when* each changes the numbers in the Inspector and can be seen on the map
- [x] **2.10 Sound and polish** — work, building and town voices, news, map from afar, controls. *Done when* a town can be recognized with closed eyes and every new action has a sound
- [x] **2.11 Performance and verification** — `civtest`, 2,500 agents at 5× with ≥ 55 FPS, Phase 1 checks repeated. *Done when* the Definition of Done holds, and the final report is written

## Phase 3 — Kingdoms, diplomacy and war (complete)

- [x] **3.1 Rulers** — a crowned person per kingdom with two or three traits, a reign, succession; shown on the map and in the Inspector. *Done when* every proclaimed kingdom is ruled by somebody who can be found, followed and killed, and a successor takes over
- [x] **3.2 Opinions and relations** — itemized, fading opinions; peace, trade pact, alliance, vassal, truce, war; proposals weighed by rulers. *Done when* four peoples left alone make and break pacts for reasons that add up, and raids and trade respect them
- [x] **3.3 Kingdoms panel** — list, one kingdom in detail, relations with "Why?" breakdowns, relations on the political map. *Done when* every number in it can be traced to its reasons
- [x] **3.4 War and peace** — casus belli, war goals, calls to arms, war score, exhaustion, treaties with cities and tribute. *Done when* wars start and end for listed reasons, and a treaty hands over a city
- [x] **3.5 Armies** — recruitment by culture, generals, long ways that prefer roads, columns that march in formation behind a banner. *Done when* an army musters, marches as a column and comes home
- [x] **3.6 Battles** — arrows and stones as bodies with arcs and shadows, lines, morale, routs. *Done when* two armies meet in the field and one of them visibly breaks
- [x] **3.7 Sieges** — closed gates, rams, catapults, towers that shoot, walls with visible damage, capture or razing, refugees. *Done when* a walled city falls through a breach
- [x] **3.8 Unrest** — loyalty of cities, stability, rebellions, disputed successions, splits and unions. *Done when* a badly ruled kingdom falls apart on its own
- [x] **3.9 Powers over kingdoms** — Madness, Discord, Force Peace, Force War, Inspire, Spawn Hero. *Done when* each one changes what the Kingdoms panel says and can be seen on the map
- [x] **3.10 The dragon** — flight, shadow, breath that feeds the fire, lair, kill record, a way to slay it. *Done when* it visibly reshapes a region
- [x] **3.11 Sound and polish** — a course of events per war (running and past), one message per front instead of many, marks of battles, sieges and old battlefields on the map and the minimap, war drums and the din of battle, a key that flies to the news, banners that can be clicked. *Done when* a war can be followed from the news alone
- [x] **3.12 Performance and verification** — `wartest`, speed with armies in the field, earlier checks repeated. *Done when* the Definition of Done holds, and the final report is written

## Phase 4 — Characters, culture and history (complete)

- [x] **4.1 Persons** — a record for everybody that outlives the body: name, age, sex, parents, traits with real effects on body, work and courage, inherited with mutation; "Character" in the Inspector. *Done when* everybody can be asked who they are and why they act so, and people with opposite traits fare measurably differently
- [x] **4.2 Families and friends** — courtship and marriage, children of couples, homes shared by families, widows; friendships and rivalries that grow out of company, work and quarrels; relatives in the Inspector, one click away. *Done when* any person can be followed to parents, spouse, children, friends and rivals
- [x] **4.3 Skills, renown and titles** — skills per trade that grow with use and count in every trade and fight; renown for deeds; titles ("the Bold", "Dragonslayer"). *Done when* a master works visibly faster than a beginner, and titles tell what somebody has really done
- [x] **4.4 Cultures and languages** — generated languages (syllable sets for people, cities and kingdoms), values (martial, mercantile, scholarly, spiritual, expansionist, isolationist) with effects, spread between cities, drift into new cultures; Culture map mode. *Done when* two cultures of one race sound and act differently, and a new one arises on its own
- [x] **4.5 Dynasties and succession** — ruling houses, succession laws by culture, family trees, disputes that follow the law. *Done when* the same family gives different heirs under different laws, and a house can be traced to its founder
- [x] **4.6 Religions** — prophets and the Revelation power, tenets with effects, priests in temples, missionaries, conversion, schisms, holy wars, faith in opinions; Religion map mode. *Done when* a faith spreads from one prophet over several kingdoms, splits, and a war is fought for it
- [x] **4.7 Plague and undead** — contact spread, immunity, a sickly tint, cities that close their gates; an outbreak of undead with their own sprites; powers for both. *Done when* a plague crosses a land along its roads and burns out, and the living can beat the dead
- [x] **4.8 The Chronicle** — events → varied sentences, importance filter, icons, click to fly; histories of kingdoms, cities and persons; named eras. *Done when* the story of a kingdom can be read from its founding to its end
- [x] **4.9 Legends** — notable people, living and dead, with portraits from their sprites, their deeds and their family. *Done when* the list fits what happened, and every portrait looks like its person
- [x] **4.10 Statistics** — population per kingdom over time as stacked areas, wars, deaths by cause, faiths and cultures. *Done when* every number matches the world it was taken from
- [x] **4.11 "Why?", sound and polish** — itemized reasons for weddings, conversions, inheritance and drift; sounds for all of it; news that does not flood. *Done when* every new number explains itself
- [x] **4.12 Performance and verification** — `histtest` over 200 years, speed, earlier checks repeated. *Done when* the Definition of Done holds, and the final report is written

## Phase 5 — Living planet (complete)

- [x] **5.1 Seasons** — remaps of ground and trees (blossom, autumn reds and golds, bare crowns), a snowline that travels by temperature over ground, trees, roofs and rivers, in all three tiers and on the minimap; crops and grass that follow the air of the season. *Done when* a year can be told by its picture alone at every zoom, nothing pops, and the same field yields more in a warm year's autumn than in the cold north
- [x] **5.2 Day and night** — a grading curve (dawn pink, noon neutral, amber dusk, deep blue night) under names and interface, additive lights of windows, torches, fires and lava that go on one after the other at dusk. *Done when* a town glows at night at every zoom, everything stays readable, and paused time keeps its light
- [x] **5.3 Sky and weather** — clouds with ground shadows that drift with the wind; fronts that cross the map with rain, thunder that seeks high points, or snow; fog in the valleys at dawn. *Done when* a front can be watched from one coast to the other, wets fields, puts out fires and leaves snow where it is cold
- [x] **5.4 Climate** — a slider for the temperature of the world, Ice Age and Heatwave; biomes that move gradually; droughts, famines, river floods; told in the Chronicle. *Done when* an ice age visibly pushes snow and tundra toward the equator and people feel it, and all of it returns afterwards
- [x] **5.5 Earthquake and volcano** — shaking ground, fissures, debris; eruptions with viscous lava that cools into basalt and builds land, ballistic bombs, a cloud of ash that drifts and cools the climate. *Done when* a volcano in the sea leaves an island, and a quake leaves a town damaged but readable
- [x] **5.6 Tornado and blizzard** — a wandering funnel that lifts creatures and debris on orbits and flings them; a storm of snow that buries, slows and freezes. *Done when* both can be called, watched, survived and read about
- [x] **5.7 Docks and fishing boats** — boats as bodies on the water with sails, wakes and a bob; ways over the sea; crews from the dock. *Done when* a coastal town visibly lives off its boats, and an empty shoal sends them farther out
- [x] **5.8 Trade routes** — standing routes of caravans and trade ships that create wealth, improve relations and carry knowledge, faith and disease; Trade map mode. *Done when* two towns with a sea between them trade, and the map mode shows what flows where and what it is worth
- [x] **5.9 War at sea** — warships that fight and guard, transports that carry an army to another coast, landings; sieges and wars that no longer end at the beach. *Done when* a kingdom conquers a city on another island on its own
- [x] **5.10 Sound and polish** — wind, rain, thunder, surf, crickets, snow; season and sky in the music; news of weather and disasters that does not flood; controls and help. *Done when* season, hour and weather can be told with closed eyes
- [x] **5.11 Performance and verification** — `yeartest`, a full year with moving weather and 3,000 agents at ≥ 55 FPS, earlier checks repeated. *Done when* the Definition of Done holds, and the final report is written

## World of forces — physics that hangs together (done)

Asked for by the player after Phase 5: water, waves, weather, earth, mountains, wind and rivers as one physical system in which
everything acts on everything, creatures and buildings included. Models, units and who asks whom: [PHYSICS.md](PHYSICS.md).

- [x] **F.1 Wind over the land** — a wind of its own for every place: faster over ridges and the open sea, weaker behind mountains, in woods and towns; gusts before a storm, air drawn in by fires; trees that break or tip, roofs that suffer, birds and walkers that feel it; a power that turns the wind, a Wind map. *Done when* a mountain has a windward and a lee side in fire, seeds, trees, smoke and damage, and the Inspector says why
- [x] **F.2 Water that runs** — ground that fills with rain and thaw, runoff that reaches the rivers with a delay, high water that travels down the bed, leaves it by the real shape of the land, flows, drags along and drains away; floods come out of that and of nothing else. *Done when* rain in the mountains raises the river of a town downstream later, long rain floods the plain, dry ground swallows a shower, and a held rain cloud makes a brook burst its banks
- [x] **F.3 The living sea** — waves that grow with wind, fetch and time, run on as swell, break in the shallows; surf, foam and sound to match; boats that ride, slow down, take water or stay in port because of the waves; storm surge at the coast. *Done when* the lee of an island is calm while its windward shore roars, and a gale floods a beach
- [x] **F.4 Loose things** — trunks, boulders, planks, barrels, crates that roll, slide, bounce, float with the current, pile up, hit and break; wreckage and flotsam that people gather; the Hand can take and throw them. *Done when* a boulder rolls down a slope into a house, and a log thrown into a brook arrives in the sea
- [x] **F.5 Earth that gives way** — slopes that hold or fail by steepness, water, roots and shaking; mudslides, avalanches and rockfalls that run, bury and come to rest as real ground; dammed valleys whose lake runs over and breaks through. *Done when* cutting a wooded slope makes it slide in the next long rain, and a slide into a river ends in a flood wave
- [x] **F.6 Great storms** — named storms with an eye that feed on warm sea and die over land; wind, rain, waves, surge and lightning of one body; a power that calls one, news that follow it. *Done when* a great storm can be watched from birth to end, and each of its harms can be traced to wind, water or waves
- [x] **F.7 Great waves and moving shores** — quakes, falling stars and slides below or into the sea heave it up, the wave slows and rises at the coast and runs inland; storms eat beaches and cliffs, rivers eat bends and build deltas; ice on lakes and rivers that thickens, bears, and breaks up with the thaw. *Done when* a quake at sea floods a coast some seconds later, and a century changes a river mouth
- [x] **F.8 The answer of the living** — people and animals that see water, wind and slopes coming: they flee uphill, bring in the herds, bar the doors, haul up boats; towns that remember, build higher and heap up dikes, and gather what the water leaves. *Done when* the second flood of a town costs fewer lives than the first, and its Inspector says why
- [x] **F.9 Forces one can read** — a map of waters and one of dangers, chains of causes in Inspector and Chronicle ("three days of rain", "the wood above had been cut"), sound of all of it. *Done when* every harm of the forces names its cause
- [x] **F.10 Performance and verification** — `forcetest`, budget of PHYSICS.md section 11, centuries of balance, earlier checks repeated. *Done when* the Definition of Done holds, and a report is written

## The deep world — the slow forces below, above and around (done)

Asked for by the player after "World of forces": the slow half of physics. Everything here works in small pieces at a time (a block of land, a slice of
cells), uses the systems that exist, and changes the same layers (`height`, `water`, `temperature`), so the fast forces feel it by themselves.

- [x] **G.1 The crust** — plates that move, press, part and slip; rock with strength, density and pores; tension that builds up at their seams and breaks loose as a quake where it is highest, below the sea too; volcanoes where plates part or dive. *Done when* natural quakes follow the seams, and a test shows that tension comes before them
- [x] **G.2 Land that lives** — mountains that rise and wear down, valleys and gorges by the hardness of the rock, rivers that wander, cut off their bends (oxbow lakes), take streams from each other, split near the sea, fall over ledges and dry up. *Done when* the rivers of a world look different after 500 years, and nothing breaks on the way
- [x] **G.3 All the water there is** — one amount of water in sea, ice, lakes, ground and air; a sea level that follows; tides; ground water that feeds rivers and bogs; land that rises in the sea pushes water away. *Done when* the books balance and an ice age bares the shelves
- [x] **G.4 Currents** — the sea turns in great circles, carries warmth, things and ships, and makes whirlpools in the straits. *Done when* the same latitude is warmer where a warm current passes
- [x] **G.5 The great air** — highs and lows with calm and rough weather, warm and cold fronts, dust storms, hail by size, fog in valleys, charge that builds up in clouds. *Done when* pressure explains the weather one sees
- [x] **G.6 Warmth** — every material warms and cools at its own pace; glaciers that grow, creep, scour valleys and melt. *Done when* an ice age sends ice down the valleys and it leaves them wider
- [x] **G.7 Great fires** — fuel, damp wood, columns of hot air, fire whirls, smoke on the wind. *Done when* a wet wood hardly burns and a dry one can breed a whirl
- [x] **G.8 Bodies and bridges** — strength, friction and bounce for everything loose; bridges that bear only so much; trees that fall with wind and slope. *Done when* an overloaded bridge comes down with all who stand on it
- [x] **G.9 Living soil** — trodden and muddy ground, dunes that walk, minerals washed out and laid down, bogs in the hollows. *Done when* each of them can be read in the Inspector and has an effect
- [x] **G.10 The long winter** — a falling star: blast, glare, dust in the sky, cold, lost harvests, hunger, rivers with new ways. *Done when* the chain can be followed in the Chronicle
- [x] **G.11 Maps and a cut through the world** — pressure, currents, plates and tension, warmth, ground water, wear and silt, firmness; a cross section with rock, magma and ground water. *Done when* every slow force can be seen
- [x] **G.12 Deep time and verification** — thousands of years of land in seconds; long worlds, books, speed, documentation. *Done when* the Definition of Done holds, and a report is written

## The age of peoples — from one mind to an empire (in progress)

Specification: [SOCIETY.md](SOCIETY.md). It builds on what is there (traits, ties, houses, laws of succession, cultures, faiths, trade, war) and never beside it.

- [x] **S.1 Minds** — eleven characteristics, seven needs, aims, the memory of a life. *Done when* two people in the same place decide differently, and the Inspector says why
- [x] **S.2 Families** — a common purse, love and arrangement, divorce, affairs, adoption, inheritance, family trades. *Done when* a family can be followed over generations with what it owns
- [x] **S.3 Property and economy** — chains of crafts, prices, wages, money from barter to banks, credit, bankruptcy. *Done when* a lost mill makes bread dear
- [x] **S.4 Towns** — buildings of the chapter, districts, seven ranks, sites weighed by eleven reasons. *Done when* quarters can be told apart by eye
- [x] **S.5 Horses, carts, ships** — a species that is bred and trained, vehicles, ten kinds of ships, loads that move. *Done when* a lost bridge changes prices
- [x] **S.6 Classes and clans** — eleven classes, rise and fall, clans with domains, alliances and feuds. *Done when* a peasant family has become a noble one by itself
- [x] **S.7 Politics** — forms of rule, estates, institutions, laws, treasury and taxes, thrones and plots. *Done when* states change their form without a script
- [x] **S.8 Cultures, faiths, learning** — customs that evolve, mixed peoples, kinds of faith, the cult of the rescuer, schools. *Done when* a far colony has become a people
- [x] **S.9 States among states** — pacts, coalitions, leagues of towns, news that travels, spies. *Done when* a ruler hears of a revolt only when a messenger arrives
- [x] **S.10 War and supply** — weapons by age, pay, supply lines, winter, desertion, captives. *Done when* an army can lose without a battle
- [x] **S.11 Nine ages and discoveries** — twelve fields, great people, setbacks. *Done when* two peoples of one world are ahead in different things
- [x] **S.12 World History** — cards, maps, time line of borders, verification. *Done when* the Definition of Done holds, and a report is written
- [x] **S.13 Works of water, debts of crowns** — canals, drains, reservoirs, loans of states; what a last comparison with the wish showed to be missing. *Done when* builders dig a canal
  that waters fields, it runs dry with its river, a basin helps for a year, a drained bog becomes land, and carts are seen within the first century.

## Later phases (each starts on "Start Phase N")

- [ ] **Phase 6 — Polish and persistence**: saves, World Laws, Photo mode, settings, final audio and performance

## Decisions

| Step | Decision | Why |
|---|---|---|
| 1.1 | The game lives in `demiurge/` with its own `package.json`; all paths in DESIGN.md are relative to it. | The repository root holds another app (Haven), and its `docs/` is that app's published site. |
| 1.1 | Dev tools are Vite, TypeScript and Vitest. React stays the only runtime dependency. | Rule 2 limits runtime dependencies; tests cover what later phases rely on. |
| 1.1 | OKLCH ramps (listed in 1.3) and the ASCII baker (1.5) were built now. | Icons need both. Terrain and the SpriteAtlas will use the same code. |
| 1.1 | A permanent `backdrop` layer draws the void around the world. | The camera may show 30% beyond the world's edge; until 1.3 it is also the first thing to see. |
| 1.1 | The title text over the void is temporary and goes away with the World Creator (1.4). | The app must say what already works. |
| 1.1 | Pixelify Sans for titles, date and speeds; the system font with tabular digits for the seed, FPS, performance values and keycaps. | The font's 2 and 5 are near mirror images, so values that must be read exactly were ambiguous. Readability is pillar 2. |
| 1.1 | Interface glyphs have no outline; season and warning icons do. Icon pixels are always 2 CSS pixels. | On dark panels the outline closed the gaps of pause, fullscreen and close. |
| 1.1 | Choosing a speed resumes a paused game; Space keeps the chosen speed. | Expected in the genre. |
| 1.1 | "In-page maximized mode" = slim floating top bar without name and seed; Esc or the button leaves it. | The app already fills its iframe, so the mode must free space to be useful. |
| 1.1 | The keycap for `Backquote` shows `~`. | The backtick is almost invisible at keycap size. |
| 1.1 | "Reduce motion" follows the operating system until the player changes it. | Accessibility by default. |
| 1.1 | `crashtest` also takes `layer` and `panel`; suspended units restart with a new world. | Each boundary of rule 14 can be proven, not only systems. |
| 1.1 | When behind, the loop keeps at most 100 ms of debt. | Absorbs short spikes without a visible catch-up burst. |
| 1.2 | The simulation lives in `Sim`, a class without DOM. The game, `ff`, `ecotest` and the tests all run it. | One code path: what is tested is what is played. |
| 1.2 | Erosion uses a fixed number of droplets (0.25 per tile) instead of a time limit. | A limit by clock would give slow devices another world for the same seed. L needs about 100 ms, far below the 500 ms budget. |
| 1.2 | Continents are separated by a strait along the line between their centers. | Blobs alone merged into one landmass in half of the seeds. |
| 1.2 | Coasts colder than −10 °C are snow, not beach. | A yellow beach around an ice sheet looked wrong. |
| 1.2 | On live edits an existing river survives down to 85% of the flow threshold. | Rivers far from an edit would otherwise flicker on and off. |
| 1.2 | Flat Grassland has its own constant climate and no rivers until a spring is placed. | "Flat temperate land" must not cross every climate band. |
| 1.3 | Large soft patches of light and shade (value noise over 4–9 tiles) lie over every biome. | Wide plains were one flat tone; tileable textures alone showed their grid. |
| 1.3 | Snow gives way to bare rock on steep flanks, and light is 1.7× stronger in the mountains. | Snowy ranges looked like white blobs without relief. |
| 1.3 | Snow uses its own hand-picked ramp with a darker, bluer middle. | The generated ramp has no room above `#eef3f7`. |
| 1.3 | The left button also pans while no power uses it. | Most natural gesture; the right and middle buttons always pan. |
| 1.3 | A click on the minimap moves the camera, a double click flies there and closer (zoom 12). | Otherwise the double click would have nothing left to do. |
| 1.3 | The void title of 1.1 was removed now, not in 1.4. | It covered the world. |
| 1.4 | Rivers and lakes under the preview are shown as "≈". | The preview has 1/16 of the tiles; land and mountains match within 2 points, the counts only roughly. |
| 1.4 | Blank worlds stay in full view instead of gliding to a beauty spot. | There is nothing to see up close yet. |
| 1.4 | Clicking the name in the top bar renames a running world. | Section 7.6 asks for it; the creator introduces names, so it belongs here. |
| 1.4 | "Archipelago" is called "Islands" on its card. | The full word does not fit under a 64 px picture. |
| 1.5 | On views of more than 15,000 tiles, trees are drawn as cached pictures, one per tile row of a chunk. | A 4K view of a forest holds over 10,000 trees. Rows still sort correctly with creatures; only the sway stops. |
| 1.5 | Tree shadows are part of the tree sprite; creatures get separate ones. | Halves the number of draws. Only creatures leave the ground. |
| 1.5 | Procedural boulders are baked into the ground chunks. | They never move, so they cost nothing per frame. |
| 1.5 | Animal icons are heads, drawn larger than the creatures on the map. | An 8×7 sprite is unreadable on a 32 px button. |
| 1.5 | A chunk of the mid tier whose trees alone changed is baked again after 1 s at the earliest. | At 25× every forest changes many times per second. |
| 1.6 | Gusts are drawn only (`render/Gusts`); the simulation knows one direction and strength. | A wave tied to ticks would race over the map at 25×. |
| 1.6 | Fire is drawn as animated flame sprites in the row of their tile, plus light, smoke and embers as particles. | Flames stand between the trees, and hundreds of burning tiles stay affordable. |
| 1.6 | Empty tiles of forest biomes get a rare seed from far away. | Large burnt areas would otherwise stay bare for centuries. |
| 1.6 | Ash counts for three years (fertility, no burning) and is repainted in eight steps as it fades. | Both periods of 5.10 come from one layer. |
| 1.6 | `ff` was built here instead of in 1.7. | The done criterion of 1.6 needs it. |
| 1.7 | Path search, thinking and field scans are limited by counts per tick, not by milliseconds. | A limit by clock would give slow devices another history for the same seed. |
| 1.7 | Land animals wade through rivers (slowly); fish live in lakes and the sea. Lakes and the sea stop land animals (revised in 2.11). | A river would otherwise cut every herd's range in pieces. |
| 1.7 | Long ways are searched in stages: a path may end at the best point found so far and continue from there. | Keeps every search small on 512² maps. |
| 1.7 | Rabbits boom and bust because crowding acts with a delay; hunters prefer common prey, and rare species breed better. | Real cycles without extinctions: 6 of 6 tested seeds pass 100 years. |
| 1.7 | Some start values of 7.4 were tuned (bear cooldown, hunger, rest of fathers, animals are not slowed in home biomes). | The design asks for tuning until ecotest passes. |
| 1.7 | Burning animals do not ignite the ground. | One burning deer would otherwise burn down whole forests. |
| 1.7 | Birds, butterflies and leaping fish are drawn only and follow the view. | They have no effect on the world, so ff and ecotest need not pay for them. |
| 1.7 | Hearts, sleep marks, dust and the like appear only from zoom 8. | From far away they cluttered the map. |
| 1.7 | Counters and toasts use the system font for numbers. | Same reason as in 1.1. |
| 1.8 | Category tabs only show their powers; the chosen power stays in hand, and I, G and Delete do not change the tab. | Looking for a power must not drop the current one. The panel above the bar always names it. |
| 1.8 | Powers work on real time between ticks, also in a paused world; meteors wait there and say so. | Shaping a paused world is the calmest way to play, but a disaster needs time to pass. |
| 1.8 | After an edit water, shores and biomes follow in the same frame; earth slides for up to 1.6 s; rivers, lakes and climate follow in slices once the hand rests. | At once where the player looks, correct a moment later, and never a long frame. |
| 1.8 | Live water keeps the course of untouched rivers: beds are dug only along new ones. | Any edit would otherwise move rivers on the far side of the world. |
| 1.8 | Painted hills, mountains and craters stand steeper than natural slopes (0.052 and 0.095 instead of 0.02 and 0.045). | With the natural talus a small mountain slumped into a flat mound within a second. |
| 1.8 | A pit below sea level inland stays dry unless water can reach it; Deep Ocean and Shallow Water always pour. | Section 5.8: basins are lakes only where something feeds them. |
| 1.8 | A lake keeps its name as long as it overlaps the old one; new ones are named when they reach 8 tiles. | Names must not jump while the shore moves. |
| 1.8 | Touch: a tap is one dab, a drag paints, a resting finger works for steady powers and inspects otherwise, two fingers move the map. | All powers stay reachable without a keyboard, and a pinch never paints. |
| 1.8 | The Divine Hand drags the map when there is nothing to grab. | An empty hand on empty ground has no better use. |
| 1.8 | A world takes at most 4,000 animals from the player. | Twice the tested load; beyond that the simulation would drop ticks. |
| 1.8 | The meteor sets fire to its ring before the blast clears the ground. | Afterwards nothing is left there that could burn. |
| 1.8 | Inspector, Settings, map modes and Population share the right side; opening one hides the others, and the selection stays. | One place for details keeps the map visible. |
| 1.9 | The controls overlay is built from the hotkey table. | A key can never be listed differently from how it works. |
| 1.9 | Below 1160 px the seed chip shows its icon only, below 900 px the season is its icon only. | The speed buttons and counters are used far more often; tooltips keep the full text. |
| 1.9 | The Inspector drawer covers the minimap, and the power bar moves aside; the bottom sheet covers the power bar. | Whoever reads the sheet is not painting, and both close with one key. |
| 1.9 | From 3200 × 1500 CSS px on, the whole interface is drawn twice as large. | On an unscaled 4K screen 15 px text is too small; a whole factor keeps pixel art sharp. |
| 1.9 | The performance overlay lists the seven most expensive parts and sums up the rest. | With 31 parts it had grown taller than a 720 px window. |
| 1.9 | Interface controls use the game's own pointer instead of the browser's hand. | One cursor style everywhere, also over the canvas. |
| 1.10 | Sound of the interface comes from watching the page and the snapshots. | A key, a button and a touch sound the same, and new buttons need no code. |
| 1.10 | Each season has its own mode: Lydian spring, major summer, Dorian autumn, minor winter; every third round rests. | The music stays quiet and changes with the world instead of repeating. |
| 1.10 | After the compressor a soft ceiling rounds off peaks. | Thirteen kinds of sound started thirty times a second at full volume peak at -0.3 dB; nothing clips. |
| 1.10 | Sliders are squared into loudness. | The ear hears that as even steps. |
| 1.10 | Creatures are heard from zoom 7-9 on, disasters from any height. | Close views feel alive while the world view stays calm. |
| 1.10 | A meteor whistles when it starts to move, so in a paused world it is silent until time goes on. | Sound and picture stay together. |
| 1.10 | Choosing an animal makes it speak. | A small answer to every click. |
| 1.10 | If sound fails it is suspended like a system, and the game goes on. | Same rule as for all parts. |
| 1.11 | When frames take too long, the game thins out particles and decoration on its own and brings them back later, more patiently after each failed try. | Rule 19 asks for steady frames; the simulation itself is never reduced. |
| 1.11 | Grass, ash and burn marks are repainted at most every 1.6 s, edits at once. | At 10× they change in every chunk all the time; repainting took a third of a close-up frame. |
| 1.11 | While zoomed in, the far map is refreshed one chunk per frame, at full speed only for 3 s after an edit. | Only the minimap shows it then, and it has to follow the player's own changes. |
| 1.11 | The date and the speeds use the system font as well (changes the choice made in 1.1). | 2, 5 and 8 of the pixel font could not be told apart: "25×" read as "2S×". |
| 1.11 | Text in the world breaks the pixel font's "fi" ligature. | "Wildfire!" read as "WildAre!". |
| 1.11 | The World Creator and the Dev Console are not HTML forms; the audit forbids `form`. | Sandboxed preview frames block form submission, and "Generate & Play" did nothing there. |
| 1.11 | While a world is made, frames may last 33 ms and generation fills what drawing leaves free. | Half of the waiting time was idle; a large world is ready about 200 ms sooner. |
| 2.1 | People live in the creature pool as kinds after the animals | one body model: hand, fire, falls, drowning, hunger and wolves need no second implementation |
| 2.1 | Outfits are baked when somebody first wears them | race × age × sex × skin × hair × kingdom would be tens of thousands of sprites at startup |
| 2.1 | Wolves and bears attack people only when nearly starving | two settlers must have a chance, and hunger still makes wolves dangerous |
| 2.1 | Two people set down in a row are a woman and a man | "two humans" are enough to begin a people |
| 2.1 | Peoples get a category of their own in the power bar | four races and four divine gifts do not fit into Life |
| 2.2 | Buildings are drawn by code from the front, slightly from above, when they are first seen | four races × three looks × thirteen kinds × five stages would be thousands of hand-made sprites |
| 2.2 | Finished houses are solid; camp fires and markets are walked through | people have to go around walls, and a market lives from the crowd in it |
| 2.2 | Buildings burn as a layer of the same fire that eats forests | one fire automaton; thatch and hide burn best, dwarven stone hardly |
| 2.2 | A lost building stays as a ruin for two years | the player should see what a fire has taken |
| 2.3 | Who finishes a small task picks the next one in the same thought instead of waiting for the next. | Half of all working time was lost between two small tasks. |
| 2.3 | Births need a free bed, a stocked larder and, from 14 people on, a yearly food surplus. The Inspector prints exactly these rules. | Without the third rule villages grew into a famine every ten years. |
| 2.3 | A field is sown and reaped three furrows at a time; farmers bring home bags of up to 70. | Walking to single tiles took 45% of a farmer's day and most fields stayed bare. |
| 2.3 | Everybody grown runs with buckets when flames come near the village; in camps with fewer than five grown people only the healthy do. | One wildfire used to end half of all villages, and a camp must not lose its only parents. |
| 2.3 | Burning people throw themselves on the ground, which usually puts the flames out within a second. | Animals cannot, people can; and one spark should not end a dynasty. |
| 2.3 | The campfire and the town hall open the view of the whole settlement. | Until names stand on the map (2.5) this is the most natural place to click. |
| 2.3 | Settled people are seen from afar as dots in the color of their kingdom, nomads in the color of their race. | Section 3.11 asks for species colors, but from far away what matters is whose people they are. |
| 2.4 | Walkers bend toward worn ground by up to 30° when it is more inviting than what lies ahead (Helbing's trail model), besides the cheaper path costs. | Straight walks inside a village need no path search, yet their traces must merge into a few ways instead of a trampled field. |
| 2.4 | A trodden way over a river becomes a ford, then a plank bridge, then a stone bridge, with at least three tiles between two crossings. | Villages grow around rivers; without the distance whole bends turned into stones. |
| 2.4 | Paving a tile takes one stone from the store of the nearest town. | It gives stone a lasting use and makes paved roads a sign of wealth. |
| 2.4 | Nothing grows on ways, nobody builds on roads, and fire does not cross them. | Follows from the grass being gone; it also shapes the towns. |
| 2.4 | New houses like to have their door on a worn way. | The network and the town plan grow out of each other, so nothing looks stamped. |
| 2.5 | Every settlement founds a kingdom of its own unless it is founded by settlers or on the land of its own people; the kingdom is announced once it has ten people. | Two people at a fire are no kingdom yet, but their clothes and borders need a color from the first day. |
| 2.5 | Influence spreads from all cities at once, slowed by rivers, mountains and water, once per season; every tile belongs to the strongest. | Borders follow the land by themselves and move slowly enough to be read. |
| 2.5 | A city that feels crowded (26 to 42 people, by race) sends six young people with bread and wood to the best free land within 84 tiles, every three to eight years. | New towns come from a visible decision, and the old town pays for it. |
| 2.5 | Settlers who get stuck or walk for too long settle where they are and stay loyal. | Otherwise a river could split a kingdom by accident. |
| 2.5 | The suitability map shows the taste of the people picked in the power bar last. | One map mode instead of four; the legend names the people. |
| 2.5 | Tiles in the political map differ a little from city to city; the capital wears a crown. | Shows the inner order of a kingdom without more lines. |
| 2.6 | Every trade that needs a place (farmers, miners, smiths, traders) is tied to a building by its staff; fishers work without a pier, but better with one. | The size of a town's industry can be read from its buildings. |
| 2.6 | Smiths work with stone until there is ore; ore gives twice as many tools per piece. | A village without deposits still gets tools, and a mine is worth fighting and trading for. |
| 2.6 | Tools and weapons wear out every season; the share of equipped people gives up to 40 % faster work and 80 % stronger blows. | Industry must run on, and its use can be read in the Inspector as one number each. |
| 2.6 | Mines dig up real deposits tile by tile until they are gone; quarries stand on endless rock, but give little on soft ground. | Ore and gold become places on the map; nobody is ever left without any stone. |
| 2.6 | Traders walk from market to market. Cities of one kingdom share, others pay with goods or gold; hungry cities come first. | Goods never jump between stores, and gold has a use from the first day. |
| 2.6 | A pier is built over the water with its foot on the shore. | The dock was drawn as planks on piles, and fishers catch half as much again from it. |
| 2.6 | Whoever runs head-on into the corner of a house steps around it, or looks for a new way. | People cut corners a little and then rubbed along walls for seconds; every trade lost time by it. |
| 2.7 | Knowledge is one number per kingdom with four sources (living together, scholars, trade, neighbors); ages open at 60, 260, 900 and 3,800 | One number can be shown as one bar, and every source can be read in the Inspector and pushed by the player |
| 2.7 | Kingdoms that lag behind learn most from those they know | Contact should be worth something, and no kingdom is left hopelessly behind |
| 2.7 | Five ages share three building looks (Stone and Bronze, Iron and Middle Ages, Renaissance); between them metal, buildings and walls change | Every age is visible, without two looks that nobody could tell apart |
| 2.7 | Old buildings are rebuilt behind scaffolds, a few at a time, while people go on living in them | A town changes before your eyes, and nobody is homeless because of progress |
| 2.7 | A wall is a ring of single tiles with joints, two to eight gates at the busiest ways, and towers between them; it begins as a palisade in the Iron Age | It can be built, burned and mended piece by piece, and fits any shape of town |
| 2.7 | Walls get what houses leave over, but one builder in three is a mason who works on them first | Without masons no wall was ever finished in a growing town |
| 2.7 | Doorsteps, the line of the wall and the lanes of its gates are kept free of everything else | The first walls locked people out of their own houses and stores |
| 2.7 | Paved streets start in the Iron Age; mines, markets and temples in the Bronze Age | The first years stay simple, and every age brings something to look forward to |
| 2.7 | Scholars go out, watch for a while, and write in the temple; a thought is lost when they are called away | Learning can be seen on the map and not only in a number |
| 2.8 | What sets the four peoples apart is one table of factors on shared rules, never a special case in the code | Their histories differ because their numbers do, and every difference can be tuned in one place |
| 2.8 | Raids belong to the peoples' way of life already in this phase, wars between kingdoms do not | Orcs without raids and dwarves without grudges would be the same people in other clothes; diplomacy and sieges stay in Phase 3 |
| 2.8 | A band gathers, marches, loots stores and carries every load home on its back; a beaten band runs | Loot is goods that exist, so a raid can be watched, and stopped on the way back |
| 2.8 | A grudge is a debt that fades; while it lasts there is no trade and the border is closed. Dwarves only march to collect one, and forgive once it is paid | Revenge has a reason that the Inspector can name, and feuds end |
| 2.8 | Elves plant two saplings for every tree they fell, and take it badly when neighbors clear woods near them | Their land grows greener on its own, and the dislike of deforesters is visible |
| 2.8 | Soldiers live by the city's drill, stand at gates and posts, and wear the metal of their age; everybody else defends their home with a tool | Guards can be seen, and a raid on a small village is still a fight |
| 2.8 | Long journeys follow a flood field per city instead of a long search | The search gave up on ways around lakes; the field is exact and shared by traders and raiders |
| 2.9 | Fertility, Bless and Curse are circles that lie on the land for 10 to 12 years | A god sees at a glance where a hand rests, and the effect is long enough to change a town's history. People and herds can walk in and out of it |
| 2.9 | Effects are factors in one table (`FATE`), read by tile, never flags on people | One rule for people, animals, soil and work; no aura can be forgotten on somebody who has left |
| 2.9 | A big enough blessing lifts a curse and the other way round; where they only touch, both rest | Opposites answer each other without a separate power for removal |
| 2.9 | A curse wears people down to 35 % health and never kills by itself | It makes wolves, hunger and war dangerous instead of being a second Smite |
| 2.9 | Gift of Knowledge gives a quarter of the way to the next age | Useful at every age, four gifts are an age. It is not counted into the yearly pace, so the forecast stays honest |
| 2.9 | Raiders who strike and leave with nothing count as beaten off | Found while testing: most crushed bands went home without the news of the victory |
| 2.10 | Each people has a signature: bells, harp and flute, deep horn with hammers, drums | The ear knows whose town it is before the eye does. It plays when a place is founded, grows or sends settlers, and now and then while a town is in view |
| 2.10 | The talk of a crowd is three synthetic talkers whose pitch follows the people on screen | No words to repeat, no recording, and dwarves and orcs sound lower than elves |
| 2.10 | News of one kind join one notification, and good news make room for bad news | At 25x ten notifications would arrive within six seconds |
| 2.10 | The keys , and . fly from settlement to settlement | The way around a grown world; a list of kingdoms belongs to Phase 3 |
| 2.10 | The audit fails if a sound exists that nothing plays | Every new action keeps its sound, and no dead voices pile up |
| 2.11 | On crowded views all trees, buildings and beings are laid into one pixel buffer and shown at once; on slow machines sooner | Without a GPU every call to the canvas costs the same whatever its size. Movement then goes in whole native pixels, so fast machines keep single sprites |
| 2.11 | A crossfade between two terrain tiers finishes by itself when the camera rests | Two tiers on top of each other cost twice the time and look soft; the design's ±0.5 still holds while the wheel turns |
| 2.11 | `civtest` asks for a kingdom of three cities and for at least a quarter tile of path or road per head | It judges the Done-when of the phase as a player would see it, for every race |
| 2.11 | People run home from a beast, hunts end at the hearth, and a grown person with a beast at their heels turns round and fights | In `civtest` a couple of orcs ran away from the only safe place and died out. 32 of 32 couples now live through the first 15 years, and wolves still take some lives |
| 2.11 | Hungry land animals swim to other land when it feeds them better, and males to find a partner | Islands used to be traps: wolves ate them bare and starved. This revises the decision of 1.7 |
| 2.11 | Every hunter smells only what it eats, and only on its own land | Packs were lured to shores by prey beyond a strait, and bears by rabbits that they do not hunt |
| 2.11 | The last ones of a species get hungry more slowly, and the missing sex is born more often; bears dig for roots in a famine | Chance alone wiped out small populations. 20 of 20 worlds now keep all species for 100 years |
| 3.1 | Traits are made from a person's handle, as names are | Everybody has a character from birth without storing it; Phase 4 can show it for all people |
| 3.1 | 18 traits in pairs of opposites, each with numbers for war, trust, trade, charm, mood, rule, wit, leadership, pride and mercy | One table feeds opinions, wars, loyalty and battles; no code asks for a trait by name |
| 3.1 | The oldest grown child of the last ruler follows; without one the people choose by age, deeds, an honored trade and charm | Dynasties appear by themselves, and every people has its own idea of who is worthy |
| 3.1 | Fathers are remembered as well as mothers | A crown has to pass on in the male line too |
| 3.1 | The throne stays empty for two months, and a ruler lives in the capital with the trade 'ruler' | A death has a consequence that can be seen, and a ruler can be found, followed and killed like anybody |
| 3.1 | Crowns and a gold dot from above instead of a permanent marker over the head | It belongs to the world, not to the interface |
| 3.2 | An opinion is a list of reasons that is added up on demand, never a stored number | What a tooltip shows can then not differ from what a ruler acts on |
| 3.2 | Diplomacy travels on foot: an envoy with a banner walks to the other throne, and nothing holds before they were heard | Politics can be watched on the map, and a dead envoy or an empty throne has consequences |
| 3.2 | One move per ruler and season: alliance, protection, trade pact, gift, insult, tribute, or the end of a pact | Few and readable events instead of noise; a refusal is not asked again for six years |
| 3.2 | Kingdoms whose towns lie within 95 steps hear of each other, besides borders and traders | In young worlds nobody would ever meet otherwise |
| 3.2 | Vassals keep their ruler and lands, pay tribute once a year and cannot be raided by their lord | The smallest form of dependence that can be seen and undone |
| 3.2 | Pacts lift tolls (trips are worth 35 % more) and forbid raids; grudges still stop trade | Pacts must change what people do |
| 3.2 | Religion as a reason comes with Phase 4 | There are no religions yet |
| 3.2 | A raiding band no longer waits for scattered men, and one that breaks before the gates counts as beaten | A single warrior who had fled across the map held the others in place for years |
| 3.3 | The Kingdoms panel shares the place and frame of the Inspector | One look, one drawer on small screens; the two never have to be read together |
| 3.3 | The section Neighbors of a city moved into the panel, which a button in the Inspector opens | Relations belong to kingdoms, and the list grew too long for a city |
| 3.3 | Rounded points always add up to the rounded sum (largest remainder) | A breakdown that is off by one looks like a bug |
| 3.3 | A click on owned land in the maps Kingdoms and Relations opens that kingdom | There the land stands for its owner; buildings and people are still chosen on the other maps |
| 3.3 | Below 1080 px the tree counter leaves the top bar, below 640 px the animal counter | The new button needs the room, and both numbers are one click away or on the map |
| 3.4 | War is declared in the hour of the decision, peace is offered by an envoy | Horns carry far, and a war must not wait for a messenger; peace is worth a journey |
| 3.4 | Three goals: a city, tribute, an oath of fealty; each cause has its own | Few enough to be read at a glance, and every cause leads to a visible end |
| 3.4 | The treaty is worked out from the score alone and shown while the war goes on | Players can see what each battle is worth |
| 3.4 | Tribute after a war uses the envoys and the bond that vassals already use | One way for goods to travel between kingdoms |
| 3.4 | Who refuses a call to arms loses the alliance; a friend of both sides stays out without blame | Otherwise every war would tear friends apart who did nothing wrong |
| 3.4 | Fighters are counted as soldiers and those who can be called up | Most young kingdoms have no barracks yet, and wars should not wait for the Iron Age |
| 3.5 | An army is a banner that moves along a way; everybody knows their place behind it from their number | One long search per army instead of one per person, and the column keeps its order round every bend |
| 3.5 | The way is searched by time, and roads are faster | Roads that people have trodden and paved decide where wars pass through |
| 3.5 | Each people calls up its own share of grown people and of archers; a warlike ruler leads in person | Orcs come in crowds, elves with bows, dwarves as a slow wall. Losing a battle can cost a crown |
| 3.5 | Armies carry bread, camp when they are tired and go home when they are hungry | Distance is the limit of every war without a special rule for it |
| 3.5 | One army per kingdom at a time, and none from a hungry city or a weary kingdom | Readable wars, and war cannot starve a young town to death |
| 3.6 | Arrows of armies, guards and hunters are all bodies with gravity; they hit whoever stands where they come down | One rule for war and hunting. Bad shots into a crowd still find somebody, single targets can be missed |
| 3.6 | A battle has four phases: lines, closing in, melee, chase. Whoever has fewer bows must come closer | Peoples fight differently without a line of code that names them |
| 3.6 | Heart is a sum of reasons: spirit of the people, general, losses on both sides, numbers, tiredness, home | A rout can be explained, and seen coming, in the Kingdoms panel and the Inspector |
| 3.6 | In the ranks most blows are parried, and the badly hurt go home on their own | Battles last long enough to be watched, and a lost one does not empty a town |
| 3.6 | A city that sees an enemy coming raises an army that walks the enemy's own way backwards | They always meet, without a new search for every step |
| 3.7 | Gates shut at 13 tiles and stop everybody, also the city's own people; the besieged live from their stores | a siege has to mean something to those inside |
| 3.7 | Every army builds its engines on the spot: rams from the first age, catapults from the Iron Age, how many depends on the people | no supply train is needed, and each people breaks walls in its own way |
| 3.7 | Towers shoot by themselves as long as somebody lives in the city, everybody with a weapon stands behind the threatened gate, the rest hides | the player reads the state of a city from its streets |
| 3.7 | A fallen city is held, not owned: the banner changes, the treaty decides | wars stay about something until the last day |
| 3.7 | Burning a city is an itemized decision (hatred, temper of the ruler, distance, people, the prize of the war), shown to the player before it happens | razing must never look random |
| 3.7 | During a war nobody takes down standing pieces of a wall to rebuild them | tests showed cities open their own walls while the enemy marched |
| 3.7 | An army gives up below half of its strength | otherwise the last ten died before a wall they could not break |
| 3.8 | Loyalty is one number per city that creeps toward an itemized sum; stability is the average over all people | one idea explains rebellions, palace revolts and civil wars, and the panel can show why |
| 3.8 | Cities rebel only once a season, below 24 points, and with a chance; before that a crowd gathers on the plaza every season | the player sees it coming and can still do something |
| 3.8 | Whoever breaks away is remembered as a deed, and the old kingdom goes to war through the usual weighing of reasons | no second way into a war |
| 3.8 | A rival claims the crown when points speak for it: a shaky kingdom, a close claim, pride; the war is fought for the throne, and the winner takes everything | civil wars stay rare and always have a reason |
| 3.8 | Kingdoms unite through the same envoys as every pact, only with the same people and after eight years of friendship | merging is the end of a long story, not an accident |
| 3.8 | Children of the two halves share age, knowledge and acquaintances | a new kingdom does not fall back into the Stone Age |
| 3.8 | Enemies outside a shut wall frighten nobody inside it | people ran from what could not reach them |
| 3.9 | Madness lasts most of a year, but six years for a ruler, who gets the trait Mad instead of running through the streets | a mad ruler should be felt in diplomacy and war, not die in the first brawl |
| 3.9 | Children are spared, and a blessing heals the mad | the power stays playful, and the player can take it back |
| 3.9 | Discord and Inspire are reasons like all others: they stand in the sums of opinion, loyalty, might and morale with their own line and fade by themselves | no second set of rules, and every effect can be read in the panel |
| 3.9 | Force War takes two clicks: attacker, then victim, with an arrow between the capitals; a second click on the attacker takes it back | the player always sees who will march against whom |
| 3.9 | Force Peace ends every war of a kingdom without a winner; held cities go back | a god who wants peace does not hand out prizes |
| 3.9 | At most three heroes per kingdom; they lead its armies, keep their courage, and may claim the crown | a hero stays an event, and shows up in war without extra orders |
| 3.10 | A dragon is an own being beside the creature pool, with a record that outlives it as bones | it flies, hoards and remembers cities; none of that fits a pool made for thousands |
| 3.10 | It is feared like a fire, only from farther away; soldiers and heroes dare to face it, everybody else runs | one rule of fear for all beings, and courage has a job |
| 3.10 | Around its lair the land turns to ash, farther out every season; after its death it heals | the dragon must reshape a region even between its raids |
| 3.10 | Which city it flies to is a sum of reasons: people, gold, way, archers, towers, old wounds, hunger, and ashes from last time | every raid can be explained in the Inspector |
| 3.10 | A hunt is an army with a prey instead of a war, raised out of itemized anger and only with 22 fighters or more (a hero counts for nine) | small bands only fed the dragon; the same marching, banners and morale serve both |
| 3.10 | At its lair a dragon is fought only by those who came for it; in the air by every archer near | soldiers used to die one by one while their army was still gathering |
| 3.10 | The hoard stays in the lair, and whoever slays the dragon carries it home; without a slayer a kingdom comes for it later | gold leaves the cities and can come back |
| 3.10 | Three dragons at most; lightning, falling stars and the eraser work on them | four are a plague, not an event, and the god stays the master |
| 3.10 | Fires that touch are merged through their roots, and each tile knows its place in the list | three fires meeting at once could tie the bookkeeping into a loop that stopped the game; found by a hunt in a test world |
| 3.11 | A war keeps its own events, and one function puts them into words for messages, for its story and later for the Chronicle | the same thing is never told in two ways, and nothing is lost when a message fades |
| 3.11 | Messages stay for at least 2.6 seconds; only something graver pushes one aside, and that one comes back | at 5x more than half of all messages of a warring world were gone before they could be read |
| 3.11 | One message per front, battle and siege, rewritten as it goes on; wildfires share one line that gives way to everything | wildfires were half of all messages |
| 3.11 | Battlefields keep broken weapons and a burial mound for some years, then the grass has them back | the map remembers without any gore, and the Inspector tells what happened there |
| 3.11 | Crossed swords mean war everywhere: over battles, on old fields, beside kingdoms, on the minimap | one sign to learn |
| 3.11 | The drums of war lie under the music and follow the nearest fight; marching armies carry their own drum | a war far away is a rumble, one on screen is loud |
| 3.11 | O flies to the latest news, again to the one before it | messages can be followed without the pointer |
| 3.12 | `wartest` settles four peoples on one land of a fresh default world, calls a dragon late, and judges reasons, sieges, treaties and the dragon | the Definition of Done of this phase can be checked again at any time, also in the Dev Console |
| 3.12 | Armies eat from their own cities' stores first, then from their bags; hungry ones make camp, look for roots, and reap the enemy's ripe fields | armies turned back starving that had mustered next to full stores; now a march is decided by the enemy, not by the baggage |
| 3.12 | An envoy who has spoken no longer holds up the next one | one errand lasted four to five years with the way home, and offers of peace came years too late |
| 3.12 | Whoever has got what the war was about makes peace soon; only a clear upper hand together with a proud and hot-headed ruler drives them on | wars went on for ten years after their goal, with no army in the field |
| 3.12 | A shared border weighs up to 30 points in the opinions of neighbors, almost twice as much as before | it is the first reason the design names, and it hardly mattered; quiet worlds had no wars at all |
| 3.12 | Every city sends only as many as it can feed for the way, nobody marches with less than half of those called, and whoever is close enough to the meeting place counts as arrived | armies stood at their meeting place for a year, waiting for somebody asleep or at a meal, and then left without bread |
| 3.12 | Vassals may go to war, but asking leave costs them 26 points, and never against a friend of their overlord | their wish for war was shown in the panel and could never come true |
| 3.12 | On screens where a panel is a sheet, only as many messages are shown as fit above it; the others wait | four messages covered the name of the panel and its close button on a phone |
| 3.12 | The neighbor search stays as it is; skipping cells by what they hold was built, measured and dropped | same results, but 3–5 % slower: the bookkeeping cost more than it saved |
| 4.1 | The word for a good head is "Clever" now (it was "Wise"), and seven new pairs of opposites join the nine old ones | the design names Clever, Strong, Ambitious, Pious, Lucky, Sickly, Charismatic and Paranoid; every trait has an opposite, so nobody can be both |
| 4.1 | The body carries the sum of what all traits do (`GIFTS`), the record carries the traits | rules that run every tick read one number instead of a list |
| 4.1 | A lucky person survives one deadly blow in three with a last bit of health; nothing saves from old age or hunger | luck has to be seen to be believed, and it must not make anybody immortal |
| 4.1 | A record is kept for the last 24,000 dead | several centuries of a full world; a body is only kept until its slot is needed again |
| 4.2 | Gifts of traits count from the average of a person's own people | orcs are strong and brave as a people already; counted twice, two raids of twelve were beaten back instead of eight |
| 4.2 | People marry from 18 (elves 26, dwarves 22); they work and fight from the age they always did | romance is for grown-ups only |
| 4.2 | Only married couples have children, 6 to 10 at most, within one people | a family tree needs two parents who know each other; mixed peoples would need sprites of their own |
| 4.2 | A first small settlement draws up to eight strangers from afar | without them the children of the first families would find nobody they are not related to |
| 4.2 | Everybody keeps at most eight ties beside their family; the weakest is forgotten | a list one can read, and memory that does not grow |
| 4.2 | Settlers are couples with their small children, and whoever is crowned moves with their family | nobody abandons a spouse because a rule needed a body elsewhere |
| 4.3 | Skill counts from what a common hand can do (30 %), so beginners are slower than before and masters faster | the whole land keeps its pace; 433 people in eight worlds after 32 years, 385 before |
| 4.3 | Every city offers its free trades by urgency, skill and nature; gatherers who know a trade are called back to it | a master smith should not pick berries because the forge was cold for a month |
| 4.3 | Learning takes 3.6 to 6 years of real work for two thirds of a trade; people work for about half of their days | measured: they stay one to six years in one trade, so masters are one in ten |
| 4.3 | Twenty-three deeds, each with points of renown; titles are conditions on deeds, skills and traits, one of a kind per town | a name must be true: the test checks every name in a town that has lived for twelve years |
| 4.3 | Long reigns are named after the character of the ruler (the Good, the Cruel, the Careful …) | "the Peaceful" for nearly everybody told nothing |
| 4.3 | Only great names make news; small ones and new masters are a word over their heads | 25 against 160 in 45 years with four peoples |
| 4.3 | Fixed: good tools and blessings never made builders faster | the second stroke was only given to trades that count their strokes |
| 4.4 | Every people has three families of languages of 40 to 60 syllables; a culture uses a part of one and makes up some of its own | two families share less than a sixth of their first syllables, and every name of a culture is made of the same parts |
| 4.4 | A daughter language is the mother's with three sounds changed (b → p, g → k …) | one hears where they come from: Dubgorod and Dupgorod |
| 4.4 | Values shift the way of life of a race, they do not replace it; every rule asks `leanOf(culture, value)` | a warlike elven culture is still elven |
| 4.4 | Customs spread only within one people | children come from one people too (4.2), and names of another people would not fit their looks |
| 4.4 | A city breaks with its culture after 15 to 40 years of living apart; at most one break per culture in 12 years and seven living cultures per people | the first new culture appears after 50 to 75 years, a map after 200 years stays readable |
| 4.4 | Kingdoms take the customs of their capital; a city with other customs is a burden of 9 points | revolts now also have a cultural reason, without a rule of their own |
| 4.4 | The map shows people of other customs as specks, by share | a second color per city is worth more than a list |
| 4.4 | A click on the culture map opens the culture, not the city | as on the political map |
| 4.4 | Fixed: on phones the legend of every map lay under the minimap | seen while checking the new legend |
| 4.4 | The test of a burning house lights a second fire if the first one dies down | measured: one fire in three does, before and after this step |
| 4.5 | Eight laws of succession; a law belongs to a culture, comes from its race and values, and may change when a culture splits | the crown of the same family goes elsewhere in another land |
| 4.5 | A house is begun by whoever is crowned without one; its members are rulers, their children and grandchildren | houses stay families one can read; without the limit half a city would be royal after a century |
| 4.5 | Kinship is read from the records (`Person`), not from the bodies | the dead count too: grandchildren and siblings of a ruler can inherit |
| 4.5 | Disputes got three new causes: closer blood, passed over although older, first by the law of one's own city | measured over three worlds: 31 → 24 wars and 14 → 10 revolts in 45 years, but twelve weddings between houses |
| 4.5 | A house that takes a throne from another starts with −11 loyalty and earns it back | otherwise long reigns only ever made kingdoms calmer |
| 4.5 | Children of rulers look for a match in other kingdoms up to 110 tiles away | marriages between houses are rare otherwise, and they are what ties kingdoms together |
| 4.5 | Coats of arms are drawn from the number of the house, in the same 24 colors as kingdoms | no images, and every house looks different |
| 4.5 | The family tree shows at most 90 people: rulers, the living closest to the crown, and everybody in between; the others are counted | large houses have more than 200 members |
| 4.6 | A faith is a name, a seal, a holy city and two or three tenets; every tenet changes numbers other systems already read | tenets that only sound different would be decoration |
| 4.6 | Prophets arise on their own where people long for one (famine, war, a blessing or curse in the sky, a spiritual culture) and by the Revelation power | the god can start a faith, but the world does not wait for it |
| 4.6 | Priests preach at the fire and walk to other cities; every listener is won or not by an itemized `weighSermon` | conversion can be watched, and its reasons read |
| 4.6 | Beliefs also spread by company, slowly, and children take the faith of their parents | faiths survive without priests, but do not travel without them |
| 4.6 | The faith of a crown is the faith of its ruler; a ruler of another faith than the people costs loyalty | the oldest story of religion and power |
| 4.6 | A city far from its holy city grows apart (`strain`) and splits off at 100, keeping the tenets but one | the same rule as cultures and tongues: readable, and slow enough to follow |
| 4.6 | Holy wars need a tenet of the sword, a holy city in other hands or a pious ruler; a lost one may force the faith of the winner on a city | 0 to 8 in 70 years over four worlds: some worlds are tolerant, others burn |
| 4.6 | Wars 23 → 29 and revolts 12 → 17 in three worlds over 45 years, compared with 4.5 | faith is a cause among others, not the only one |
| 4.7 | A plague hatches for half a year to a year before the first cough | people walk about 45 tiles a year: with a shorter one nobody would ever carry it to the next city |
| 4.7 | It travels with people, and in the bales of traders between two cities | the roads of trade are its roads; a refused trader is a reason to close the gates |
| 4.7 | What a sickness takes from somebody is an itemized number of points of health (`tollOf`), rolled when they catch it | the Inspector can say who will die, and why |
| 4.7 | Whoever survives is immune to every fever for life; after 4 to 10 years people have learned to keep away, and it fades | it always burns out, and comes back a generation later: three per hundred years, a third of the sick die, one to eight towns |
| 4.7 | Cities with gates weigh fear, the sick inside and out, and the temper of the ruler, and close them to strangers | a decision with a cost: trade, envoys and weddings wait |
| 4.7 | The dead are a kind of their own after the four peoples, not a fifth race | no city, no census, no news of `a new people` |
| 4.7 | Most who fall to the dead get up as well, with their own name; whoever lays them to rest is remembered (`gravewarden`) | a person can be followed beyond the grave |
| 4.7 | Twenty dead near a city of sixty kill dozens and are gone within ten years, felled or crumbled | a catastrophe, not the end of the world; fire and blessed ground help |
| 4.7 | Once a season was in fact every second season for revolts (150 / 20 ticks is no whole number); mended, and the odds adjusted to 0.24 | the same number of revolts as before, and the rule now says what it does |
| 4.8 | Entries keep facts and numbers; the sentence is made when somebody reads it | names, titles and links are always up to date, and a world of 200 years stays small |
| 4.8 | The weight of an entry is its own table, not the importance of the news | a wedding of a ruler is no message on the screen, but it belongs into the story |
| 4.8 | Every kingdom, city, person, house, faith, culture, plague and dragon has its own story, reached from every name in a sentence | the past is explored by following names, with a way back |
| 4.8 | Beyond 6,000 entries small things are forgotten first, historic ones never | the story of a kingdom always has its beginning and its end |
| 4.8 | An age is named after what weighed most in the last ten years, lasts at least 14, and tells why it has its name | ages come from events, not from the clock; about ten in 200 years |
| 4.8 | A new age has to outweigh what is left of the present one; the same theme never follows itself | no flicker between two themes of equal strength |
| 4.8 | A sentence has two or three forms, chosen by the number of the event; within one story no form follows itself | varied, but the same event is always told in the same way |
| 4.8 | Names of kingdoms are never given twice while there is another one | two living kingdoms of one name made wars unreadable |
| 4.8 | The message of a new age pushes others aside; it gets a button to the Chronicle | it happens once in a generation |
| 4.9 | Whoever has 22 points of renown or more is one of the notable people, and is never forgotten | the list needs no rule of its own: it follows from the deeds |
| 4.9 | What the looks of somebody consist of (age, colors, trade, helmet, metal, fever) is written down when they die (`Guise`) | the portrait of a dead ruler still wears the crown, whoever holds their city today |
| 4.9 | A portrait is put together from the same drawings as the figure in the world, in front of the colors of the kingdom, of the night for the dead, with a golden sun for legends | it looks like its person, and says more than an icon |
| 4.9 | A story of a person begins with their face, what they are known for, their nature and the faces of their family | every one of them opens the next story |
| 4.9 | The Inspector shows the same portrait instead of the icon of the people | one face for one person, everywhere |
| 4.10 | Everybody is counted once per season; of 800 counts every second one of the older half goes | a thousand years fit into the same memory, and the last hundred stay exact |
| 4.10 | The last column of the chart is the living world, not the last count | the chart, the tiles and the counter in the top bar never disagree |
| 4.10 | "Arrived" is what is left of people then and now, births and deaths | nobody comes in any other way, so the numbers always add up; hovering over "People" shows the sum |
| 4.10 | One chart with a choice of what to divide the people by, not four charts | the outline stays the same, so faiths and kingdoms can be compared year by year |
| 4.10 | Seven groups have a color of their own, the banner color they have on the map; names stand inside the layers | red and green banners are hard to tell apart for some, names are not |
| 4.10 | Pointing at a year changes the numbers below the chart instead of opening a tooltip; arrow keys do the same | nothing covers the chart, and it works with a finger and with the keyboard |
| 4.11 | What a decision was weighed by is kept with it as a short text (`because`): in events, weddings, beliefs, reigns, faiths, cultures and wars | asked later, the world would give other reasons than on that day |
| 4.11 | A city remembers what drove its loyalty down | it sinks slowly: on the day of the revolt the bread may be back, and the reasons would speak for the crown |
| 4.11 | "Why?" stands behind the sentence and opens below it, with the same list the Kingdoms panel uses | the story stays readable, and points look the same everywhere |
| 4.11 | Messages show three reasons at most, and none on small screens | there is no room; the Chronicle keeps all of them |
| 4.11 | Small news come one at a time, 12 seconds apart, and one kind again after 30; it then tells what has happened since. From 10× on two messages at once | measured over 60 years: four messages at once 3 % of the time instead of 14, five a year instead of nine; what is left out was called out on the map or stands in the Chronicle |
| 4.11 | One message per war for all armies, battles and sieges; something grave stays until it could be read | a war with three fronts filled the screen on its own |
| 4.11 | A trait can be the very opposite of a parent's, and the Inspector says so | it looked like chance, but it was theirs |
| 4.11 | New sounds only for what changes a whole town or ends forever (hymn, fading, relief) | conversions of single people are heard as sermons and prayers already |
| 4.12 | `histtest` lets four peoples live for 200 years and then reads the whole Chronicle: every page, every link, the order of things, nobody who acts after their end, no war without an end | seventy thousand sentences are too many to read by hand, and one dead link is enough to lose the thread |
| 4.12 | Coronations, the ends of reigns and depositions belong to the story of the ruling house as well | its page told of weddings and its end, but never of its crowns |
| 4.12 | Animals and peoples that appear or die out carry the place where they were seen first or last | the first lines of every Chronicle led nowhere |
| 4.12 | The forms of a sentence take turns instead of being drawn by lot | the same words stood three times in a row, and nobody can count on luck |
| 4.12 | Strings may offer two verbs, "[keeps\|keep]", and the name before them decides | the Riders of Sukkhot "keeps" its word; messages and Chronicle now share one rule |
| 4.12 | A founder, a prophet, and a wedding that binds two houses are told once; cities make no story of their customs in their first year | three lines in a row said the same thing, and the first page of every Chronicle was full of it |
| 4.12 | Messages are reckoned with three lines each, and use the full width on small screens | on a phone a third one covered the name and the close button of the Inspector |
| 4.12 | Ground that is only a little out of date gets 1.2 ms per frame instead of 3; holes and what the player has just changed keep all of it | at 5× something changes everywhere all the time, so the whole allowance was spent in every frame |
| 5.1 | The ground is baked as codes and gets its colors from a table of the season | a season recolors the finished map in a fraction of a millisecond per chunk instead of baking it all again |
| 5.1 | Snow follows one line of temperature with a soft edge, and lies less on what is trodden, plowed or built | it spreads and melts like a tide, and towns stay readable in winter |
| 5.1 | Trees have looks of the season that fade into each other, a third layer when the first snow meets the last leaves; beyond 4,000 trees in view they switch one by one | nothing pops, and a forest seen from afar costs the same as before |
| 5.1 | Every tree has its own days: the last oak turns 13 days of the year after the first, and in lands with a mean above 19.5 °C nothing is shed | a forest that changes color at once looks like a filter |
| 5.1 | Snow on a roof is a sprite of its own above the house | it can fade without doubling the shadow |
| 5.1 | Falling leaves, petals and snow from the trees rest with "Reduce motion" | they are decoration |
| 5.1 | Crops grow by light and by the air of the season: nothing below 2 °C, all they can from 10 to 33 °C, little in great heat; a year's harvest is compared with land of 14 °C and never reckoned below 12 % of it | mild and warm wet lands are the richest, and the cold north feeds fewer people without being doomed |
| 5.1 | Cities plan with the harvest they can expect, settlers value soil by its summers, and where a field brings less than half of what a gatherer finds nobody plows | farmers near the pole reaped almost nothing and starved over it |
| 5.1 | Grass rests in frost and withers on dry ground in great heat; the season itself only gives light | cold was counted twice |
| 5.2 | The hour belongs to the picture: a day lasts 28 seconds of play at every speed, stands still in a pause, and never touches the simulation | a year of 30 seconds has no room for days of its own, and at 25× the light would flicker |
| 5.2 | Lamps brighten a map of light; the picture is multiplied by it once, then what shines by itself is added | the ground near a lamp gets its own colors back instead of a colored fog |
| 5.2 | Lamplight is painted per chunk and only when one of its lamps changes; by day there is one flat fill at most | the cost follows the chunks in view, not the thousands of lamps, and noon is almost free |
| 5.2 | Every lamp has its own minutes: on at dusk, most off again in the night, forges and torches longer; in a siege all walls burn | a town that lights up window by window looks inhabited |
| 5.2 | Thematic maps fade the light back to neutral | their colors have to fit the legend |
| 5.2 | No sun or moon in the top bar; the console command `daytime` holds the hour | narrow windows are tight, and the picture tells the hour |
| 5.2 | Slow machines do without the lift of the shadows and without fireflies | both are the first things nobody misses |
| 5.3 | A front needs about half a year to cross a small world and four fifths of one to cross a large one | faster, and the rain over one place is gone before it is noticed |
| 5.3 | Clouds, rain and thunder are coarse maps of 4×4 tiles painted by the fronts; shadow, sky, sound, fields and fire only read them | one sky for eyes, ears and simulation |
| 5.3 | Snow of a front is a layer of its own on top of the snow of the season, and trees and roofs whiten under it | the snow of the season stays a pure function of the climate |
| 5.3 | Dry lightning comes only from thunderstorms with little rain | wildfires have a cause that can be seen coming |
| 5.3 | Bolts of a storm have 0.4 of the light and sound of a bolt from the player | they are frequent, and the hand of the god stays the strong one |
| 5.3 | Clouds fade out between zoom 3.4 and 6; close to the ground their shadow, grey light and rain remain | nothing hides what the player looks at |
| 5.3 | Fog lies in valleys and along rivers from the end of the night into the morning, and lifts with the sun | it belongs to the hour, so it stays out of the simulation like the hour |
| 5.3 | Snowfall makes no sound; a storm that hits a town is told once, the first snow once a winter | quiet news |
| 5.4 | The dial moves the air of the whole world at once, biomes follow at 2.5 °C per year, tile by tile | snow answers the same moment, forests die and grow within years: "biomes shift gradually" |
| 5.4 | Ice Age (−4 to −13 °C, 12 years) and Heatwave (2 years) come and go along a curve, one of a kind at a time, and stack with the dial and with ash | a sudden step would look like an error, and causes stay readable one by one |
| 5.4 | Berries ripen above 6 °C only, and nobody digs roots under deep snow | in the first version an ice age fed everybody on berries at −15 °C |
| 5.4 | When a city has starved for most of a year because of its climate, its people leave together for a better place, or for nowhere | "people feel it": without it they stood in the snow until the last one was dead; armies and raids are never pulled out of the field |
| 5.4 | Droughts are regions with a middle and an edge, dry the fields and the grass, and come with heat far more often than by themselves | a whole map without rain says nothing about places |
| 5.4 | Floods follow the river: high water runs down its course, spreads by height and distance, leaves silt that makes fields more fertile | a circle of water would not be a flood, and a reason to settle at rivers remains |
| 5.4 | No rain falls over a drought, hot years have fewer clouds, and a cloudburst over a strong river can bring a flood | one weather: nothing of it happens beside the others |
| 5.4 | Famines, floods and abandoned cities say in the Chronicle what the weather had to do with it | a famine without a reason is a number |
| 5.4 | The brush panel shows what the size means ("−7 °C", "crater 9 tiles", "26 tiles") through `gauge`, and the dial of the world is a `dial` of its power | size 1–20 means something else for every disaster |
| 5.5 | One quake ruins at most 42 % of the houses of a city and turns over one hearth in sixteen houses | a town must stay readable as a town |
| 5.5 | Quakes under the sea raise no wave | a wave that floods coasts needs a water simulation of its own, and floods come from rivers (5.4) |
| 5.5 | Lava leaves the crater through two to four winding furrows, and only thick fresh lava is one closed glow | lava all over the cone hid the mountain |
| 5.5 | Heights that lava leaves behind are laid in batches, rivers follow now and then and once at the end | recomputing the waters for every tile would stop the game |
| 5.5 | A click on a sleeping volcano wakes it; its own eruptions come once in many years | a second cone on the same spot would be nonsense, and a volcano on the map stays a threat |
| 5.5 | No snow lies on hot, scorched or ashy ground, and only thick fresh ash still glows | new rock turned white the moment it set, and fallen ash looked like embers |
| 5.5 | Basalt weathers to soil over decades, faster near green land | new land is worth waiting for |
| 5.6 | A tornado hurts by the fall and by what it tears down, not by itself | physics decides who survives: some are set down softly in the next meadow |
| 5.6 | It drags everybody toward it from three radii, lifts them on orbits that widen with the height, and flings them out; walls resist, houses lose pieces, trees fall in the sense of its spin | the first one circled on the spot and hardly lifted anybody |
| 5.6 | By themselves tornadoes fall out of thunderstorms only, small ones, about once in ten years on a large world; a blizzard comes only when it is called | the sky announces them, and they stay an event |
| 5.6 | People and animals fear it through the same `Heat` as fire and dragons | one fear, one flight |
| 5.6 | A blizzard is a front of the weather: slower, colder and denser than others, for 32 to 48 seconds | clouds, snow, melting and the news of the sky work for it without a second machine |
| 5.6 | It takes health from whoever is outside, less in furs, among trees and at the fire of a town; people go home and stay there | it can be survived, and the reason why somebody did not is visible |
| 5.6 | Dead of cold are a cause of death of their own | statistics and tales name it |
| 5.7 | Boats are bodies of their own (`Fleet`), and what a boat does on a trip is a `Duty` | the next steps add trade, war and landings by adding duties, not machines |
| 5.7 | One flow field per harbor or shoal on a coarse chart of the sea, worked out in slices | all boats bound for one place share it, and no frame has to wait |
| 5.7 | The first dock comes with 13 people, or with 7 who go hungry, before the quarry | the sea feeds small towns, and what comes later needs harbors early |
| 5.7 | Boats are drawn from points in space in 16 headings, baked when they are first seen, 2 ms per frame at most | they look right from every side, and a fleet that comes into view does not stall |
| 5.7 | Large ships row against the wind | an army that never arrives is no army |
| 5.7 | Fishers go home before a thunderstorm or a blizzard and stay there; a storm wears down who stays out, a tornado breaks what it meets | the weather belongs to the sea as well, and a boat that is lost has a reason |
| 5.7 | The sea does not freeze | rivers and lakes do so only in the picture, and a dock that rests for a season would starve its town |
| 5.8 | Two journeys within 8 years open a route; single traders stay as they were and are what opens it | nobody plans a route, it grows out of a habit, and small towns still trade as before |
| 5.8 | On a route people also buy what they do not lack, as long as the others have clearly more of it | with needs alone goods move only in a crisis, and a route would fall asleep in good years |
| 5.8 | The gold of a route is itemized (market, age, distance, kinds of goods, roads, friends, open sea) and fades to nothing as a town reaches 8 + 0.32 per head | the card can say why, and routes cannot make a town rich without end |
| 5.8 | A plague, a siege or a blockade closes a route for up to 4 years; war, a grudge, three robberies in 5 years, 7 idle years, a lost way or harbor or a dead town end it | what closes and what ends are different stories, and both can be read |
| 5.8 | The leader of a caravan is a real trader, up to two more people of the town walk along, pack animals are drawn in the leader's trail and are no creatures | several are seen to travel together, and the count of beings does not grow |
| 5.8 | Raiders and armies at war take everything a caravan has, the animals too; the people go home | a robbery hurts and is remembered, without killing off the few traders of a town |
| 5.8 | Towns on other land are partners only by ship, no farther than 210 tiles as the ship goes; on the same land a ship sails if the way is a quarter shorter | beyond that crews starved on the way; a ship should not compete with a good road |
| 5.8 | A trade ship needs a finished market at home, takes bread for the real way there and back, and waits in port during a storm | before, hulls lay on the slip for 5 to 24 years, and ships drifted because their crews had starved |
| 5.8 | Trade improves an opinion by 1.5 per route and 0.25 per year of its age, 10 at most | steady and small: it can tip a close decision, not undo a hatred |
| 5.8 | The Trade map colors a line by its best good and gives width and a number to its worth; goods have map colors of their own | tools, weapons and stone are nearly the same grey in the stores |
| 5.8 | News only for the first route between two kingdoms, for robberies, and for the end of a route of 12 years or more | a large world opens a route every year or two |
| 5.8 | Statistics got three numbers (routes, traded a year, trade ships), no curve | it is one more row, and a curve would need a history of its own |
| 5.9 | An army that crosses the sea stays an `Army` with a `voyage`; from the beach on it is like every other army | battles, sieges, conquest and peace work over there without a second set of rules |
| 5.9 | Soldiers sit in the boats as real people | when a transport goes down, those who drown are missing at home, and those who swim ashore have a story |
| 5.9 | A `Lane` (port, sea road, beach, walk) is worked out in slices for each harbor of a kingdom; no lane = no war over there | without harbors everything stays as it was, and rulers weigh the real way, not the straight line |
| 5.9 | "The waters between them" is a cause of war of its own, up to 18 points like a border, weaker the wider the water | neighbors quarrel over a border, and nothing did that for two shores: strong rulers knew the way over the sea and stayed at home |
| 5.9 | The ruler asks for ships first, and the army is called when they are ready; after 2.5 years it goes with what there is | nobody waits on a pier for years, and a poor harbor can still make war |
| 5.9 | The slip belongs to the war before it belongs to the fishers, and more hands are called to it | a small harbor needed six years for one transport |
| 5.9 | At sea ships ram and shoot, nobody boards | ramming can be read from above, a fight on two decks cannot |
| 5.9 | Warships look for their crews in the city each time, half of them soldiers | a navy costs the hands of a town, and nobody sits on a ship for life |
| 5.9 | No fleet puts to sea in a storm; it waits up to 90 seconds with everybody on board | the weather belongs to the war as well |
| 5.9 | Two people stay with every boat on the beach. If they fall, the army takes the boat back when it returns, unless the wind has it | a beach is worth attacking, and an army is not lost for two arrows |
| 5.9 | Whoever is left on a foreign shore asks for shelter in a town after 40 seconds, or founds one with at least six | nobody stands on a beach forever, and some colonies begin with a defeat |
| 5.9 | A battle at sea weighs as much in the Chronicle as it has cost; a sunk fishing boat is a small line | many small fights must not drown the great ones |
| 5.9 | `wartest … sea` sets two peoples on each side of a sea and asks one question: does somebody take a city over there? | the old `wartest` looks at one land, and its question stays as it was |
| 5.10 | The ear looks at what is in view every half second (`Scene`), and pure functions turn it into loudness (`levelsOf`) and chances (`chanceOf`) | the same place sounds the same for everybody, and tests can compare hours, seasons and weathers without sound |
| 5.10 | Every hour, season and weather has a sound of its own: dawn a chorus of birds and the rooster of the town, noon in summer cicadas, warm nights crickets and frogs, autumn dry leaves and wild geese, winter crows and a thin howl | season, hour and weather can be told with closed eyes |
| 5.10 | Snow makes no noise, it takes noise away: a low-pass filter over all that sounds outside closes with the snow in view | this is how a winter morning sounds, and it costs one filter |
| 5.10 | The sky changes how the music is played, not which music: a box an octave higher by night, more notes at dawn, a low tone under dark clouds, bells of ice in snow | the season keeps its mode, and no loop has to be cut |
| 5.10 | News of the weather stays small news: only what has done harm, and the first snow | in 20 years a player at 1× reads one message every ten seconds, and one in six is about the sky |
| 5.11 | A day lasts 24 seconds now, not 28 (see 5.2) | at 1× a year takes 30 seconds; with days nearly as long, a season fell on the same hour for years: whole autumns were only seen by night. Now the hour moves on by a quarter of a day from year to year |
| 5.11 | The first step down of the adaptive quality also turns the frosted glass of the panels into plain dark glass | without a graphics card the blur costs more than drawing the world: measured, 8 of 9 ms per frame of the compositor. The design names 0.96 opacity as the fallback, and side by side the two are hard to tell apart |
| 5.11 | The shade of clouds is painted with one pixel for about 3.5 of the screen; pages for sprites baked during play are small, and sprites go there forty at a time | both were the largest hidden costs of a frame: a browser copies a whole canvas when something is added after it has been drawn from |
| 5.11 | River water thins out into the sea with the same dither as everything else | it ended in a pale disc with a hard edge |
| 5.11 | In a window lower than 860 px only the latest message says why; the Chronicle knows the rest | three long messages reached down to the minimap |
| F.1 | The wind field is linear in the prevailing wind: two maps (from the west, from the north) are solved once, every wind is their sum | A Poisson equation per tick would eat the budget; this gives lee sides and fast ridges for the price of two multiplications |
| F.2 | Only water above the everyday level is simulated, over a list of wet tiles | A calm world costs nothing, and floods come out of rain and thaw instead of a die |
| F.3 | Waves live on cells of 4×4 tiles and hold energy, not shapes; the picture draws crests out of it | A sea of single waves would need every tile every tick, and nobody could see the difference from above |
| F.4 | Loose things are one pool with an upper bound; the oldest make way, what sleeps costs nothing | Wreckage must pile up without ever slowing the game down |
| F.5 | What slides comes to rest as real height of the land | Then dams, lakes and bursts need no rules of their own |
| F.6 | A great storm is one body that drives wind, rain, waves and surge; its toll names which of them did the harm | So the player can see what killed whom |
| F.7 | A great wave is a lump of water in the same solver as floods, no effect of its own | It runs around islands, up rivers and over dikes without special cases |
| F.7 | A slide makes news as a wave only from five times the smallest splash on | There were three in a year, and none of them had wetted anybody |
| F.8 | The bells do not ring at the first flood of a town | Nobody can know the signs of what has never happened; the second one costs less, and that is the story |
| F.8 | Harm by water needs a threshold of depth × speed² for the first blow | Without one, every brook in spate drowned people and worlds lost a third of their population against Phase 5 |
| F.8 | Alarms are short, rest afterwards, and need a higher river where nobody has died yet | Towns that ran uphill at each spring thaw starved on their hills |
| F.8 | Farms and docks count neither for the mark nor for the dike | Fields belong into the floodplain; a ring around them would be endless |
| F.9 | A flood tells what its valley looks like only when that is remarkable (burned, felled, died back, full) | A cause that is always there explains nothing |
| F.10 | `forcetest` compares the waves of the whole sea with what the wind of the last seconds should have made of them | Waves need ten seconds to grow and thirty to fade, and fronts carry winds of their own: a single place at a single moment says little |
| F.10 | Short steps of the water belong to great waves (`WATERS.hurries`), everything else keeps to long ones, and `regear` keeps the energy of the waves when the length changes | The step used to follow the deepest water on the list and changed all the time; each change pumped energy into the sea, which rose from 0.4 to 2.5 m with nobody touching it |
| F.10 | The sea has no thunder wind of its own; squalls over water are a part of `Air` | Two winds for one storm: trees and ships felt another one than the waves, and `forcetest` saw a sea that did not follow the wind |
| F.10 | High water repaints the ground like growing grass does, a little later; only a great wave repaints at once. Crests are drawn by the box they fill, and the map behind the minimap is colored chunk by chunk | Rain on a whole valley asked for up to 27 chunks per quarter of a second, and the crests alone cost 3–6 ms per frame without a graphics card |
| F.10 | A river takes twice the everyday rain before it rises, puddles dry faster | In a wet year up to a tenth of the land stood under water for months: that made floods common, cities poor and the calculation dear. There are still one to four floods a year, most of them small |
| F.10 | At most 150 ice floes on the largest world | The thaw filled all 800 places with ice, and a storm had none left for logs, planks and roofs |
| F.10 | Castaways look at the five nearest cities on the same land; swimmers and those who stand on ice look for the shore every six checks | Searches for a way that does not exist cost up to 180 ms in one tick |
| F.10 | Most builders work on an open dike before houses, one turn of work reaches three tiles, and a dike closes without the places nobody can get to | In ordinary worlds dikes grew by 10 cm a year and never closed; now they take three to eight years |
| F.10 | `World.bank` keeps what was heaped up, and the picture draws it as a bank with a lit side, a shaded side and turf on top | A dike is one or two meters high: real for the water, but nobody could see it in the shading of the land |
| F.10 | A step of everyday water is done in two halves in two runs, and the swell of a flood lasts 48 ticks instead of 45 | The work no longer falls on one tick in four. 48 ticks are twelve whole steps: with 45 the last one came too late to be filled up |
| F.10 | Where a wave runs into a sea that a storm holds up, the water of the surge is booked as risen from the sea | It used to turn into real water that nobody had counted, up to one percent of all; now the books of eight years differ by less than 0.01 % |
| G.2 | Rivers move by tiles, not by pixels, and only on ground no god has shaped | The whole game reads rivers from tiles; what the player has drawn must stay as drawn |
| G.2 | Nature's count of the waters is worked per tick in slices, and wishes that can wait are met together (`land.owe`) | It must not depend on the frame rate, and one count costs 90 ms at size L |
| G.3 | The sea level is a uniform shift of all heights | Everything in the game measures from the water line, so `SEA` can stay a constant |
| G.3 | Land raised in the sea lifts the level, but 60% of it is taken up by the sinking floor | Isostasy; otherwise one new island would drown every coast |
| G.3 | High water that runs over a beach is no flood | Otherwise every tide would be news, and cost as much as one |
| G.4 | Currents are part of the climate from the first day of a world | The same latitude is warmer on one side of an ocean: biomes should show it. Generated worlds look a little different from before |
| G.5 | Lows are read from the fronts of the weather, only highs live on their own | One weather, not two: what the barometer shows is what falls from the sky |
| G.5 | Dust and smoke are fields that drift, not objects | They go where the local wind goes, around mountains too |
| G.5 | Lightning needs charge that warm ground builds up; the mean number of bolts stays | The balance of forest fires of phase 1 has to hold |
| G.6 | Day and night are worked out per material for the Inspector only | A day passes in the picture, not in the sim: its warmth would be noise there |
| G.6 | Water freezes by its own warmth and by that of the air | A lake freezes weeks later than a puddle, and thaws later |
| G.7 | A fire whirl is a tornado made of flames | It has the same physics; a second engine would only be a copy |
| G.7 | Creatures and people flee from thick smoke, not only from flames | They leave before the fire is there, which is what the wind tells them |
| G.7 | A settlement may be founded by a party whose home has since fallen: the proof of the Chronicle allows it | It happened in a test world, and it is a good story |
| G.8 | Bridges and ice carry a load in the same unit as bodies; ice by the square of its thickness | A herd that breaks in and an army that breaks a bridge follow from the numbers, not from a dice |
| G.8 | A trunk falls between the wind and the fall of the ground | Both push it; the picture knows only left and right, the loose log goes the real way |
| G.9 | Dunes after Werner (1995): slabs of sand on a layer of its own, not in the heights | Real dune shapes from three rules, without a recount of the waters for every slab |
| G.9 | Ground water measures against what a place gets every year, and gets used to a new climate in nine years | Before, the wells only ever filled, deserts shrank and swamps grew in every world |
| G.9 | Mud needs feet and rain, and shows in the picture | A wet meadow is no mud; one sees where many walk |
| G.10 | Dust of a star is a clime of its own; `Veil.dim` takes light from crops and grass and also counts the ash of volcanoes | One place decides how dark it is; harvests, hunger and exodus then follow through what already exists |
| G.10 | Only craters from radius 7 on darken the sky, and several stars get no colder than 12 degrees | A small star is a tool, a great one an epoch; the world must survive a player who throws ten |
| G.10 | The shock wave travels (34 tiles per second) and fells trunks by the same rule as a gale | What stands sheltered in a gale stands here too, and one sees it run over the land |
| G.11 | Nine new maps in one file `PlanetMaps`, painted by the machinery of the force maps; the menu has four groups | No second map engine; 26 maps in one flat list could not be read any more |
| G.11 | `Hazards.hazardsAt` tells chances within a hundred years, from the state of the world and not from a dice table | The map of perils, the inspector and tests ask the same function, and what a player changes changes the map at once |
| G.11 | Firmness of the ground also decides how hard a quake shakes a house | A map of something that has no effect would be decoration |
| G.11 | The cut follows the middle of the view, and is not to scale; the readout names layers and depth | One can fly along it; a true scale would show a line for the land and nothing else |
| G.11 | Key for the cut: Shift X | X alone belongs to the second tool of every bar |
| G.12 | Ages are an own mode, not a faster clock: the plates carry whole continents, rivers cut with an implicit step, then the pipeline of world making gives the land its climate, rivers, woods and herds again | A step that is stable for any length of time makes a million years cost seconds; the rest is code that is tested already |
| G.12 | Peoples, towns and their Chronicle do not outlive a leap; the question says so and the new Chronicle begins with it | Nobody could simulate forty thousand generations honestly, and to pretend would be a lie |
| G.12 | The longer the leap, the fewer tiles per year the plates move (5, 14, 34, 72 beats) | In a year of play plates already move faster than real ones; at that pace nothing would be left to recognize after ten thousand years |
| G.12 | The water of the sea is kept: when its floor changes its shape, the coast moves | The same law as in play (G.2) |
| G.12 | The calendar has an offset instead of huge ticks | Every table that keeps ticks stays as exact as before |
| G.12 | Nobody builds, sows or settles below the line of the spring tide; the tide itself is 2.0 instead of 2.7 thousandths high | Before, tides put houses at the shore under water twice a day, and doubled what the water costs |
| G.12 | Towns watch other places of their river when it has moved, and wait longer after alarms that were for nothing | A post that had become a pond rang the bells for ever |
| G.12 | The mark of the highest water and the dikes go along when the level of the sea shifts all heights; a ring that is only too small for the town is renewed every nine years, not every three | Dikes were heaped up again and again without a new flood |
| G.12 | Dust, smoke, snow and lasting fog are drawn only in the part of the view where there are any | Dust anywhere in the world cost a picture as large as the screen, every frame |
| S.1 | Characteristics lie next to the traits of Phase 4, they do not replace them: a trait is a gift with fixed effects, a characteristic a leaning that life changes | Nothing that was built on traits breaks, and two brave people still differ |
| S.1 | An aim changes weights in systems that exist (trades, zeal, talk, courtship, claims, unrest), there is no second brain | One place decides what somebody does, so the reason shown is always the real one |
| S.1 | Everybody thinks about their life once in 120 ticks, in 12 turns; memories are at most a handful per person | with 2,200 beings minds cost less than 0.06 ms per tick |
| S.2 | A household and a surname are two records: the household lives and ends, the name goes on | "One family for ten generations" is a line, "one purse" is a household |
| S.2 | Property is divided by the law that hands on the crown: one heir where one child rules, equal shares where the best or the elected rule | Customs of one people fit together, and no second list of laws is needed before S.7 |
| S.2 | Purses are counted in worth of grain and only move between people until S.3 brings wages and prices | Nothing shown is made up: dowries, estates and halves add up already |
| S.2 | S.1 and S.2 are one commit | S.2 began while the checks of S.1 ran; both touch the same records |
| S.3 | Money is counted in worth of grain everywhere, only its names and rules change with the age (`MONEY`) | One number can be compared over centuries; the Inspector writes it in the money of the place |
| S.3 | Private are houses, workshops, smithies, farms, markets and banks; hall, temple, stores, mines, walls belong to the town | Families need something to win and lose, a town something nobody can sell |
| S.3 | The new buildings stand before the wall in the list, bread behind the other food | Ranges stay ranges; there are no saves yet that could break |
| S.3 | Hungry towns get no workshops | The first runs built weaving houses while people starved |
| S.3 | Trading companies come with S.9 | They need treaties and news between states |
| S.3 + S.4 | One commit for both steps | Prices need shops and quarters need purses: apart, both would have been half a thing |
| S.4 | Of the forty buildings of the wish, those that serve town life come now; stables, ports and inns with S.5, courts and treasuries with S.7, schools and abbeys with S.8, castles and arsenals with S.10 | A building without its work would be scenery |
| S.4 | Quarters grow from tastes (`TASTE`), not from zones | Every people and every ground gives another plan, and no two towns look alike |
| S.4 | Seven ranks at 0, 10, 25, 42, 70, 110 and 200 people | A world holds 3,000 people: with true numbers nothing would ever be a city |
| S.4 | Towns that care for their people lose fewer of them to sickness, dirty ones more | It gives sewers a reason that can be watched, and big towns a price |
| S.5 | Horses are a species *and* a good | Wild herds can be watched, hunted and used up; in the stable they are counted like tools, so trade, prices and theft work without new rules |
| S.5 | `horse` was put before the peoples in `SPECIES` | Animals stay in one block; nothing is saved yet, so no world is lost by it |
| S.5 | Riders are three fifths faster, not four times | At true speed they would jump from town to town, and nobody could follow them with their eyes |
| S.5 | Mules carry half as much of bulky goods | Without it a caravan of mules held all a town could need, and carts and bridges had no worth |
| S.5 | People and horses wade through rivers, carts do not | A lost bridge has to be felt, but it must never cut a town off for good |
| S.5 | The four kinds of boats became roles, the ten designs models | Orders, crews and war at sea stay as they were; only what is built changes with the age |
| S.5 | Without a shipyard towns build what they built before | A town that has lost its yard falls back, and does not stand still |
| S.5 | Inns and posts come with S.9, guns of ships with S.10 | They carry news and fire: both have their own step |
| S.5 + S.6 | One commit for both steps | The full suite takes twenty minutes: one run for both, and nothing is less tested |
| S.6 | Class belongs to a family, not to a person | People live from one purse and marry as a house; a child of peasants who learns a trade begins a family of its own class |
| S.6 | A noble name goes to one child | When all children inherited it, four in ten people were noble after seventy years |
| S.6 | Scholars are the healers and thinkers there are; officials come with the offices of S.7 | A class nobody can belong to is not shown |
| S.6 | Clans are lines that have grown, no new kind of being | Surnames, trees and inheritance of S.2 carry on; a clan that shrinks is a family again |
| S.6 | Feuds need blood, but a hot head may shed it first when a rival is hated enough | Hatred alone would fill every town with feuds, blood alone happened once in seventy years |
| S.7 | The form of rule is what fits best for years, out of fourteen, by points everybody can read; none is reached by a date | No history is written beforehand, and "Why?" has an answer |
| S.7 | Laws are three or four choices on ten questions, not free texts | Each of them does something that can be felt in the fields, on the roads and in the ranks |
| S.7 | Inheritance laws are kept apart from the customs of succession (`STATUTES.heirs`, `LAWS`) | One is about farms and shops, the other about crowns; a land is only divided where both agree |
| S.7 | Councils are real people with seats and votes; small realms under 20 people have none | A vote of nobody is no vote: there the ruler decides alone |
| S.7 | Clerks of a court, a treasury and a governor's house are a trade; judges, treasurer and governors are chosen from everybody who fits | An office is an honor, the work behind it a job |
| S.7 | Plots are shown to the player as soon as somebody whispers | A god hears everything; only the ruler does not know |
| S.7 | Diplomats and spies come with S.9 | They work between states |
| S.8 | Customs are choices with reasons that can be read, not hidden numbers | "Why do they live under turf?" has an answer: cold winters. The card of a culture names the three strongest reasons |
| S.8 | Clothes follow crown, trade and wealth as before; they are no custom of their own | People are nine pixels tall and wear the color of their crown. A custom nobody could see would be a fake |
| S.8 | Property is a matter of law (S.7), not of custom | One question should be answered in one place |
| S.8 | The savior's cult needs three rescues half a year of danger each, by a power that fits | Rain on dry streets is no miracle. Lightning on besiegers is |
| S.8 | A kind of faith changes only by reform or schism | Gods do not change overnight; whoever changes them earns a line in the Chronicle |
| S.8 | A faith's sign on roofs is a ring on a rod, the same for all | No faith of this world looks like one of ours |
| S.9 | Allies are called by beacons and answer at once; only news of a crown's own towns needs a rider | Two chains of messengers for one war would delay every battle by a year without being visible |
| S.9 | A protectorate is the promise of protection; a sphere of influence is the land a pact of peace keeps free of settlers | Both do something on the map instead of being a word |
| S.9 | Peace congress = the peace of a coalition: towns taken by force go back to whom they belonged | It follows from what happened, and nobody has to be moved to a table |
| S.9 | Printed news comes with the printing press in S.11 | Without a press there are no newspapers |
| S.9 | The player reads what spies did, crowns do not | A god sees everything; the crowns only learn what they find out |
| S.10 | Bread and shots travel as a stream with an openness, not as single carts with drivers | Every army would need a dozen more people on the roads; the line can be cut all the same, and the card says by whom |
| S.10 | Rulers and heroes are never taken captive | A crown in a cell would need regencies and a second kind of war; they have the best horses |
| S.10 | Powder is part of the weapons in store, not a good of its own | One more good in every store and on every route for one age only |
| S.10 | Elves and orcs get pikes, lances and guns that look the same as everywhere | What an age gives belongs to all; their own weapons stay in the hands of everybody else |
| S.11 | Twelve fields with eight steps each instead of one ladder of ages; the age is the sixth best field | Two peoples can be ahead in different things, and an age still means something |
| S.11 | An age once reached is never taken back, only fields fall | Looks, names and laws of a whole people should not jump back and forth over one lost art |
| S.11 | What is learned from others is a line in the records, not an event | Hundreds of them in a century would bury what matters |
| S.11 | The numbers of ages in all configs moved from five to nine (0, 3, 4, 6, 8) | No save exists yet; old and new ages begin at about the same time |
| S.11 | A capital builds a school when a discovery waits for it, even where learning is a matter of the family | Otherwise the law would stop a whole people at the fifth step for good |
| S.12 | Plates hold towns, not kingdoms, and each town its kingdom, culture and faith | One plate serves all four maps, and nothing has to be drawn twice |
| S.12 | The atlas shows the coast of today under the borders of the past | Land moves little; a second picture of every coast would cost ten times the memory |
| S.12 | The atlas is played by publications of the interface, five pages a second | No timer is needed, and the world may go on meanwhile |
| S.12 | One map of illness instead of one of plagues only | A cough and a plague look the same to a town that has to feed them |
| S.12 | Horses die one by one, by chance, instead of by shares of the herd | A town with one or two of them lost a tenth of a horse every season and never owned a whole one |
| S.12 | One trade with several roofs goes where its hands are wanted most (`bestPlace`) | A carpenter sat at the saw or before an empty bench for life; now they build carts once there are boards |
| S.12 | Markets from 26 people on, wainwrights from 30 and only beside a sawmill, sooner where there are horses; a sawmill gives 12 boards for 7 logs, a wainwright two carts at a time, without iron, which most towns lack | Trade began around year 30 and carts were hardly seen within the first century |
| S.13 | One more step than planned | Compared with the wish at the end of S.12, towns felled woods and emptied mines but did nothing with water |
| S.13 | A canal is a line in the ground (`World.ditch`), not a small river | Rivers follow from rain and relief; a second kind would have to be kept out of floods, boats and bridges |
| S.13 | A canal needs a river that lies high enough: 2 m of digging, and 1.3 m more with every age of farming | Water runs downhill here as well; wheels and pumps come with time |
| S.13 | Reservoirs only after a canal has failed once | People build for the bad year they have seen |
| S.13 | A crown borrows from the richest house of its land, at most three times at once | Towns and families had debts, states did not; a rich house now has a hold on the throne, and wars can be paid for years later |
| S.13 | A bankrupt crown loses its name for years, not its land | Lenders are its own subjects; authority falls, merchants and nobles are angry, and from there the known ways to a revolt lead on |
| S.13 | No building of their own for the exchange, the dry dock, the coach and the town square | Banks and companies trade shares, shipyards mend ships, post riders carry news, and every town grows around its fire: a second house would be scenery |
| S.13 | The rows about a dike stand on the card of land, not of water | They were asked for at tiles of rivers, where no dike can be |

## Known limitations

- Verified in Chromium only. Firefox and Safari are expected to work but have not been tried.
- A large world takes 1.0–1.8 s to create here, but up to 2.4 s while other programs keep the processor busy.
- Performance was measured on a CPU-only machine at 1280×720. Nature alone, 512² at 10× with 1,600–2,400 animals:
  58–60 FPS. Four peoples at war at 5× with 2,100–3,100 beings and up to 80 people in armies: 56–60 FPS once the quality
  has adapted, which takes up to three seconds after a change of view. The speed of this machine varies: one run with
  3,000 beings gave 51–54, and well above 3,000 single views fell to 43. In Phase 4 the same views gave 60 on the quiet machine with 2,500–2,800
  beings, and 49–59 while other programs were running. About 45 FPS with four blurred panels open and far less at 1080p and 4K, because every pixel is
  drawn without a GPU there. To be confirmed on a real graphics card.
- Phase 5, a full year at 1× with weather on the move, days and nights and 2,950–3,200 beings, 512²: 57 FPS from far, 58 from
  the middle, 56 from close by; single seasons with a thunderstorm in view 52–55. At 5× with 2,500–2,950 beings: 55–57,
  but 40–48 in a thunderstorm at night, because the light of the night covers the whole picture (about 4.5 ms per frame
  without a graphics card), and with the processor of this machine running a third slower at the time.
- World of forces, the built game on the same machine without a graphics card, 1280×720, 512²: with 2,500 beings at 5× 36–50 FPS where the game
  without this chapter gave 57–59 in the same hour, so the goal of 55 is missed there, most of all in years of great floods. With 2,500 beings
  at 2× 49–57, with 3,000 at 1× 50–59 (before: 60), so that goal is met only in calm years.
- The deep world, measured in the same hour as the build before that chapter, same machine without a graphics card, 512², 1280×720: with 2,500 beings
  at 5× 38.6 FPS near by and 38.0 for the whole world (before: 35.1 and 34.2), with 3,000 beings at 1× 53.8 (before: 52.2). So the chapter costs
  nothing that can be seen, but the goal of 55 at 5× is still missed on such a machine. A tick costs about 1 ms more than before.
- The world has become harsher: over 21 years on three worlds with three throws of the dice each, towns have 224 ± 10 people where they had 247 ± 10 before the chapter.
- The age of peoples, measured in turns with the build before it, same machine without a graphics card, 512², 1280×720: with 2,500 beings at 5×
  39.3 FPS near by and 31.8 for the whole world (before: 36.9 and 31.7), with 3,000 beings at 1× 54.7 and 47.4 (before: 55.0 and 48.0). The chapter
  costs nothing that can be seen; the goal of 55 at 5× is still missed on such a machine.
- Two worlds lived for 300 years without a fault (about 3,000 people in 60 towns, 20–24 kingdoms, 130 MB). Nobody limits the number of people, so old
  worlds outgrow the 2,500 beings of the frame budget: a tick costs 7 ms at 3,800 beings and 10–11 ms after 300 years here, and high speeds then
  run slower than their number says. A thousand years were not tried in one go.
- Ages: the towns, peoples and stories of the old world end; a leap cannot be undone. Continents break along straight seams now and then,
  because plates are large and few; a million years on a large world take about ten seconds here.
- Towns on different islands seldom trade by ship before year 60 on a default world, because most of its peoples share one land;
  worlds of islands (`archipelago`) show it earlier. In `wartest 6 80 sea` a kingdom takes a city beyond the sea in 4 worlds of 6.
- The first look at a foreign shore can cost a single tick of 5–24 ms, when a city's field of ways is built for it.
- With the performance overlay, a menu, a legend, the brush settings and messages all open at once, panels
  overlap on windows narrower than about 1000 px; every one of them can be closed on its own.
- Sound was checked by measuring it (levels, clipping, voice limits, what plays when), not by ear, so the
  balance between music, ambience and effects may need a listener's correction in `config/audio.ts`.
- The two lightest steps of the wool ramp almost coincide, because highlights stop at `#fff6e0`.
