# Sendy art direction research

December 2026. Principles from well-regarded board, dice, card and diorama games, applied to Sendy.

**How this was made, and its limits**
- Web pages could not be opened from this session (outside sites are blocked), so sources were read as search extracts, not full articles. Read a linked page before quoting it.
- No credible frame-by-frame breakdown of a current mobile dice game's lighting or camera turned up, and no 2026 release stood out as the visual benchmark. Evidence is therefore mostly from diorama, card and board games with documented art thinking.
- "Seen in Sendy" comes from running the existing build in `out/` at 390 x 844 (software rendering, 1x pixel density) and reading the code.
- L\* is lightness, 0 black to 100 white, calculated from the hex values. Light settings, palettes and prop lists are my proposals. None has been rendered yet.
- Principles only. No game's characters, layouts, art or branding should be reproduced.

## 1. What to fix first

1. **The golden hour vanishes once play starts.** The lobby has a sunset sky. The board view looks down at 47 degrees, so the backdrop is flat dark green lawn. Paint the time of day onto the ground, table and shadows, because that is what players look at.
2. **The light is midday, not evening.** The sun sits about 49 degrees up, near white, with a strong even fill (hemisphere 1.05 plus environment 0.55). Lower it, warm it, cut the fill and cool the shadows.
3. **Red and blue tiles are the same grey.** Red is L\*45 and blue L\*36, with only 1.4:1 contrast between them. Separate tile types by lightness and shape as well as hue.
4. **The cream risers and bulbs compete with the tiles.** Seven bright bands sit at the same lightness as the white tiles. Quiet them.
5. **The UI belongs to another product.** Flat pure-white panels sit over a lit wooden world.

## 2. Principles

### Lighting
- **Warm key, cool shadow.** The hue gap gives depth without extra brightness contrast. Environment artists describe warm highlights against cool shadows as reinforcing depth and harmony [1], and a Unity case study picks a cool complement to the warm key for a richer palette [2].
- **One light leads.** Aim for a lit-to-shadow gap of 25 to 35 L\* on the same material. Below about 15 it looks flat. Above about 45 it hides tiles.
- **Ground every object.** Survival Kids leaned on ambient occlusion to anchor objects and used coloured, gradient shadows [3]. Its terrain has occlusion baked into vertex colours [4], which is nearly free on phones.
- **Bake what never moves.** Android's guidance makes baked lighting the first choice on mobile [5], and Unity's mobile case study used blob shadows and lightmaps [6]. Sendy's stairs, table and props never move. Only cups, die, cards and particles do.
- **Lamps must light something.** A bulb with a halo but no warm pool beneath it looks like a sticker.

### Colour scripting
- **Value first, then hue.** Dorfromantik's team checks everything in greyscale for readability, then sets mood with hue and saturation [7]. Kill Knight's team fixed value ranges for every element [8].
- **Few colours per asset.** Dorfromantik caps an asset at five colour channels because more creates noise [7]. Use three for Sendy props.
- **One word to steer by.** Scopely's art lead describes building a style around a single word that survives every theme [9]. Suggested word for Sendy: **"homemade"**: painted wood, string lights, cups, tape, nothing sci-fi or slick.
- **Colour should track the match.** Change light as the leader climbs, so round ten does not look like round one.

### Material language
- **Toy scale is a set of cues.** The diorama look of a well-known 2019 remake was chosen to feel like peeking into a small world, with tilt-shift blur to stress it [10]. Shallow focus, a high angle and slightly raised saturation sell miniature. Too much blur breaks it [11].
- **Round the edges.** Even sharp real objects have a small bevel that catches light, and it makes work look more expensive [12].
- **Paint roughness like colour.** Stylised work often runs rougher than real values [13]. Give each material its own band:

| Material | Roughness | Detail that sells it |
|---|---|---|
| Cup plastic | 0.30 to 0.40 | Soft vertical highlight, white inner wall, slightly translucent rim |
| Painted wood | 0.50 to 0.65 | Worn edges showing pine, brush direction |
| Bare pine and table | 0.70 to 0.85 | End grain, a few rings from wet cups |
| Felt | 0.95 | Lighter nap towards the light |
| Printed tile face | 0.60 to 0.70 | Slightly rougher than its moulded edge |
| Gold | 0.25 to 0.35, metal | The only true metal on the board |

### Camera and framing in portrait
- **The camera is part of the responsive layout.** Agent A's team made the 3D view responsive along with the UI [14]. Sendy's `fitShot` already does this and is worth keeping.
- **Keep the 36 degree lens or go to 30.** A longer lens feels like photographing a model. Wide lenses stretch the near row.
- **Give the frame three jobs.** Top 15%: atmosphere and goal. Middle 60%: board. Bottom 25%: hands, die and controls.
- **Tilt the tiles, not the camera.** At 47 degrees a flat tile shows 73% of its height. Wedging each tile 10 degrees towards the player shows 84%.
- **One subject per shot.** Never leave the sign, giant cup and top bar overlapping, as they do now.

### Tile and icon readability
A US highway study gives 16 arcminutes as the minimum for text in icons and 41 for symbols [15]. It covers driving, so treat it as a cautious target. Converted for a phone about 64.5 mm wide showing 390 CSS px:

| Viewing distance | Text minimum | Symbol target | Sendy board view now (approx.) |
|---|---|---|---|
| 40 cm, in hand | 11 px | 29 px | Words 8 px, icons and digits 17 px |
| 60 cm, passed or on a table | 17 px | 43 px | Same |

- **Board view: symbol only, at least 29 px.** Fade the word in when the camera moves to the cup, and keep it on the card.
- **Never rely on colour alone.** Pair it with shape, symbol or label [16]. Proposed system:

| Type | Face | L\* | Tile outline |
|---|---|---|---|
| Rest (safe, rule, swap) | Cream `#FFF8EA`, navy symbol | 98 | Round |
| Small sips | Blue `#163AA8`, cream digit | 29 | Rounded square |
| Big sips, chug, shotgun | Red `#C8142C`, cream digit | 43 | Bottle-cap scallop |
| Social, snap, boost | Navy `#0B1A47`, gold symbol | 11 | Octagon |
| Win | Gold `#F3B52E`, navy symbol | 77 | Star, raised higher |

Blue against red is still close in grey (1.6:1), so the scallop does the real work there. Cream on red is 5.5:1, cream on blue 9:1 and navy on gold 9:1.

### UI that belongs to the world
- **Pick a physical metaphor.** Hearthstone's team built its interface around a wooden box, and recaps say physicality made items feel more valuable [17]. Sendy's version is **things on a party table**.
- **Translate, don't paste.** Critics reward digital board games that adapt layout to the screen rather than copy the cardboard [18].
- Dock: painted wood tray with a cream paper inset (`#FFF8EA`, never `#FFFFFF`). Roll: a chunky red cup-plastic button lit from the scene's key side. Current player: a coaster under their cup. Scores: masking tape labels. Rules: a paper note taped to the table.
- Keep real HTML text and controls for accessibility. Only their skins change. UI shadows should be warm brown in daylight and navy at night, falling the same way as the scene's.

### Depth: background against board
- **Push the background back** in value and saturation [19]. Budget: board uses the full range, L\* 8 to 98. Near props use 20 to 70. Background uses 15 to 50, except small lights.
- **Let fog change colour with distance.** Firewatch is the usual reference for fog that follows a colour gradient with depth, and developers have rebuilt the technique from its art talk [20]. Every layer, sky included, must agree on that colour. In Sendy the fog is red (`#b5475f`) while sky and skyline ignore it.
- **Five layers:** soft foreground prop, board, table edge, mid props, far silhouettes. Leave a quiet gap of plain table around the board.

## 3. Rules shared by every theme

- **Identity stays fixed.** Red cup, cream rim, navy ink, gold prize, slab lettering, striped stairs and tile colours never change. Themes change light, backdrop, props, table and weather.
- **Red is for the cup and big penalties. Gold is for winning.** No theme prop should use saturated versions of either in a large area.
- **Balance:** about 60% theme neutrals, 30% red, cream and blue, 10% glow and gold.
- **Phone budget:** one shadow-casting light, baked or vertex-colour occlusion, blob shadows under movers, at most two point lights without shadows. Everything else that glows is emissive with a painted pool.
- **Keep Neutral tone mapping.** It is designed to hold brand colours, where ACES shifts hue [21]. A Blender forum report shows it misbehaving under strongly saturated lights [22], so keep light colours pale and put saturation in the surfaces.

Light notation: azimuth 0 is the camera side, minus is left, 180 is behind the board. Elevation is degrees above the horizon. Intensities are three.js starting values, for comparison with today's sun at 2.7 and hemisphere at 1.05.

## 4. Backyard, golden hour to dusk (main theme)

**Feeling:** the last hour of a July cookout, seen as a handmade model.

**Palette:** sky top `#16245E`, sky middle `#6A5FA8`, horizon `#FF9E6B`, sun glow `#FFD08A`, far trees `#5B5590`, near hedge `#2A3566`, lawn `#2C5A3E`, table `#8A4E2A`, tread pine `#C98F58`, riser red `#C4162E`, riser cream `#F3E6D0`, bulbs `#FFC46B`.

| Beat (leader's row) | Key | Fill | Lamps | Shadow tint |
|---|---|---|---|---|
| Golden (rows 1 to 2) | `#FFC890`, az -65, el 30, 3.0 | Sky `#8E9BE0`, ground `#6B4A3A`, 0.55 | 20% | `#5A4A7A` |
| Low sun (3 to 4) | `#FFAE78`, az -75, el 22, 2.6 | `#7F84D0`, 0.50 | 45% | `#4A3F78` |
| Dusk (5 to 6) | `#E79AA0`, az -85, el 18, 1.5 | `#5F6CC4`, 0.55 | 80% | `#2F3270` |
| Blue hour (7 and win) | `#8FA4F0` sky light, az -30, el 45, 0.9 | `#3F4FA8`, 0.50 | 100% | `#1B2358` |

- A real sunset sits lower than 18 degrees, but that would bury tiles in shadow. At 30 degrees a cup's shadow is about 1.7 times its height. Limit shadow darkness over tile faces.
- **Rim:** `#FFB080` from az 150, el 20, intensity 0.8, fading to `#7D8CFF` at dusk. It separates cups from the stairs.
- **Practicals:** warm white bulbs only. Today's red, white and blue bulbs read as confetti and tint the tiles. Hold those colours back for a win.
- **Values.** Lightest: rest tiles, cup rims, bulb cores. Upper middle: treads (L\*64). Middle: red risers and table (40 to 42). Darkest: navy tiles, gaps under the stairs, hedge (24).
- **Quiet the cream risers** to about L\*75 with shade and occlusion, so cream tiles stay the brightest large shapes.
- **Ground carries the sky:** a warm light patch across the top of the lawn, long fence-shaped shadows and a cool falloff towards the bottom.
- **Props:** red cup stacks, plain cans, cooler with ice, folding chair, grill with faint smoke, picket fence, paper bunting, ping pong balls, citronella candle, garden hose, bottle caps, napkins under a stone, one sandal. Keep about nine in total, grouped in threes, none touching the board outline.
- **Weather:** still and warm. Dust in the light early, 12 to 20 fireflies from dusk, a light breeze in bunting and grass. Fireworks only for a win.

## 5. Rooftop at night

**Feeling:** a warm island above a quiet city. Avoid the usual purple and cyan neon look.

**Palette:** sky top `#070B22`, sky middle `#1B1F55`, horizon `#6A3B7C`, far city `#232A5E`, near city `#11163A`, deck `#3A3550`, tread `#8C6A5A`, riser red `#C2183A`, cream `#E9E2EE`, string lights `#FFB765`, sign accent `#FF4F6A`, distant windows `#4FA8FF`.

- **Key:** string lights overhead treated as one soft warm source, `#FFC58A`, az -35, el 60, 2.2.
- **Fill:** sky `#4A5BC0` over ground `#2A2140`, 0.45.
- **Rim:** city glow `#7F8CFF`, az 160, el 15, 1.0. One small sign adds `#FF6A80` from the right at 0.3, on props only.
- **Practicals:** eight to twelve large bulbs with painted pools on the deck, plus one lantern.
- **Values.** Darkest: sky top and near city (L\*4 to 9). Lightest: tiles and bulb cores. The deck stays at L\*24, so the board reads as a lit stage. Navy tiles need a cream outline here.
- **Props:** parapet wall, water tank silhouette, vent pipe with steam, planter box, milk crate seats, small speaker, pizza box, cup stacks, blanket on a chair, extension cord.
- **Weather:** clear, with a slight wind in the string lights. Optional light drizzle: a wet deck with stretched reflections, dry tiles, about 80 streaks behind the board only.
- **Watch for:** busy windows. Light under 15% of them, blur them, and never let them flicker.

## 6. Beach bonfire

**Feeling:** faces lit from one side, cold sea behind.

**Palette:** sky top `#0B1538`, sky middle `#2D3A7A`, horizon `#E0705A`, sea `#1C3F63`, foam `#BFD3E6`, lit sand `#D9A56C`, shaded sand `#4A3F5C`, driftwood `#7A6656`, fire core `#FFE2A0`, fire `#FF8A2B`, ember `#D93A16`.

- **Key:** the fire, just out of frame on the right, `#FFB070`, az 70, el 25, 2.6. Vary intensity by 6% at most, slowly. Large flicker makes tiles hard to read.
- **Fill:** sky `#5568B8` over sand `#5A3F48`, 0.50.
- **Rim:** last light over the sea, `#F08A78` fading to moon `#9DB4F5`, az -160, el 18, 0.9.
- **Practicals:** the fire's light pool on sand, two hurricane lamps, embers.
- **Values.** Darkest: sky top and wet sand. Middle: driftwood table (L\*45). Lightest: tiles, then foam. The fire core may hit L\*91 but should cover under 2% of the screen.
- **Props:** driftwood log seats, stone fire ring, cooler half sunk in sand, surfboard upright, rolled towels, marshmallow sticks, shells, small sandcastle shaped like upturned cups, rope and post, footprints.
- **Weather:** steady sea breeze bending smoke and embers away from the board. 20 to 30 embers, a slow foam line, thin haze at the horizon.
- **Watch for:** orange light turning blue tiles grey, and gold blending into firelight. Keep the key pale, and give the win tile a navy frame and a moving glint.

## 7. Snowy cabin

**Feeling:** a porch table just outside a warm window.

**Palette:** sky top `#0E1A3E`, sky middle `#31477F`, horizon `#8FA5D6`, lit snow `#F1F5FF`, shaded snow `#7D93C8`, pines `#14283A`, cabin wood `#5A3320`, window glow `#FFC873`, tread `#A8713F`, riser red `#B5152B`, cream `#EFE4D2`.

- **Key:** window and porch light, `#FFCB8C`, az -55, el 35, 2.4.
- **Fill:** snow bounces light upward, so use sky `#7E97DC` over ground `#8FA0D0`, 0.60.
- **Rim:** moon `#B8CBFF`, az 140, el 35, 1.1.
- **Practicals:** two windows, one porch lantern, a warm pool on the snow that fades to blue.
- **Values are reversed here.** Snow is naturally the brightest thing in view and would beat the tiles. Keep snow near the board in shade (L\*61) and allow L\*97 only on thin caps and distant patches. The table stays dark. Pines are the darkest mass.
- **Warm against blue carries the mood.** One lighting guide warns that warm light stronger than the cool glow turns "snowy forest" into "cosy interior" [23]. Let warmth win on the board and blue win everywhere else.
- **Props:** log wall and window, stacked firewood, sled, knitted blanket, lantern, mugs beside the cups, snow-capped railing, boots, pine branches, icicles, cans chilling in a snowbank, a small snowman wearing an upturned cup.
- **Weather:** slow snow in three depths, about 120 flakes. Large soft flakes stay at the frame edges and none cross the tiles. Faint steam from mugs. Stronger gusts between turns only.

## 8. Twelve tells of a cheap 3D web game

The selection and order are my judgement, not a published ranking.

| # | Tell | Seen in Sendy? | How to avoid it |
|---|---|---|---|
| 1 | Flat, even light | Yes | Halve the fill, warm and lower the key, tint shadows cool |
| 2 | Objects float, corners stay clean | Partly. Sun shadows exist, inner corners have none | Vertex-colour occlusion on stairs and table, blob shadow under each cup and the die |
| 3 | Pure white and full-strength primaries everywhere | Yes | Cream for white, one saturated subject per area, muted surroundings |
| 4 | Razor-sharp boxes | Yes. Stairs and table are plain boxes. Tiles are bevelled | 0.03 to 0.05 unit bevels with a lighter worn edge |
| 5 | Everything the same plastic | Partly | Roughness bands from section 2, hand-painted variation |
| 6 | Empty void around the play area | Yes. Bare lawn in board view | Table edge, props, light patches and soft shapes in the top band |
| 7 | Cut-out backdrop that ignores the light | Yes. Flat navy trees on a sunset | Three hazed layers, warm edge towards the sun, one shared fog colour |
| 8 | Glow with no effect on its surroundings | Partly. Halos exist, but white ones wash out the cream risers | Fewer, larger, warmer bulbs with painted pools. Bloom only on the brightest cores |
| 9 | Careless framing | Yes. Sign, giant cup and top bar collide | Reserve UI zones, one subject per shot, test 360 to 430 px widths |
| 10 | Web-page UI pasted on top | Yes | Table-object skins, cream paper, shadows that match the scene |
| 11 | Repeating or noisy textures, shimmering edges | Partly. Uniform lawn grain. Shimmer not judged | Large-scale variation first, less fine grain, mipmaps, test at real pixel density |
| 12 | A dead world between turns | Partly. Pieces have good spring and slosh, surroundings do not move | Two or three slow loops: breeze, smoke, bulb sway. Honour reduced motion |

## 9. Technical notes for whoever builds this

- `sun.shadow.radius = 5` does nothing at present. In the installed three.js 0.180 that setting is ignored with `PCFSoftShadowMap`. Use `PCFShadowMap` with a radius, or `VSMShadowMap`, for softer shadows. Around release 182 the soft type was deprecated or removed (reports differ) and the plain type became soft, so recheck shadow bias after any upgrade [24].
- A real-time blur pass is a poor first use of phone power. Paint the background soft instead, and use a light blur on strong devices only.
- Suggested order: light and shadow colour, occlusion, bevels, tile system, backdrop, UI skins, props, weather. The first three change every screen without new art.
- Theme data should be one object holding palette, four light beats, fog, props and weather, so new themes need no new rendering code.
- **Naming:** Solo is a brand of cup and TikTok is a platform. Keep the cup a generic red party cup with Sendy's own star, and consider "CLIP" for the TikTok tile. Get proper advice before a commercial launch.

## 10. Acceptance checks

1. **Grey test:** with colour removed, a new player can still sort tiles into their types.
2. **Squint test:** blurred to 40 px wide, the board is the clearest shape and the active cup is findable.
3. **Arm's length test:** at 60 cm, five people name eight of ten symbols. At 40 cm, all ten.
4. **Colour vision test:** the board stays playable in simulated red-green and blue-yellow deficiency.
5. **Brightness budget:** under 2% of the board view is above L\*97 and under 10% above L\*90. Today about 3% is above 97, and the brightest tenth starts at L\*92.
6. **Crop test:** a screenshot of any theme with the logo hidden is still clearly Sendy.
7. **Speed test:** steady frame rate on a mid-range phone after ten minutes of play.

## Sources

1. [Painterly environment lighting, Creative Bloq](https://www.creativebloq.com/3d/how-to-create-an-atmospheric-painterly-environment-in-unreal-engine)
2. [Atmospheric environments on a budget, Unity](https://unity.com/blog/how-to-create-atmospheric-environments-on-a-budget)
3. [Survival Kids graphics tips, Unity](https://unity.com/blog/graphics-and-rendering-tips-from-survival-kids)
4. [Survival Kids level and terrain workflows, Unity](https://unity.com/ru/blog/level-layout-and-terrain-workflows-in-survival-kids)
5. [Lighting for mobile games, Android Developers](https://developer.android.com/games/optimize/lighting-for-mobile-games-with-unity?hl=en)
6. [Mobile graphics methods, Unity manual (older)](https://docs.unity3d.com/2018.4/Documentation/Manual/MobileOptimizationGraphicsMethods.html)
7. [Dorfromantik's minimalist design, 80 Level](https://80.lv/articles/how-dorfromantik-expands-its-cozy-world-through-minimalist-design)
8. [Kill Knight's visual identity, Unity](https://unity.com/blog/how-playside-studios-built-kill-knight-visual-identity)
9. [The recipe behind Monopoly Go's art style, PocketGamer.biz](https://www.pocketgamer.biz/the-recipe-behind-monopoly-gos-art-style/)
10. [Graphics director on the diorama look, Zelda Dungeon](https://www.zeldadungeon.net/links-awakening-graphics-director-sheds-light-on-the-remakes-diorama-inspired-visuals/) and [Aonuma on tilt-shift, GoNintendo](https://www.gonintendo.com/stories/346780-eiji-aonuma-goes-into-detail-on-the-art-style-for-the-legend-of-z)
11. [Tilt-shift, Vimeo](https://vimeo.com/blog/post/tilt-shift) and [Tilt-shift shots, StudioBinder](https://www.studiobinder.com/camera-shots/focus/tilt-shift-shot/)
12. [Bevels in video games, Radiator Blog](https://www.blog.radiator.debacle.us/2017/07/bevels-in-video-games.html)
13. [Stylized art in a PBR world, Velan Studios](https://medium.com/velan-studios/tip-of-the-brush-creating-stylized-art-in-a-pbr-world-b803b91c082f)
14. [Creating the Agent A art style, Game Developer](https://gamedeveloper.com/art/creating-the-agent-a-art-style-in-unity)
15. [In-vehicle icon legibility, US FHWA](https://www.fhwa.dot.gov/publications/research/safety/03065/03.cfm) and [visual angle formula, UXmatters](https://www.uxmatters.com/mt/archives/2015/09/type-sizes-for-every-device.php)
16. [No essential information by colour alone, Game Accessibility Guidelines](https://gameaccessibilityguidelines.com/ensure-no-essential-information-is-conveyed-by-a-fixed-colour-alone/)
17. [Hearthstone immersive UI, GDC Vault](https://gdcvault.com/play/1022036/Hearthstone-How-to-Create-an) and [recap, Mein-MMO](https://mein-mmo.de/en/hearthstone-weg-zum-megahit063,32034/)
18. [Wingspan review, PC Gamer](https://www.pcgamer.com/wingspan-review/)
19. [Clarity beats detail, Bugnet](https://bugnet.io/blog/readable-game-art-why-clarity-beats-detail)
20. [Stylistic fog from Firewatch, developer blog](https://grrava.blogspot.com/2018/08/stylistic-fog-from-firewatch-with.html) and [Gradient Fog for Unity](https://hyphinett.itch.io/gradient-fog-for-unity)
21. [Khronos Neutral release, GameDev.net](https://gamedev.net/news/khronos-pbr-neutral-tone-mapper-released-for-true-to-life-color-rendering-of-3d-objects-r2733) and [tone mapping overview, three.js forum](https://discourse.threejs.org/t/tone-mapping-overview/75204)
22. [Neutral tone mapper thread, Blender DevTalk](https://devtalk.blender.org/t/adding-pbr-neutral-tone-mapper/33602)
23. [Layering warm and cool light for snow, Alibaba guide (weak source)](https://www.alibaba.com/product-insights/how-to-layer-warm-and-cool-white-lights-for-a-snowy-forest-effect.html)
24. [Shadow pixelation in 0.182, three.js forum](https://discourse.threejs.org/t/shadow-pixelation-issue-in-three-js-0-182-0/88746)
