"""Prompts for Wavelength and Fake Facts (SCODE Party)."""

# ---------------------------------------------------------------- Wavelength spectrums (left, right)
WAVE = [l.split("|") for l in """Cold|Hot
Overrated|Underrated
Useless|Useful
Boring|Exciting
Cheap|Expensive
Bad movie|Great movie
Easy to spell|Hard to spell
Normal pet|Weird pet
Healthy food|Unhealthy food
Smells bad|Smells good
Forgettable|Unforgettable
Sad song|Happy song
Kid's food|Adult's food
Soft|Hard
Quiet|Loud
Tiny|Huge
Mild|Spicy
Easy job|Hard job
Ugly|Beautiful
Hated|Loved
Not a sandwich|Sandwich
Not a sport|Sport
Villain|Hero
Basic|Fancy
Low-effort gift|Thoughtful gift
Safe|Dangerous
Wet|Dry
Old-fashioned|Modern
Bad superpower|Great superpower
Lazy|Hard-working
Dumb idea|Genius idea
Unpopular opinion|Popular opinion
Calm animal|Scary animal
Rough|Smooth
Ordinary|Extraordinary
Bad habit|Good habit
Smells like Grandma's house|Smells like a new car
Dog person thing|Cat person thing
Overpriced|Worth every penny
Indoor activity|Outdoor activity
Fragile|Indestructible
Nerdy|Cool
Snack|Meal
Breakfast food|Dinner food
Winter|Summer
Bad first date|Great first date
Guilty pleasure|Proud pleasure
Weird to say at a funeral|Weird to say at a wedding
Bad name for a baby|Good name for a baby
Bad name for a dog|Good name for a dog
Easy to draw|Hard to draw
Cringe|Iconic
Mainstream|Niche
Fake|Real
Fiction|Non-fiction
Tastes bad|Tastes good
Sour|Sweet
Short-lived trend|Timeless classic
Would never eat|Would eat every day
Annoying sound|Pleasant sound
Bad advice|Good advice
Worst chore|Best chore
Low-key|Extra
Smart animal|Dumb animal
Round|Pointy
Light|Heavy
Simple|Complicated
Slow|Fast
Bad Christmas gift|Great Christmas gift
Naughty|Nice
Worst holiday|Best holiday
Bad pizza topping|Good pizza topping
Ugly sweater|Fashion statement
Weak|Strong
Messy|Tidy
Uncomfortable|Comfortable
Rare|Common
Worst smell|Best smell
Terrible song for karaoke|Perfect song for karaoke
Bad thing to yell in a library|Good thing to yell in a library
Scary|Cute
Underdressed|Overdressed
Harmless|Deadly
Old person thing|Young person thing
Hard to pronounce|Easy to pronounce
Unknown celebrity|Famous celebrity
Worst Disney movie|Best Disney movie
Bad car|Dream car
Normal|Suspicious
Tastes like childhood|Tastes like adulthood
Good at parties|Bad at parties
Mean|Kind
Sounds made up|Sounds real
Bad hiding spot|Great hiding spot
Easy to give up|Hard to give up
Morning person thing|Night owl thing
Worst way to die in a movie|Coolest way to die in a movie
Least romantic|Most romantic
Would survive a zombie apocalypse|Would not survive a zombie apocalypse
Worst vegetable|Best vegetable
Overcooked|Undercooked
Clean joke|Dirty joke
Bad tattoo|Good tattoo
Unhinged|Reasonable
Little-known fact|Common knowledge
Small talk topic|Deep talk topic
Childish|Mature
Worst job|Dream job
Most trustworthy|Least trustworthy
Feels like Monday|Feels like Friday
Ancient|Futuristic
Happens rarely|Happens daily
Underpaid|Overpaid
Sounds like a disease|Sounds like a dessert
Sounds like a wizard|Sounds like a dinosaur
Hard to find|Easy to find
Bad sitcom|Great sitcom
Worst fast food|Best fast food
Small problem|Big problem
Bad Olympic sport|Great Olympic sport
Fun to do alone|Fun to do with friends
Easy to learn|Hard to learn
Low-maintenance|High-maintenance
Gross|Delicious
Square|Circle
Gentle|Violent
Sketchy|Trustworthy
Worst superhero|Best superhero
Worst Canadian thing|Best Canadian thing
Good in a crisis|Bad in a crisis
Cheap date|Expensive date
Strange thing to collect|Normal thing to collect
Tame|Wild
Plain|Flavourful
Peasant food|Royal food
Minor inconvenience|Ruins your whole day
Bad smell in a car|Good smell in a car
Worst board game|Best board game
Worst wedding song|Best wedding song
Least likely to go viral|Most likely to go viral
Bad thing to find in your soup|Good thing to find in your soup
Not art|Art
Bad name for a band|Great name for a band
Bad thing to say on a first date|Good thing to say on a first date
Rarely say|Say all the time
Unrealistic|Realistic
Worst time to sneeze|Best time to sneeze
Thing you'd tell your mom|Thing you'd never tell your mom
Low quality|High quality
Underrated city|Overrated city
Better hot|Better cold
Bad excuse|Great excuse
Peaceful|Chaotic
Not a soup|Soup
Not a vegetable|Vegetable""".strip().split("\n")]

WAVE_BOT_CLUES = ["Pineapple", "Taxes", "Grandma", "Moose", "IKEA", "Socks", "Nickelback", "Tim Hortons", "Glitter", "Lasagna", "Mondays", "Hockey", "Crocs", "Raccoons"]

# ---------------------------------------------------------------- Fake Facts: (fact with ____, true answer)
FIB = [l.split("|") for l in """In 1932, Australia's army fought and lost the "Great ____ War".|Emu
The national animal of Scotland is the ____.|Unicorn
A group of flamingos is called a ____.|Flamboyance
A group of crows is called a ____.|Murder
Wombat poop is shaped like ____.|Cubes
Octopuses have ____ hearts.|Three
When the inventor of the Pringles can died, some of his ashes were buried in a ____.|Pringles can
Bananas are naturally slightly ____.|Radioactive
The dot over a lowercase "i" is called a ____.|Tittle
The plastic tip on the end of a shoelace is called an ____.|Aglet
Cleopatra lived closer in time to the ____ than to the building of the Great Pyramid.|Moon landing
Oxford University is older than the ____ Empire.|Aztec
In Switzerland, it's illegal to own just one ____, because they get lonely.|Guinea pig
The first product ever scanned with a barcode was a pack of ____.|Gum
Sea otters hold ____ while they sleep so they don't drift apart.|Hands
The Eiffel Tower gets about 15 cm taller in ____.|Summer
A day on Venus is longer than a ____ on Venus.|Year
Before video games, Nintendo was founded in 1889 to make ____.|Playing cards
Peanuts aren't actually nuts, they're ____.|Legumes
Kleenex tissues were first designed as filters for ____.|Gas masks
Play-Doh was originally sold as a ____ cleaner.|Wallpaper
Coca-Cola was originally sold as a ____.|Medicine
A shrimp's heart is located in its ____.|Head
Butterflies taste things with their ____.|Feet
Horses are physically unable to ____.|Throw up
Before rubber erasers, people used ____ to rub out pencil marks.|Bread
The Hawaiian alphabet has only ____ letters.|13
The shortest war in history lasted about ____ minutes.|38
The tongue of a blue whale can weigh as much as an ____.|Elephant
Sloths can hold their breath longer than ____.|Dolphins
Koalas have ____ that are almost identical to humans'.|Fingerprints
Goats have ____-shaped pupils.|Rectangle
Under its white fur, a polar bear's skin is ____.|Black
Lobster used to be so cheap it was fed to ____.|Prisoners
A "moment" was a medieval unit of time equal to ____ seconds.|90
The first alarm clock could only ring at ____ in the morning.|4
The town of St. Paul, Alberta built a landing pad for ____.|UFOs
Wawa, Ontario is famous for its giant statue of a ____.|Goose
Glendon, Alberta has a giant statue of a ____ on a fork.|Perogy
Sudbury, Ontario has a 9-metre-tall replica of a ____.|Nickel
Campbell River calls itself the "____ Capital of the World".|Salmon
Basketball was invented by a ____.|Canadian
The Hawaiian pizza was invented in ____.|Canada
The town of Vulcan, Alberta has a giant replica of the ____.|Starship Enterprise
The first webcam was set up to watch a ____.|Coffee pot
Google's original name was ____.|BackRub
Jeff Bezos almost named Amazon "____".|Relentless
Ed Headrick, who designed the modern Frisbee, had his ashes made into ____.|Frisbees
Abraham Lincoln is in the National ____ Hall of Fame.|Wrestling
Albert Einstein was once offered the job of ____ of Israel.|President
Napoleon was once attacked by a horde of ____.|Rabbits
During World War II, Queen Elizabeth II trained as a ____.|Mechanic
Mr. Rogers was an ordained ____.|Minister
Before he was famous, Harrison Ford worked as a ____.|Carpenter
Saturn is less dense than ____.|Water
In Japan, a popular Christmas dinner is ____.|KFC
In Norway, people hide their ____ on Christmas Eve so witches can't steal them.|Brooms
In Iceland, a giant Christmas cat is said to eat people who don't get new ____.|Clothes
The song "Jingle Bells" was originally written for ____.|Thanksgiving
Rudolph the Red-Nosed Reindeer was created to sell stuff for a ____.|Department store
Santa's postal code in Canada is ____.|H0H 0H0
The first artificial Christmas trees were made from dyed ____.|Goose feathers
Tinsel was originally made from real ____.|Silver
NORAD started tracking Santa because a newspaper ad misprinted a ____.|Phone number
The Monopoly man's name is Rich Uncle ____.|Pennybags
According to Sanrio, Hello Kitty is not a cat, she's a ____.|Little girl
Mickey Mouse's first spoken words were "____".|Hot dogs
Scooby-Doo's real first name is ____.|Scoobert
Pac-Man's shape was inspired by a ____.|Pizza
The name LEGO comes from Danish words meaning "____".|Play well
Mr. Potato Head was the first toy ever advertised on ____.|TV
Barbie's full name is Barbara Millicent ____.|Roberts
The record for the longest hiccup attack is ____ years.|68
It's impossible to hum while holding your ____.|Nose
The only part of the human body with no blood supply is the ____.|Cornea
The world's oldest known recipe is for ____.|Beer
The "Q" in Q-tips stands for ____.|Quality
The two M's in M&M's stand for Mars and ____.|Murrie
WD-40 is called that because it was the ____ try.|40th
Pepsi got its name from the word ____.|Dyspepsia
When it was invented, 7 Up contained the mood drug ____.|Lithium
The first YouTube video ever uploaded was filmed at a ____.|Zoo
The first text message ever sent said "____".|Merry Christmas
The first item ever sold on eBay was a broken ____.|Laser pointer
The animal in the Firefox logo is actually a ____.|Red panda
Bluetooth is named after a Viking ____.|King
The official name for the # symbol is the ____.|Octothorpe
Apple's very first logo showed ____ sitting under a tree.|Isaac Newton
A baby puffin is called a ____.|Puffling
A baby porcupine is called a ____.|Porcupette
A group of owls is called a ____.|Parliament
A group of ferrets is called a ____.|Business
A group of pugs is called a ____.|Grumble
A group of jellyfish is called a ____.|Smack
In seahorses, the ____ gives birth.|Male
Cats can't taste ____.|Sweetness
Crows can remember and hold grudges against human ____.|Faces
Squirrels accidentally plant thousands of ____ every year.|Trees
The loudest animal on Earth is the ____.|Sperm whale
Australia's lyrebird can perfectly imitate the sound of a ____.|Chainsaw
An ostrich's eye is bigger than its ____.|Brain
On Mars, sunsets are ____.|Blue
There are more ____ in the universe than grains of sand on Earth.|Stars
About one million Earths could fit inside the ____.|Sun
Astronauts say space smells like ____.|Seared steak
The first animal to orbit the Earth was a dog named ____.|Laika
Pluto hasn't finished a single orbit of the Sun since it was ____.|Discovered
Sharks have been around longer than ____.|Trees
T. rex lived closer in time to ____ than to the Stegosaurus.|Humans
Woolly mammoths were still alive when the ____ were being built.|Pyramids
The Hundred Years' War actually lasted ____ years.|116
Chris Hadfield recorded a music video on the space station covering "____".|Space Oddity
Sweden has a hotel rebuilt every winter entirely out of ____.|Ice
Finland hosts an annual ____-carrying championship.|Wife
In England, people chase a wheel of ____ down a steep hill every year.|Cheese
Extreme ____ is a real "sport" done on mountains and underwater.|Ironing
Thailand throws a giant annual buffet for ____.|Monkeys
Japan has an island overrun by friendly ____.|Rabbits
Iceland has no ____.|Mosquitoes
Ireland has no native ____.|Snakes
Bhutan measures Gross National ____.|Happiness
Wales has more ____ than people.|Sheep
The longest place name in the world is a hill in ____.|New Zealand
Russia is bigger than the dwarf planet ____.|Pluto
Ancient Egyptians slept on pillows made of ____.|Stone
A group of rhinos is called a ____.|Crash
A group of porcupines is called a ____.|Prickle
Male ____ show off by giving pebbles to females.|Penguins
A snail has about 14,000 ____.|Teeth
Honey found in ancient Egyptian tombs was still ____.|Edible
Cows have best ____ and get stressed when separated.|Friends
The fear of the number 13 is called ____.|Triskaidekaphobia
The Canadian $1 coin is nicknamed the "loonie" because it has a ____ on it.|Loon
A jiffy is an actual unit of ____.|Time
The inventor of the microwave discovered it when his ____ melted.|Chocolate bar
The ice cream cone was popularized at the 1904 World's Fair when an ice cream seller ran out of ____.|Bowls
Bubble wrap was originally invented to be ____.|Wallpaper
The tiny pocket inside the front pocket of jeans was made for ____.|Pocket watches
The machine that makes cotton candy was co-invented by a ____.|Dentist
The Statue of Liberty was originally ____-coloured before it turned green.|Copper
The Great Wall of China is held together partly with sticky ____.|Rice
Carrots were originally ____, not orange.|Purple
A cockroach can live for a week without its ____.|Head
Elephants can "hear" with their ____.|Feet
Dolphins sleep with one ____ open.|Eye
The hottest chili pepper in the world is the Carolina ____.|Reaper
Male ____ sing complex songs that can last for hours.|Humpback whales
A flock of ____ is called a "murmuration".|Starlings
Canada has more ____ than the rest of the world combined.|Lakes
Canada's national winter sport is hockey and its national summer sport is ____.|Lacrosse
The first-ever Tim Hortons opened in ____, Ontario.|Hamilton
In 1980, Terry Fox ran nearly a ____ every day.|Marathon
The beaver was saved from extinction partly because ____ went out of fashion.|Top hats
Vikings never actually wore ____ on their helmets.|Horns
In ancient Rome, a popular way to whiten teeth was gargling ____.|Urine
In medieval Europe, animals could be put on ____.|Trial
Ketchup was once sold in the 1830s as a cure for ____.|Indigestion
The world's first speeding ticket was for going ____ km/h.|13
A Boeing 747's wingspan is longer than the Wright brothers' first ____.|Flight""".strip().split("\n")]

FIB_BOT_LIES = ["Penguin", "Cheese", "Spaghetti", "Seven", "Moose", "A goat", "Banana", "Purple", "Elvis", "Socks", "Tuesday", "Bagpipes",
                "A llama", "Waffles", "Pickles", "Nine", "Grandma", "A pirate", "Mustard", "Bowling"]
