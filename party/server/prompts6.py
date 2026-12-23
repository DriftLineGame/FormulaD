"""Content for the v4 games. All original SCODE writing. Edit freely: one idea per line."""

# ------------------------------------------------ Loud Mouth: opinions to argue about, and nudges for writing your own
LM_START = """Something that should be illegal|The worst thing about school|A rule every house needs|Something everyone pretends to like|The best animal, and why|A food that is a scam
Something grown-ups do that makes no sense|The most useless invention|What the national sport should be|A holiday we need|A terrible place for a first date|What should be on the ten dollar bill
Something that should be free|The worst smell in the world|A job robots should never do|The correct way to eat something|Something that needs to be way louder|A thing nobody should do before 9 a.m.
The most overrated season|What every car should come with|A superpower that is secretly bad|The best snack at the movies|Something that should be an Olympic sport|What dogs are really thinking""".replace("\n", "|").split("|")
LM_BANK = """Socks should be sold one at a time|Every hockey game should end with a hug|Breakfast is just dessert with better marketing|Schools should have nap time until grade twelve|Geese should need a licence
Birthday cake should be served first|All elevators should have karaoke|Cereal is a soup|The moon is overrated|Pants should be optional on Fridays|Every town needs a giant slide downtown|Ketchup belongs in the cupboard
Homework should be done by parents|Winter should be two weeks long|Cats would win if they ran for mayor|Hot dogs are sandwiches|Text messages should cost one dollar each|Beds are better than people
Every meeting should be held on trampolines|Raccoons deserve more respect|Whispering should be banned|Clowns should have to warn you first|The ocean is too big|Every door should be a sliding door
Umbrellas are for quitters|Potatoes are the greatest food ever invented|Nobody actually likes camping|Alarm clocks should apologize|Grandparents should run the country|Balloons are scarier than spiders
Pizza crust is the best part|Everyone should have a theme song|We need fewer Mondays and more cheese|Dentists should give out candy|Penguins are just fancy chickens|All shoes should light up""".replace("\n", "|").split("|")
LM_BOT_WORDS = ["cheese", "ghosts", "grandmas", "haunted", "spicy", "tiny", "robots", "wet", "illegal", "moose"]
LM_BOT_SHOUT = ["BOOOO!", "Preach!", "My uncle disagrees", "What about the geese?!", "Facts.", "Louder!", "Objection!", "I need proof", "This is beautiful"]

# ------------------------------------------------ Act Natural: (what you do, the secret instruction)
AN = {
 "hand": """you've ever pretended to like a gift you hated|you've ever blamed a pet for something you did|you've ever waved at someone who wasn't waving at you|you sing in the shower|you've eaten food off the floor this month|you've ever walked into a glass door
you've ever faked being sick to stay home|you talk to yourself out loud|you've ever laughed so hard that a drink came out of your nose|you've ever forgotten someone's name while talking to them|you've ever eaten an entire pizza alone|you still have a stuffed animal
you've ever pretended to be on the phone|you think you could beat everyone here in a race|you've worn the same socks two days in a row|you've ever fallen asleep in a class or a meeting|you've ever sent a text to the wrong person|you'd eat a bug for a hundred dollars
you've ever cried at an animated movie|you've ever clogged a toilet at someone else's house|you're scared of the dark, even a little|you've ever re-gifted something|you've peeked at a present before opening it|you've ever tripped in front of a crowd""",
 "point": """would survive the longest on a deserted island|has the messiest bedroom|would laugh at a funeral|is the worst driver, or will be|would get lost in their own town|takes the longest to get ready|would adopt twelve cats|is most likely to become famous
would eat something off the ground|tells the longest stories|would be the first one out in a scary movie|is secretly the smartest|would forget their own birthday|needs a nap right now|would win an arm wrestle|has the best laugh
is always hungry|would join the circus|you'd trust to land a plane|gives the best hugs|would talk to a stranger for an hour|is the pickiest eater|you'd want on your team in a snowball fight|is most likely to start a dance party""",
 "count": """how many hours of sleep you got last night|how many slices of pizza you could eat right now|how many times you've been on a plane this year|how many pets you've had in your life|how clean your room is, out of ten|how many hours you spent on your phone today
how good a singer you are, out of ten|how many cups of water you've had today|how scared of spiders you are, out of ten|how many hats you own|how much you like winter, out of ten|how many days you could last without your phone
how many push-ups you could do right now|how good a cook you are, out of ten|how many times you hit snooze this week|how many languages you can say hello in|how brave you are, out of ten|how many books you've finished this year
how many minutes your last shower was|how competitive you are, out of ten|how many countries you've been to|how many alarms you set in the morning""",
 "face": """you just stepped on LEGO|you got socks for your birthday|you smell something terrible in an elevator|a goose is running at you|you're pretending to understand the homework|you just found twenty dollars|someone is eating your leftovers|you're on hour six of a car ride
you just remembered something is due today|your favourite song came on|you bit into a cookie and it was raisin, not chocolate|you're trying not to laugh in a serious moment|you won a hockey game in overtime|the waiter is singing happy birthday to you|you just heard a noise in the basement
you're watching someone parallel park badly|you took a sip and it was not water|you're in a school photo|your phone is at one percent|you see your teacher at the grocery store|you just got splashed by a bus|the roller coaster is about to drop""",
}
AN = {k: v.replace("\n", "|").split("|") for k, v in AN.items()}

# ------------------------------------------------ Past Lives: (secret connection, who fits, who ALMOST fits)
PL = [
 ("Things that go bump in the night", "Vampire|Werewolf|Mummy|Zombie|Ghost|Swamp monster|Witch|Skeleton", "Dentist|Opera singer|Night-shift nurse"),
 ("Things you find in the ocean", "Jellyfish|Pirate shipwreck|Giant squid|Lobster|Seahorse|Whale|Coral|Shark", "Canoe|Lifeguard|Goldfish"),
 ("Things that are always cold", "Snowman|Penguin|Ice cream cone|Freezer|Hockey rink|Iceberg|Polar bear|Popsicle", "Scarf|Mailbox|Hot chocolate"),
 ("Things in a kitchen", "Toaster|Blender|Frying pan|Fridge magnet|Spatula|Rolling pin|Kettle|Dishwasher", "Bathtub|Lawn mower|Campfire"),
 ("Jobs with a uniform", "Firefighter|Pilot|Police officer|Chef|Astronaut|Referee|Nurse|Mail carrier", "Novelist|Pirate|Clown"),
 ("Things with stripes", "Zebra|Bumblebee|Referee|Candy cane|Tiger|Barber pole|Crosswalk|Skunk", "Leopard|Checkerboard|Giraffe"),
 ("Things that fly", "Helicopter|Owl|Kite|Butterfly|Hot air balloon|Rocket|Frisbee|Dragon", "Ostrich|Trampoline|Submarine"),
 ("Things kids are scared of", "Spider|Dentist|Clown|Thunderstorm|Basement|Broccoli|Vampire|Vacuum cleaner", "Teddy bear|Ice cream truck|Balloon artist"),
 ("Farm life", "Cow|Tractor|Scarecrow|Rooster|Pig|Barn cat|Hay bale|Farmer", "Llama in a sweater|Subway driver|Raccoon"),
 ("Things at a birthday party", "Balloon|Cake|Pinata|Party hat|Magician|Bouncy castle|Wrapped present|Goody bag", "Wedding cake|Tax return|Alarm clock"),
 ("Things in space", "Astronaut|Moon|Alien|Black hole|Comet|Satellite|Telescope mirror|Saturn's rings", "Lighthouse|Submarine captain|Weather balloon"),
 ("Very loud things", "Fire alarm|Chainsaw|Rooster|Rock drummer|Thunder|Toddler|Jet engine|Air horn", "Librarian|Snowflake|Mime"),
 ("Breakfast", "Pancake|Boiled egg|Bacon|Bowl of cereal|Waffle|Toast|Orange juice|Oatmeal", "Meatloaf|Midnight snack|Birthday cake"),
 ("Things with wheels", "School bus|Skateboard|Shopping cart|Bicycle|Race car|Suitcase|Tractor|Roller skate", "Sled|Canoe|Horse"),
 ("Royalty and castles", "King|Knight|Dragon|Court jester|Princess|Drawbridge|Throne|Royal chef", "Mayor|Garden gnome|Security guard"),
 ("Green things", "Frog|Pickle|Cactus|Broccoli|Pine tree|Grasshopper|Lime|Hockey turf", "Flamingo|Carrot|Tomato"),
 ("Winter in Canada", "Snowplow|Toque|Hockey stick|Snowman|Ice fishing hut|Beaver|Maple syrup jug|Snow shovel", "Lifeguard|Beach umbrella|Lemonade stand"),
 ("Things that need batteries", "Flashlight|Robot dog|TV remote|Smoke detector|Electric toothbrush|Walkie-talkie|Toy train|Game controller", "Candle|Piano|Rocking chair"),
 ("Tiny things", "Ant|Grain of sand|Ladybug|Button|Tooth|Crumb|Hummingbird|Marble", "Elephant|Couch|Mountain"),
 ("Things at the beach", "Seagull|Sandcastle|Lifeguard|Beach ball|Sunburn|Crab|Umbrella|Surfer", "Penguin|Snow shovel|Accordion player"),
 ("Bathroom things", "Rubber duck|Toilet brush|Shower curtain|Toothbrush|Bath bomb|Hair dryer|Plunger|Bar of soap", "Toaster|Pillow|Traffic cone"),
 ("Music makers", "Trombone|Drum kit|Violin|Bagpipes|Opera singer|Kazoo|Church organ|DJ", "Microwave|Mime|Metronome repair person"),
 ("Prehistoric times", "T. rex|Caveman|Woolly mammoth|Volcano|Fossil|Triceratops|Meteor|Sabre-toothed cat", "Pyramid|Knight|Komodo dragon"),
 ("Things that melt", "Snowman|Chocolate bar|Candle|Ice cube|Butter|Grilled cheese|Glacier|Popsicle", "Brick|Jawbreaker|Rock star"),
]
PL = [(a, b.split("|"), c.split("|")) for a, b, c in PL]
PL_Q = """What's the first thing you do every morning?|Why did you get fired from your last job?|What's in your backpack?|What would your friends say about you?|What's your biggest fear?|What's your perfect weekend?|What do you smell like?|What's your worst habit?
Describe your home.|What's your hidden talent?|What do you want for your birthday?|What's your least favourite weather?|How did you get that scar?|What's your go-to dance move?|What do you complain about the most?|What's your dream vacation?
What do you eat for lunch?|What's your message to the world?|Why did your last relationship end?|What's your warm-up routine?|Who is your sworn enemy?|What gets you out of bed?|What's the nicest thing anyone ever did for you?|What would your theme song be about?
What's on your to-do list today?|What do people always get wrong about you?|What's your retirement plan?|How do you handle stress?|What's your sport, and are you any good?|What did you want to be when you were little?""".replace("\n", "|").split("|")
PL_BOT = ["I'd rather not say. Lawyers.", "Mostly standing around looking good", "It depends on the temperature", "Ask my cousin", "Snacks. So many snacks.", "I was told there would be cake", "Being underestimated", "You'd have to see it to believe it"]

# ------------------------------------------------ Sort It Out: categories (12 words each)
SO = """Pasta shapes=Penne|Fusilli|Rigatoni|Linguine|Farfalle|Orzo|Ravioli|Macaroni|Lasagna|Gnocchi|Ziti|Spaghetti
Dog breeds=Beagle|Poodle|Husky|Boxer|Corgi|Pug|Dalmatian|Collie|Great Dane|Chihuahua|Bulldog|Greyhound
Canadian cities=Regina|Halifax|Kelowna|Winnipeg|Moncton|Calgary|Nanaimo|Sudbury|Ottawa|Saskatoon|Victoria|Kingston
Cheeses=Gouda|Brie|Cheddar|Feta|Swiss|Parmesan|Havarti|Mozzarella|Edam|Ricotta|Provolone|Gruyere
Dances=Waltz|Tango|Salsa|Polka|Foxtrot|Moonwalk|Macarena|Ballet|Cha-cha|Two-step|Breaking|Conga
Dinosaurs=Triceratops|Stegosaurus|Velociraptor|T. rex|Brachiosaurus|Spinosaurus|Ankylosaurus|Allosaurus|Iguanodon|Diplodocus|Raptor|Pachycephalosaurus
Things in space=Comet|Nebula|Saturn|Asteroid|Black hole|Neptune|Galaxy|Moon|Quasar|Supernova|Mars|Satellite
Tools=Hammer|Wrench|Chisel|Pliers|Drill|Handsaw|Level|Screwdriver|Clamp|Sander|Crowbar|Tape measure
Card and dice games=Poker|Crazy Eights|Go Fish|Solitaire|Yahtzee|Blackjack|Hearts|Cribbage|Old Maid|Euchre|War|Snap
Instruments=Trombone|Oboe|Tuba|Cello|Banjo|Flute|Harp|Bassoon|Ukulele|Bagpipes|Clarinet|Xylophone
Sports=Curling|Lacrosse|Rowing|Cricket|Fencing|Hockey|Archery|Judo|Rugby|Badminton|Diving|Ringette
Trees=Maple|Birch|Cedar|Willow|Oak|Spruce|Elm|Redwood|Aspen|Fir|Palm|Hemlock
Hats=Beret|Toque|Fedora|Sombrero|Top hat|Bowler|Cowboy|Beanie|Helmet|Crown|Bonnet|Visor
Shoes=Sneaker|Sandal|Clog|Loafer|Slipper|Stiletto|Flip-flop|Moccasin|Cleat|Ski boot|Rain boot|High-top
Cars and trucks=Pickup|Minivan|Convertible|Sedan|Hatchback|Limousine|Ambulance|Dump truck|Taxi|Jeep|Station wagon|Fire truck
Birds=Loon|Puffin|Raven|Osprey|Robin|Pelican|Flamingo|Owl|Magpie|Heron|Chickadee|Ostrich
Fish=Salmon|Halibut|Tuna|Trout|Cod|Herring|Pike|Perch|Swordfish|Clownfish|Sardine|Walleye
Desserts=Tiramisu|Brownie|Nanaimo bar|Cheesecake|Pavlova|Eclair|Sundae|Butter tart|Cobbler|Pudding|Baklava|Macaron
Superhero powers=Flying|Invisibility|X-ray vision|Super speed|Mind reading|Shape-shifting|Time travel|Super strength|Force field|Laser eyes|Teleporting|Stretchy arms
Camping gear=Tent|Sleeping bag|Lantern|Cooler|Bug spray|Hatchet|Tarp|Camp stove|Canteen|Headlamp|Folding chair|Marshmallow stick
Body parts=Elbow|Ankle|Spleen|Eyebrow|Kneecap|Thumb|Shin|Nostril|Collarbone|Kidney|Earlobe|Tongue
School subjects=Algebra|Chemistry|History|Geography|Biology|Physics|Spelling|Woodshop|Drama|French|Gym|Calculus
Colours=Teal|Maroon|Crimson|Indigo|Turquoise|Beige|Magenta|Lavender|Scarlet|Navy|Ivory|Fuchsia
Weather=Blizzard|Drizzle|Tornado|Hail|Fog|Heat wave|Monsoon|Sleet|Thunder|Frost|Hurricane|Sunshine
Furniture=Ottoman|Bookcase|Futon|Dresser|Bunk bed|Recliner|Bar stool|Nightstand|Couch|Coffee table|Bean bag|Hammock
Jobs=Plumber|Dentist|Lawyer|Barber|Electrician|Librarian|Welder|Astronaut|Baker|Mechanic|Florist|Lifeguard
Candy=Lollipop|Gummy bear|Licorice|Jawbreaker|Caramel|Fudge|Taffy|Candy cane|Mint|Jelly bean|Toffee|Cotton candy
Vegetables=Zucchini|Turnip|Celery|Spinach|Parsnip|Radish|Kale|Leek|Asparagus|Cabbage|Eggplant|Beet
Bugs=Ladybug|Mosquito|Cricket bug|Termite|Beetle|Wasp|Earwig|Moth|Firefly|Cockroach|Dragonfly|Flea
Countries=Peru|Norway|Kenya|Japan|Brazil|Iceland|Egypt|Vietnam|Portugal|Jamaica|Nepal|Morocco"""
SO = {k: v.split("|") for k, v in (ln.split("=") for ln in SO.split("\n"))}

# ------------------------------------------------ Merch Madness
MS_DRAW = """A champion|An animal with a job|Your spirit vegetable|A monster having a good day|A tiny hero|Something with too many legs|A villain on vacation|A very fancy bird|A robot with feelings|The world's worst superhero
A fish with a secret|A cowboy, but not human|Your favourite snack, alive|Something haunted|An athlete who should not be an athlete|A dinosaur with a hobby|A wizard at work|A cat in charge|Something exploding|A legend""".replace("\n", "|").split("|")
MS_IDEA = """A motto for your whole family|Something a sore winner would say|Advice nobody asked for|A terrible life lesson|A brag about something boring|What your dog would put on a shirt|A warning label for yourself|Something your grandma would wear proudly
A slogan for a gym that gave up|The best excuse ever|What a raccoon would say|A battle cry for Mondays""".replace("\n", "|").split("|")
MS_BOT = """BORN TO NAP|I PEAKED IN GRADE THREE|NOT TODAY, GEESE|100% THAT MOOSE|ASK ME ABOUT MY SOUP|LEGALLY A CHAMPION|I BRAKE FOR SNACKS|TOO TIRED TO LOSE|MY OTHER SHIRT IS CLEAN|WORLD'S OKAYEST LEGEND
FEAR THE POTATO|I CAME, I SAW, I LEFT EARLY|SMELLS LIKE VICTORY|DO NOT FEED|CERTIFIED GOBLIN|EMOTIONALLY A TRUCK""".replace("\n", "|").split("|")
