# Monstercross artwork

The built-in OpenAI image generation tool created the original character illustrations in `couriers.webp`. The portraits appear in grid order from Trackstand through Diesel, followed by the skull mascot. The reference photos informed their clothing and accessories. The game models, animation, and lighting are built separately with Three.js.

## Courier atlas prompt

Use case: illustration-story. Original, mature, hardbitten underground comix illustration, circa 1972. Create an exact square sheet of NINE PORTRAITS, regular 3 x 3 grid, each head inside its own equal square. Thin black rules divide edge to edge exactly in thirds, no gutters, no outer frame. Full heads and a little shoulder, striking eyes. These are weathered, distinct ADULT bike messengers and mechanics, ages 27 to 52, human life-study anatomy, faces etched from life. Like a strange second-hand pulp horror comic printed on cheap yellowing paper. Commit to the precise imperfect black pen nib contour lines, razor thin parallel hatch strokes that describe muscles and old wrinkles, grimy ink clumps in coarse unkempt hair, bone white highlights, cracked flecks of ink, deep solid black areas, bits of broken dry brush and crusted printer's halftone. Faded flat hand-separated muted spot colors, slight registration shift, petrol blue, egg yolk, tobacco red, seafoam and yellowed ivory. Expressions of steely concentration, exhaustion and cool defiance. NO cartoon stylization or caricature, no big heads, no oversized eyes, no manic smiles, no cute features, no kid appeal, no flat vector or glossy polish, no digital airbrush, no manga. NO helmets, no spandex. No words, labels, lettering, numbers, captions, signatures, or logos.
Precise order from upper left:
ROW ONE, LEFT. Tall wiry lean brown-skinned male bicycle messenger, 32, chiseled long face and nose, patchy stubble, small nose ring, untidy dark curls under worn vivid YELLOW flipped-up short brim cycling cap with simple black lightning bolt patch. Open charcoal plaid flannel over wide stripes, mustard sling bag strap. Looking ahead to the right, brow furrowed with effort. Dark petrol-blue background with a few wavy sea-green lines.
ROW ONE, CENTER. Athletic Black woman in her early forties, locs flying behind, large wire hoops, chunky square black optical eyeglasses and a RED bandanna headband tied around her forehead. Black denim vest with pins. Looks skeptically to the left. Muted yellow background.
ROW ONE, RIGHT. Pale narrow-faced woman in slouchy TURQUOISE knit beanie, jet black undercut, old blue floral tattoo circling neck, black ear plug, nose ring, thick courier bag strap. Cool half-closed eyes. Rust background.
ROW TWO, LEFT. Stocky hefty 50 year old white bicycle shop mechanic with a wild thick unkempt long rusty beard and mustache, round wire-rimmed spectacles, ORANGE soft work cap and black shop tee, holding a chromed bicycle wrench at his shoulder. Pale blue background.
ROW TWO, CENTER. Young adult olive-skinned bike punk in black leather jacket with popped collar, tall unruly windblown dark VIOLET curly hair, angular cheekbones, serious deadpan look, small metal earrings. Pea green background.
ROW TWO, RIGHT. Very lean pale punk in thirties with dyed sickly GREEN spiked mohawk, shaved sides, freckles, black studded choker, old arm tattoos, ripped vest and grimace. Faded maroon background.
ROW THREE, LEFT. Tough street courier woman wearing black hood pulled up over a raspberry HOT PINK peaked cloth cap and gold mirrored shield sunglasses, pink pack straps. Stern face. Greenish blue background.
ROW THREE, CENTER. Rugged blond adult man with short unruly, curly yellow BLOND hair, strong jaw with 5 o'clock shadow, COBALT BLUE and coal heavy reflective waterproof jacket, roll-top black pack, a cold intense stare. Blood orange background.
ROW THREE, RIGHT. Macabre mascot, anatomically detailed yellowing human skull and neck bones with old cracked teeth in faded yellow mechanic's cap, stringy black hair across one eye socket, looking up. Oxblood red background. No gore.
All portraits fill the squares. Inky yet beautifully readable fine-lined anatomy and hard shadows, colors printed on old paper. The entire image is one authentic battered underground comic page, no typography whatsoever.

## Sprint portraits

The built-in OpenAI image generation tool used `couriers.webp` as the identity reference for [the three sprint portraits](sprint.webp). These appear during the opening, on the rider cards and in the bike shop. The separate 3D rider rig animates the legs, upper body, hands and face.

Use case: identity-preserve. Create a WIDE 3:1 triptych, a single horizontal strip of EXACTLY THREE EQUAL SQUARE close-up character portraits with thin dark vertical dividing rules at one and two thirds. Game art for the rider selection screen in MonsterCross. The attached original nine portrait sheet is the identity and style reference. Select ONLY the yellow cap man at TOP LEFT, red bandanna woman at TOP CENTER and orange cap bearded man at MIDDLE LEFT, in that order from left to right. Preserve the unmistakable faces, distinct adult ages, skin colors, outfits, hair, hats, glasses and individual background colors from the reference. This is one row. No other characters.

Change their posing and expressions. Each is deep in an all-out cyclocross finishing sprint, chin forward, shoulders low and hunched bearing down over their drop bars, eyes burning with concentration aimed down-course under knotted brows, upper lip pulled back in a strained race grimace, visibly GRITTED CLENCHED TEETH, nostrils flared with effort, tendons taut and beads of sweat flying. No smiles, no screaming. Slightly varied distinct angles. Look at them face level from the front three quarters. Make each face very large, centered in its own square, with room above caps and below chins, only a little chest, no bikes, tools or hands in frame.

Left: long lean wiry man with dark curls and stubble, nose ring and faded YELLOW upturned black lightning bolt cycling cap, plaid flannel on teal. Center: Black woman with flying locs, red bandanna, thick black square glasses with eyes visible, big hoop earrings, black vest on muted yellow. Right: stocky older white mechanic, long copper-red wild beard swept back, orange cap, round wire eyeglasses, black tee on pale blue. See his gritted teeth through moustache.

Match this exact battered 1970s underground comic print. Mature human anatomy drawn from life in crusty scratchy black pen with intricate gritty parallel hatch marks, scuffed flat yellowing newsprint, high contrast black shadows, faded spot inks, imperfect halftone. No lettering, no names, no numbers, no typography, no helmets, no cartoon exaggeration, no glossy digital painting. The outer edges are full bleed.

## Palmarès bike sketch

`palmares-bike.webp` is the supplied `Gemini_Generated_Image.png` drawing, encoded as a transparent WebP. The opening spread pairs the bike with the rider’s season finishes. The ink blends with the paper so the grid and stains show through the frame and tyres.

## Handwriting on the prints

[MonsterCross Ballpoint](fonts/MonsterCrossBallpoint.ttf) is an original, all-capitals hand drawn for [Palmarès](../../docs/screenshots/palmares.jpg). The handwriting reference suggested the backward lean, long downstrokes and crossbars that run into neighboring letters. Uppercase keys give the larger set. Lowercase keys give a second set of hand-drawn capitals. The date and page numbers use the same pen.

[Try the font](fonts/ballpoint.html) by typing over the note. The [download](../../docs/prints/MonsterCrossBallpoint.zip) includes that sample and both font files. Unzip the three files together to use it offline.

Edit the [centerlines](fonts/ballpoint.json) in pen order. Each entry pairs an advance width with a path. Start a new stroke with `M`. The baseline is at 100. The [writing animation](../view/lettering.ts) uses the path length and direction to uncover the [web font](fonts/MonsterCrossBallpoint.woff2) as the nib moves. Both the web and desktop fonts ship with the source.

To rebuild the fonts from the project root, use Python with the following packages.

```sh
python -m pip install fonttools==4.69.1 brotli==1.2.1 skia-pathops==0.9.2
python scripts/build-ballpoint.py
```

## Title flyer and lettering

[MonsterCross Cut](fonts/MonsterCrossCut.ttf) is an original display face drawn for the game. The race flyers suggested the slanted hand-cut letters, photocopied nicks and uneven cap line. Each glyph starts as a set of knife cuts in [the source](../../scripts/build-title-font.py). [See the alphabet and alternate cuts](../../docs/screenshots/monstercross-cut.webp) or install the TTF to set your own headlines. The game embeds the smaller [WOFF2](fonts/MonsterCrossCut.woff2).

Use uppercase for the standard alphabet. The lowercase c, e, m, n, o, r, s and t select alternate cuts. The two lines in the title use `mOnSter` and `cRoSs`. [The lettering code](../view/ink.ts) gives each letter its own width, height, angle and movement on the beat. The title, intro captions, rider selection, help and pause headings use the new face. Race timings and small labels keep their existing fonts.

The web build uses the compiled files directly. To edit the glyphs, change the coordinates in the generator and run it in a Python 3.12 environment with FontTools 4.69.1 and Brotli 1.2.1.

```sh
python -m pip install fonttools==4.69.1 brotli==1.2.1
python scripts/build-title-font.py
```

The built-in OpenAI image generation tool created [the skeletal courier](grim-rider.webp). The transparent cutout retains the original 1254 by 1254 resolution. [The poster](../view/poster.ts) adds the halftone pattern, spokes, course details, dialogue and navigation. The title and intro share the same live lettering.

### Illustration prompt

```text
Use case: illustration-story
Create ONE isolated fierce cycling illustration for a DIY punk cyclocross flyer game. A bold, crisply legible, hand-printed graphic that reads immediately in silhouette. Wide square composition, transparent background, no text.
Subject: A lanky adult HUMAN SKELETON bicycle messenger, ivory skull grinning and gritting its teeth, black empty eye sockets, flyaway strands of long black hair whipping to the RIGHT, a tiny mustard-yellow flipped-bill cycling cap with a black lightning bolt above its brow. No helmet. Rolled sleeves of a turquoise-and-black horizontally striped work shirt, frayed black shorts, bright pink socks and scruffy yellow sneakers. One lean playful anatomical skeleton, no gore.
The rider is ripping from upper right toward the lower LEFT and right out toward the viewer on a hot pink steel-frame drop-bar fat-tire cyclocross bicycle, popping off a jump. Extraordinary dynamic foreshortening and overt forward lean, hunched low, elbows bent, both bony hands grip BLACK deep curved drop handlebars, one bony knee tucked up, one pedal down. Face large, clear and expressive, slightly left of upper center. The giant round front wheel dominates the lower left, complete knobby black tire and ivory spokes, seen at three-quarters with a slight lean, the receding smaller rear wheel to right. Emphasize bicycle anatomy, TWO spoked wheels, two pedals, a chain and thin tubes with coherent geometry. Flat, diagonal composition. Show the entire bicycle and skeleton inside the canvas, centered, with narrow breathing room all around.
Aesthetic: homemade Chicago bicycle race handbill crossed with an underground 1970s horror comic and a gritty Xerox punk gig poster. Four SPOT INKS only: rich near-black, saturated raspberry hot pink, bright turquoise teal, acid golden yellow on warm cream paper. Construct form with large chunky areas of solid ink, crisp cut-paper shapes, craggy brush outlines, scuffed block print white flecks, rough screenprint halftone patches and black-ink nib hatching in the shadows. Unapologetically handmade, visceral and joyous. Bold and graphic, selective detail, mature human skull proportions. Avoid cartoons, vector clean shapes, glossy digital rendering, soft shading, gradients, 3D and photorealism.
Only the rider and their bicycle as a clean irregular cutout. Actual transparent alpha outside and through the spoke gaps. No background, no scenery, no ground or cast shadow, no enclosing shape, no rim border, no text, no logos, no letters, no numbers, no signatures, no watermark, no other riders.
```

### Crank and pedal correction

```text
Use case: precise-object-edit
The source is my original transparent cycling mascot for a punk bike race flyer. Keep this beautiful exact illustration, print texture, camera angle, pose, colors, drop bars, yellow lightning cap, skull, hands, shoes, bike and alpha. Fix just the far bent leg, which is impossibly high up at the handlebar. Lower its bent KNEE so it is level with the horizontal handlebar, behind the bar, below the rider's chin. Lower its yellow shoe straight DOWN into the middle of the empty black triangle of the bicycle frame to rest on a raised far pedal, just ABOVE and to the LEFT of the crankset at the bottom bracket. The far pedal needs a real visible metal crank arm with matching length to the opposite crank so the bike works. The two pedals are opposite one another, one high and one low on the vertical axis through the crankset. The far foot is well below the top pink frame tube. Keep the pink tube visible IN FRONT of that far ankle, which should be BEHIND the frame with the knee on the far side. Preserve the stretched leg and its shoe.
Maintain the screen printed hand-inked quality, colour and anatomy. No new elements, text, logos, graphics, surroundings, signatures or floor. Fully transparent background, including spaces between spokes.
```

### Grip correction

The built-in image tool used a 372 × 372 crop starting at (44, 242) and a mirrored close-up of the far hand in the supplied drop-bar photo. The final composite preserves the original elbow and puts the thumb in front of the bar, with the fingertips visible underneath.

```text
Use case: precise-object-edit. Correct which side of a skeleton cyclist's grip we see. Image 1 is the edit target, a transparent square crop from a punk woodcut illustration. Image 2 is the exact correct hand pose and occlusion reference, already facing the right way, the far hand on the bike.
Replace ONLY the wrong four long bones drawn across the handlebar in image 1. Show the INNER thumb side of the skeleton's right hand, gripping the far bar just like the hand in image 2. The black taped bar goes visibly THROUGH the grip, BETWEEN ONE near thumb and FOUR hidden fingers. Put the wrist higher so it rests over the top of the bend, keeping the existing bent forearm connected naturally.
Crucial layering, from viewer to back: one ivory SKELETAL THUMB, then black tape, then fingers. Draw just ONE clearly visible short jointed ivory thumb on the near side of the bar. The thumb flows from the wrist, slanting down and left, bending slightly at the knuckle and hooking under the black bar, as in reference 2. On the far side of the bar, the fingers wrap from the front around the far side and back underneath. The black bar completely hides the lengths of all four fingers. Only a few compact, separated, curled ivory fingertip ends peek out from underneath the bar to the right of the thumb. The fingers must NOT cover the facing side of the black tape. No exposed row of long fingers or bony fist on the near surface. Keep lots of black tape visible left and right of the thumb. The thumb and the brake lever are separate shapes.
Exactly match image 1's thick distressed black ink outlines, creamy ivory bones and sparse flecks of stipple. Keep the black brake hood and long lever on the left, elbow and turquoise sleeve at the upper right, bar wrapping and black curved drop below, tiny tire corner, all object positions, proportions and square framing unchanged. No skin or green handlebar, no second arm, no background or text. Real transparent alpha throughout the empty space.
```

### Drivetrain correction

The built-in OpenAI image tool edited a 666 × 666 crop of [the rider](grim-rider.webp) starting at (468, 570). The raised right pedal sits on the far side of the frame. The visible chainring drives the rear wheel on the rider’s left. The composite keeps the original raised pedal, hands and upper body. The poster draws the torn edge across the front tire and lets the low pedal overlap the paper.

```text
Use case: precise-object-edit of my original punk woodcut. The attached square transparent PNG is the ONLY edit target. It is a register-sensitive patch for the bottom of a much bigger illustration. Keep the exact 1:1 crop, scale, all four edges, frame joints, pedals and shoe positions, tires and limbs, and identical gritty ink style. Transparent alpha cutout as source including between spokes. This is a single speed LEFT HAND DRIVE bicycle for my game. Fix just the DRIVETRAIN in the lower central part of the crop. The current diagram is wrong. This needs two specific changes:
1. The BIG CHAINRING is in front of the hot pink tubes, toward the viewer. Put an imposing black and aged ivory punk etched steel toothed oval bicycle chainring, with four or five strong cut-out spokes, bolts, shiny teeth, and the single chain wrapping around its top left and bottom, dead centered on the existing silver spindle bolt at (34% image width,65% height). Diameter about 34% of image height. It is photographed at three-quarter angle so slightly foreshortened left to right. It visibly COVERS the pink frame's lower V joint. The upper run of chain runs across the FRONT of the pink seat tube at left and in front of the pink rear stay by the cog. The chain continues behind the long foreground pink sock to a small rear sprocket in front of the right rear hub. Keep the entire low yellow sneaker and shin perfectly unchanged IN FRONT of the chain and ring.
2. The raised yellow sneaker on the left is the FAR FOOT, on the other side of the bike. Its existing upright silver crank ARM needs to be moved leftward and recessed BEHIND both the chainring and pink frame. Show ONLY A SHORT SLIVER of the top of that little far crank descending from the raised shoe, disappearing behind the top of the new chainring and far side of pink frame. No upward silver arm in front of the gear. There must be ONLY ONE visible full silver crank arm, the one pointing DOWN from the middle spindle to the low foreground yellow sneaker, which stays intact as is. Keep the same 2 shoes, pink socks, same wheel and bike and flat hand inked punk halftone aesthetic. No text or annotations, no new elements, NO background. Do not reframe, do not complete partial objects at edges.
```

## Earlier masthead

The original bitmap is kept here for reference. It is no longer loaded by the game.

The built-in OpenAI image generation tool also made the title lettering in `masthead.webp`. All illustrations are encoded as WebP at their original size.

Use case: logo-brand. A wide, irregular die-cut MASTHEAD with completely transparent background for a crusty underground cyclocross racing arcade game. A two-line huge hand-lettered wordmark reads exactly “MONSTER” above “CROSS”. Spell MONSTER (M O N S T E R), CROSS (C R O S S). TWO WORDS ONLY. No other text, no tiny writing, no tagline, no signatures. Letterforms fill about 90% of the design, immediately legible at small scale, densely kerned, both lines optically the same width, words must not overlap each other. Dynamic slightly rising baseline. Totally original lettering from a greased-up comic artist's inky pen, irregular muscular block letters with split ends, lightning shaped chips, sharp extensions. UPPER ROW acid sickly yellow-chartreuse lettering with a few heavy onyx scuffs and cream edge highlights. LOWER ROW much larger warm cream letters with small black scratch hatches. Both rows have massive pitch black ink outlines, thin offset cream keyline, and a deep red-pink misregistered underprint. Very short black speed lines and mud specks sticking out of the sides, tiny checkered racing motifs to the sides optional, only supporting the typography. Very limited colors, old uncoated newsprint, distressed screen print halftone texture, skate-punk energy, handmade 1970s underground horror sports-comic style. NO skulls or characters. No neon glow, no gradient, no bevel or computer typesetting. No border box, no surrounding scene or mockup. It is one very compact, wide graphic sticker with aspect ratio 1.9:1. Use a wide landscape frame. Fit all tips and ink within the canvas with narrow transparent clearance on all sides. Genuinely transparent alpha outside the wordmark silhouette.

## Cowbell County landscape

The original concept backdrop in `county.webp` was made with the built-in OpenAI image generation tool. The rider picker, shop and podium now use the title poster's [printed spokes and road](../view/flyer.ts). The rider, bike, podium and course use live 3D geometry.

Use case: illustration-story. Draw ONE SQUARE original background plate, the empty landscape behind a foreground bicycle messenger character in an underground comic. Empty establishing shot, NO PEOPLE OR BICYCLES, no text. Classic mature pen-and-ink horror comic printed cheaply on faded old paper in 1972. Medium-wide rural cyclocross course on the outskirts of a decaying industrial town in the American Midwest at the last rays of dusk. The beautifully inked older pulp-comic style is everything, controlled thin broken scratchy contours, obsessive hand hatched shadows, flat offset colors, cracked edges, coarse speckle, yellowed uncoated paper, fine irregular Lichtenstein-like printed dots and slight misregistration. Ominous but luminous.
Composition for game art, central vertical 60% must be quite LIGHT, uncluttered and low contrast so a character can be placed over it later. The horizon line sits exactly at 65% height. Tiny gnarled silhouetted trees, a broken split rail fence along each side, a distant rust red barn, leaning wooden utility poles with sagging wires to one side, tiny distant smokestacks and water tower against the horizon in the far left and far right margins only. Empty central pale cream and strange yellow sky. At upper left and right edges the sky turns dark petrol blue with several fine, softly undulating long seafoam green streaks and ragged swirling cream clouds, giving a hand-inked supernatural atmosphere. Bottom 35% is a close view of a flat, muddy ochre dirt track with fine dry black scratchy tire marks, low gritty weeds and crosshatching dirt foreground at the very bottom edges. Relatively plain sunlit ochre at 75% height to ground an unseen bike. Ink staining the corners like a real weather-beaten page. Must read clearly and not be busy. No panel subdivisions. No characters, animals, skulls, monsters, humans, cars, bikes, or figures. No logos or writing anywhere. No cartoon, CGI, airbrush, gradient, gloss, cute drawing, anime, photorealism or modern vector work. A single perfect square comic panel, full bleed.

## Crossed Heart energy drink

The built-in OpenAI image generation tool drew the energy drink in `crossed-heart.webp`. The in-game pickups and cans on the bike frames use 3D geometry and the HUD has a matching mark.

Use case: illustration-story. Draw a SINGLE game inventory item, a tall slim 500 ml beverage can standing upright on a perfectly transparent background. Full can, centered, portrait format with minimal transparent clearance. Exact lettering on the can in two bold lines: "CROSSED" over "HEART". Spell both words correctly. No other text, no small letters and no barcodes. This is a fictional energy drink for punk bicycle couriers. Design the can as if drawn by a really good underground horror-comix pen-and-ink artist in 1972. High contrast and easy to read. Front-on with a slightly visible silver metal pull-tab lid. Worn near-black deep petrol ink body, distressed silver rim and base, hand-lettered aggressive cream block capitals with a tiny red offset shadow reading CROSSED / HEART on the upper half, and a large crimson engraving of an anatomical heart in the center below, with two crossed cream bicycle spanners behind the heart forming an X. Narrow dirty turquoise and mustard-yellow stripes tightly around the top and bottom. Slightly dented and scratched. Fine broken black contour strokes, obsessive thin crosshatching and dry gouache spots, weathered newsprint halftone speckle, cheap pre-digital offset ink colors. Bright ivory scratchy keyline around the object to read against dark panels. This should feel like a real inked object cut from a vintage pulp magazine, no gloss filter, no photorealistic render, no caricature, no grinning faces, no eyes or arms, no gore, no dripping blood, no hearts floating around. No additional graphics or words outside the can. No background, no floor and no cast shadow. True transparent PNG.

## Crossed Heart portraits

The built-in OpenAI image generation tool used [the sprint portraits](sprint.webp) as a reference for [three cutouts](charge.webp). The game draws the can and animates the tab, drink and spray separately in [charge.ts](../view/charge.ts).

Use case: identity-preserve
Asset type: one very wide transparent arcade game sprite atlas of three matching ink portraits.
Input image 1 is the exact reference for the three original MonsterCross bike couriers, their printed comic style, clothes and faces. Draw a NEW pose of all three for the energy-drink power-up. A single horizontal 3:1 strip of THREE separate cutouts, one centered in each equal third, side by side, in the exact same order. Each visible from upper chest to top of head. No dividers. Leave clear transparent gaps between the silhouettes and a little breathing room above hats and below. Keep all the hats, chins, mouths and glasses in frame.
In each third show a different rider in RIGHT-FACING PROFILE with head thrown BACK about 48 degrees, chin high, eyes shut, mouth OPEN facing the upper RIGHT corner, about to catch a drink poured from the sky after a huge sprint. The dark opening of each mouth needs to be obvious, framing it with teeth and a tongue, with clear empty space above and to the right of the lips. We will animate the drink separately. Only heads, necks and shoulders. No liquid, no splashes, no arms, no hands, no cans or bottles, no props.
Left third only: wiry brown-skinned adult with black curls, stubble, nose ring, yellow cycling cap with black lightning bolt, black plaid and yellow bag strap. Center third only: athletic Black adult woman with red bandanna, flying black locs and hoop earring, chunky black square eyeglasses, black denim. Right third only: stocky older white mechanic with huge wild ginger beard, round wire glasses, orange cap and black T shirt.
Use the same gritty 1970s underground cycling comic pen and ink, vibrant worn screenprinted colors, chunky black shadows, crosshatching, flecked paper texture WITHIN the artwork, anatomical faces, realistic adult proportions. Transparent outside cutouts. No added words, stickers, borders, backgrounds or watermark.

## Podiums and pendants

All nine courses share the original sunburst backdrop. [Rostrum](../view/rostrum.ts) builds each step in 3D, including the planks, stonework, trim and raised MonsterCross Cut numbers. [The model builder](../view/rostrumGeometry.ts) combines those parts into one vertex-coloured mesh per step. The riders and stands share the same cel lighting and ink pass. The podium materials use no images.

| Course | Step | Winner’s pendant |
|---|---|---|
| Cowbell County | Oak barrel with iron hoops | Skull and crossed spanners |
| Citadel Grind | Stone battlements with red banners | Crowned skull and sprocket |
| Jingle Cross | Red barn panels with spruce trim and holly | Sun skull |
| Dune Patrol | Rope and jetty timbers | Winged bird skull |
| Blackwater | Mossy stump with sawn end grain | Tentacled skull |
| Frostbite Pass | Fractured ice | Ram skull |
| Hoogerheide | Orange timber with Dutch tricolour trim | Antlered skull |
| CrossVegas | Stacks of casino chips | Burning spade |
| Alley Cat | Riveted steel with Chicago stars | Chain-link diamond |

Only the winner wears a pendant. OpenAI image generation produced the [eight cast pendants](podium/pendants.webp) using the jewelry references and the title cyclist’s scratchy ink and worn halftones. The transparent 1280 × 640 sheet has four columns and two rows. The Chicago pendant for Alley Cat is in the third column of the second row. The eye positions in [pendant.ts](../view/pendant.ts) align each casting with its chain. The same module draws the antlered skull for Hoogerheide directly on the canvas.

## Alley Cat murals

The built-in OpenAI image generation tool created `alley-murals.webp`. The eight pieces are mapped onto brick walls around Chicago. The brick streets, loading docks, utilities and fire escapes are built in Three.js.

### Mural atlas prompt

Use case: stylized-concept. Asset type: a single urban graffiti MURAL TEXTURE ATLAS to UV map onto 3D back-alley walls in an original cyclocross arcade game.
Generate a 1536 x 1024 horizontal 3:2 image. This is the actual print-ready albedo texture. Split the canvas exactly into a 2 COLUMN by 4 ROW edge-to-edge grid of EIGHT very wide distinct mural tiles, each 3:1. Equal row heights at quarters, split right down the middle. No gaps, no frames, no borders. Keep each motif centered within its own tile. Straight orthographic flat front view of a wall fills each rectangle, no perspective, neutral even lighting across the texture. No street, foreground, people, overhead objects, pipes, roofs, curb, floor, sky, doors or windows. Only paint, worn bricks and rough wall surfaces.
Style: gritty old Chicago loading alleys behind punk venues, big chunky real aerosol throw-ups and bold two/three ink stenciled street art over distressed ochre, faded charcoal and burgundy exposed BRICK. Visible chipped paint, uneven mortar lines, splatters, drips, little scrawled secondary tags, pasted-paper fragments. Strong black outlines, hand style, flat saturated spots of MonsterCross pink, teal, cream, rusty orange and taxi yellow. Big silhouettes legible in an arcade game zoomed out. Avoid perfect typography, logos, legible words, brands, artist signatures, watermarks and UI. Invent original graffiti abstract letter shapes.
Row 1 left snarling black alley cat with lime eyes against yellow and pink abstract throw-ups; right huge slanted tangled red-orange silver and dark 3D angular graff letterforms on flaking yellow.
Row 2 left soaring white dove in black halftone with turquoise paint swirls on dark red brick; right silver and bubblegum blocky bubble letters on exposed brown brick half painted black.
Row 3 left punk skull in a bike cap and stylized crossed bike wrenches on cyan paint with black lightning; right big teal and purple wildstyle burner tag with cream border on crimson brick.
Row 4 left huge graphic yellow and white six-point Chicago stars and abstract lettering on weathered cyan; right menacing stencil pair of staring cat eyes across a very dark old brick wall, yellow spray paint and bright red scrawls.

## NEEKO’s portrait and Alley Cat invitation

The built-in OpenAI image generator made both illustrations. The [title rider](grim-rider.webp) supplied the hair reference. The new headshot fills the middle row’s rightmost square in the [courier atlas](couriers.webp). The [Alley Cat flyer](neeko-live.webp) uses the previous gig poster as its starting point. The game draws the lettering and speech balloon separately.

### Portrait prompt

Use case: identity-preserve. A single, square, full bleed illustrated character portrait for the existing MonsterCross game.
Image 1 is a three-by-three contact sheet. The ONLY subject is NEEKO, the adult male punk with freckles and an acid-green mohawk shown in the RIGHTMOST square of the MIDDLE row (row 2 column 3). Recreate JUST THIS ONE portrait with exactly one change to his hair. Output a single square portrait, not a sheet. Image 2 provides a reference ONLY for the long black hair flowing behind the cycling mascot.
Replace the spiky green mohawk and shaved sides with a full head of long loose thick ink-black hair, blown out behind his head to the viewer's LEFT in uneven wavy locks like the black windblown hair in image 2. Give it some thin warm cream highlights, black roots at his hairline, a strand or two around his ear, big windblown silhouette sweeping back from the crown to below the shoulders. No spikes, no mohawk, no green hair and no hat. The person remains a living human. Keep the original man's sharp angular face, freckles, squinting eyes, angry sneer, chin raised facing slightly right, three-quarter view from below, black studded choker, tattooed shoulder, frayed black sleeveless vest, flat distressed brick red backdrop and tight head-and-shoulders framing. Preserve the same gritty vintage punk screenprint, stippling, ink hatching, halftones and slightly distressed paper edges. Absolutely no words, numbers, marks, lettering, logos, other characters, bike, skeletons, frames, grids or panels.

### Gig poster prompt

Use case: identity-preserve. Edit an original square in-game illustration.
Image 1 is the edit target, the gig flyer portrait of NEEKO, an adult punk rock singer with a wired microphone and a mustard yellow electric guitar. Image 2 is a reference ONLY for the black hair flowing behind the cycling mascot.
Change ONLY the singer's hair in image 1. Replace the spiked green mohawk and shaved sides with a full head of long, loose, thick ink-black hair, blown out in flowing, uneven wavy locks to the viewer's left, like the long black windblown hair in image 2. Give it a few beautiful thin cream-ink streaks catching light, black roots at his hairline, some loose strands around his ear and a flowing silhouette from his crown to past his shoulders. Hair should feel wild and alive, exactly the same gritty punk screen print style. No green hair, spikes, mohawk, cap or hat. He stays a living human. Keep his freckled angular face, raised eyebrow, asymmetrical grin, eye contact, tattoos, studded choker, black vest, hand gripping the wired microphone, yellow guitar, Chicago skyline, hot pink sky, paper edge wear, black ink hatching and halftone exactly as in the target. Leave expression, lighting, crop, square aspect, zoom and composition unchanged. No lettering, logos, watermark, borders or additional characters.

### Invitation edits

Use case: stylized-concept. Asset type: precise edit to an existing square game portrait. Remove the entire yellow electric guitar including its fretboard, strings and body along the bottom edge, and remove its entire shoulder strap, buckle and attachment from the right side of the composition. Reveal the natural continuation of his existing distressed sleeveless black denim vest, the torn black shirt underneath and his tattooed arm behind the missing instrument. His arm continues down out of frame. Keep the wired microphone in the same hand with its cable at left. Preserve absolutely everything else, especially NEEKO's long tousled windblown ink black hair with fine cream accents, freckled face, single arched eyebrow, wicked grin, existing proportions and pose, tattoos, choker, pink sky and Chicago skyline and the exact same square crop. Use the existing worn punk screenprint halftone texture, hatching and palette throughout. No guitar, no guitar strap, no replacement object, no lettering, no brand or watermark.

Use case: stylized-concept. Asset type: precise edit to a square game portrait. Remove the entire microphone, its grille, handle and all of its cable. Also remove the raised hand and forearm holding it and pose this arm down relaxed at the cyclist's side instead, with both hands well outside the bottom of the frame. The tattooed shoulder and upper arm keep their original position. Naturally complete the edges of his choker, the distressed black vest and the loose dark wavy hair behind the removed objects. Preserve the existing composition and exactly the same adult male rider NEEKO, identical angular freckled face, sly arched brow, asymmetrical grin, long wild black windswept hair, ink highlights, studded choker, torn black shirt, ripped sleeveless denim vest, tattooed arms, Chicago skyline, hot pink sky, square crop, worn paper edges and gritty punk print texture. Leave the expression unchanged. No items in his hands, no microphone, cable, guitar, straps, instruments or stage props. No text, branding, watermark or extra people.
