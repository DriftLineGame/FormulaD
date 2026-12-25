"""Caption packs for Meme Deck, writing styles for Caption This, and the bolder extras. One caption per line.
The packs marked bold=True only show up when Settings > Prompts is set to Bolder. They're cheeky and dark-ish, never explicit."""
import prompts7 as P7
L = lambda s: [x.strip() for x in s.strip().split("\n") if x.strip()]
PACKS = {
"classic": dict(name="The Classics", color="#8d5bff", icon="⭐", cards=P7.CARDS),
"family": dict(name="Family Drama", color="#ff5fa2", icon="🏠", cards=L("""
When Mom uses your full name
When Dad says he knows a shortcut
Everyone acting normal two seconds after a huge argument
When your sibling gets away with it again
The group photo after take number nineteen
When Grandpa finds the volume button
When your parents tell the waiter it's your birthday
Dad seeing the thermostat at 22
Mom hearing a crash followed by silence
When the family group chat gets hold of a new emoji
Me watching my sibling get in trouble for once
When an aunt says “you've gotten so big”
When you're told company is coming in ten minutes
Dad explaining the rules of a game he is about to cheat at
When everyone's talking and nobody's listening
When you ask who used all the hot water
Mom “just resting her eyes” during the movie
The one who said they didn't want any and then ate yours
When someone brings up the thing we agreed not to bring up
When the youngest gets the front seat
Dad when a stranger compliments his lawn
When you call someone by the dog's name
When Mom finds the mugs in your room
The moment before somebody cries at a board game
When you find out they've been telling that story wrong for years
When your parents try to use slang
What the neighbours think goes on in our house
When someone says “let's all go for a nice walk”""")),
"work": dict(name="Work and Bills", color="#2f8bff", icon="💼", cards=L("""
When the meeting could have been an email
Me on my first day versus me now
When a customer says “it must be free then”
When the boss walks by and you start typing nothing
Checking my bank account after one normal weekend
When your shift ends in four minutes and someone walks in
Customer service voice versus real voice
When someone microwaves fish at work
When you hit reply all by accident
Me calculating if I can afford to be sick tomorrow
When the schedule comes out and you're on every weekend
When the printer senses your fear
When you're asked to train the new person and you've been there a week
The face I make when someone says “we're like a family here”
When you see a coworker at the grocery store
When payday and rent day are the same day
When the self-checkout wants to call someone over
Looking busy with ten minutes left
When the manager says “got a minute?”
When someone takes credit for your idea
When you get home and realize you're still wearing the name tag
When the coffee machine is broken
When you open your taxes
My last two brain cells at 4:55 on a Friday
When a kid asks what I do all day
When the job posting says “fast-paced environment”""")),
"food": dict(name="Food Problems", color="#ff8a1f", icon="🍕", cards=L("""
When the recipe says “prep time: 10 minutes”
When you bite into a raisin that should have been chocolate
Me guarding my fries
When the leftovers you dreamed about all day are gone
When the pizza arrives and you pretend you aren't home alone
The smoke alarm announcing dinner
When you say you'll just have one chip
When someone orders exactly what you wanted
Watching the microwave count down from three
When you take a bite and it is lava
When the waiter walks toward you, then past you
When you try something “a little spicy”
When the smell of bacon reaches your room
How I look eating a burger with no shame
When somebody says they don't like cheese
When you cook for two hours and eat in four minutes
When the last slice is just sitting there
When the salad is the healthiest part of a bad decision
When the bag opens and it's mostly air
When someone offers you “healthy” brownies
When you drop your food and look around before deciding
When the ice cream place is closed for the season
Me explaining why breakfast can be supper
When you're full but dessert is a separate stomach""")),
"online": dict(name="Phones and Internet", color="#19b8a6", icon="📱", cards=L("""
When you like a photo from three years ago by accident
When the video call freezes on your worst face
Me reading the comments like it's the news
When they're typing, then they stop
When you've been muted the whole time
Your screen time report on Sunday morning
When you're at one percent with no charger
When the front camera opens by surprise
When somebody replies “k”
When your message was meant for someone else
How I look versus how the filter looks
When the ad knows what you said out loud
When you forget your password and it says you can't use an old one
When you've scrolled so far you meet your own reflection
When Grandma discovers voice notes
When the wifi password is on a tiny sticker behind the couch
When you prove you're not a robot and fail
When someone holds their phone on speaker in public
When you accept all the cookies
When the update takes your whole evening
When someone screenshots your story
When the algorithm decides who you are now
When you've been left on read since Tuesday
When someone says “hold on, let me find the video”""")),
"school": dict(name="School Days", color="#ffb000", icon="🎒", cards=L("""
When the teacher says “this will be on the test”
When you study the wrong chapter
Me presenting a project I finished in the hallway
When someone reminds the teacher about homework
When you get called on and you were on another planet
When the group project has one worker
The bus ride home after the last exam
When you check the answer key and nothing matches
When the substitute puts on a movie
Reading the same sentence for the ninth time
When the fire drill saves you from a quiz
When the calculator gives you an answer with nine decimals
When you walk into the wrong classroom and commit to it
When picture day goes the way it always goes
Gym class on beep test day
When you hand in the test first and it isn't a good sign
When the bell rings but the teacher doesn't dismiss you
When your locker finally opens on try number six
When the essay needs 200 more words
When everyone else says the test was easy
When the band kid starts tapping on the desk
When it's 11:58 and it's due at midnight""")),
"outdoors": dict(name="Great Outdoors", color="#22a35a", icon="🏕️", cards=L("""
When you hear something breathing outside the tent
When the forecast said “sunny breaks”
Setting up the tent in the dark
When a raccoon finds the cooler
When the trail sign says “easy”
When the seagull makes eye contact with your lunch
Me three minutes into a hike
When the lake is “refreshing”
When you forget the one thing you had to bring
When the canoe starts leaning
When someone says they saw a bear
When the campfire smoke picks you personally
When the ferry leaves without you
When you try to look tough around a very large spider
When it rains sideways on the coast
When the fish was definitely this big
When you find a slug where you didn't want a slug
When the dog finds a puddle
When the GPS says “turn left” and it's the ocean
The drive home with sand in everything
When Canadian summer lasts one afternoon
When a goose decides it's your problem now
When you say “we don't need the map” """)),
"holiday": dict(name="Holidays and Parties", color="#e2344d", icon="🎉", cards=L("""
When you open socks and have to act thrilled
When the wrapping paper is better than the gift
Me after the second plate of Christmas dinner
When the tree falls over
When someone starts carols and won't stop
When the present clearly came from the gas station
When the lights worked in the box
When everybody sings happy birthday and you just sit there
When the piñata fights back
When you made eye contact with the mascot
When someone says “speech, speech!”
When the party ends but one guest does not
When the balloon pops right behind you
When you see the same gift you gave last year
When the kids wake up at 5 a.m.
When the ugly sweater isn't meant to be ugly
When you make it to midnight on New Year's by force
When the photo booth props come out
When it's your song and nobody else gets up
When you win the door prize and it's a candle
When the turkey is still frozen
When somebody says “let's go around and share”""")),
"awkward": dict(name="Painfully Awkward", color="#d14bd8", icon="😬", cards=L("""
When you hold the door for someone who is very far away
When you both step the same way four times
When you say goodbye and then walk in the same direction
When you forget someone's name mid-introduction
When your stomach joins the conversation
When you laugh at a joke you didn't hear
When the handshake turns into a hug halfway
When you trip and turn it into a jog
When someone catches you talking to yourself
When you pull a push door with confidence
When the elevator is silent and you have to sneeze
When you clap and you're the only one
When you call the teacher Mom
When your chair makes a noise and it was the chair
When you walk into a glass door and it was very clean
When you're singing and the music stops
When they show your baby photos to someone new
When you wave at a mannequin
When the hairdresser asks if you like it
When the whole restaurant turns around
When someone says “do you remember me?”
When you realize your shirt has been inside out since breakfast""")),
"dating": dict(name="Love and Disasters", color="#ff3b6b", icon="💔", bold=True, cards=L("""
When your ex likes your photo at 2 a.m.
The profile picture versus the person who shows up
When they say “I'm not like other people” and they're right
When you find out your ex is happy
Me telling everyone I'm fine after the breakup
When the first date brings a guitar
When they say “we should see other people” and they already are
When your crush asks you for advice about their crush
When the date says their mom is joining
Me rehearsing an argument in the shower
When someone says “my ex was crazy” about all nine of them
When the bill comes and they “forgot” their wallet
When you're third-wheeling so hard you're basically the spare tire
When the wedding toast gets a little too honest
When you see your ex in public looking amazing
When they reply after six days with “lol”
When you run into your ex and you're buying one frozen dinner
Couples who share one social media account
When they introduce you as “a friend”
When your friends finally tell you what they really thought of your ex
When someone brings a date to a breakup talk
When you swore you'd never text them again
When your parents ask if you're “seeing anyone”
What love looks like after eleven years and a mortgage
When the honeymoon phase meets the dishwasher
When they said they were “emotionally available” """)),
"dark": dict(name="Bad Decisions", color="#2b2147", icon="💀", bold=True, cards=L("""
My motivation every Monday at 6 a.m.
The mugshot they'll use on the news
When the therapist writes something down and underlines it
When the autopsy says “stubbornness”
The last photo before the insurance claim
When the family finds my search history at the funeral
When the devil on my shoulder has a really good point
Me telling the police officer it's my first time here
When you read your old diary and want to press charges
When the lawyer says “stop talking”
When you laugh at a funeral
The villain origin story nobody asked about
When karma finally gets your new address
When the ouija board spells your full name
The photo on my “do not let this person in” poster
When you wake up and choose violence, politely
When the cult seems really nice and has snacks
When you realize you're the problem
When the ghost in your house pays no rent
Me at my own intervention
When the obituary has to be “creative”
When you say “hold my drink” and nobody will
When the doctor says “huh, never seen that before”
When the genie says all sales are final
My guardian angel handing in their two weeks
When someone says “what's the worst that could happen?”
When your evil twin is the more responsible one
When the neighbour's camera got the whole thing """)),
}
STYLES = [
 dict(k="true", name="The True Story", ask="What's really going on in this photo?", eg="The day the canoe won", go=""),
 dict(k="movie", name="Movie Title", ask="If this photo was a movie, what's it called?", eg="Fast and Slightly Confused", go="The "),
 dict(k="news", name="Breaking News", ask="Write the news headline for this photo.", eg="Local man defeated by lawn chair", go="Local "),
 dict(k="think", name="Inner Thoughts", ask="What is someone in this photo thinking?", eg="Did I leave the oven on?", go="I "),
 dict(k="last", name="Famous Last Words", ask="What was said right before this photo?", eg="Relax, I watched a video about this", go="Relax, "),
 dict(k="review", name="One-Star Review", ask="Write a one-star review of this moment.", eg="Too much sand. Would not return.", go="One star. "),
 dict(k="museum", name="Museum Label", ask="It's in a museum now. What does the little sign say?", eg="Dad, asleep. Oil on couch, 2019", go=""),
 dict(k="warn", name="Warning Label", ask="What warning should come with this photo?", eg="Do not feed after 9 p.m.", go="Do not "),
 dict(k="chat", name="Group Chat", ask="What message got sent with this photo?", eg="ok nobody tell mom", go="ok "),
]
MLT_BOLD = L("""
Who's most likely to get banned from a buffet?
Who's most likely to text their ex by accident, on purpose?
Who's most likely to join a cult for the snacks?
Who's most likely to talk their way out of a speeding ticket?
Who's most likely to fake their own death to skip a wedding?
Who's most likely to be the villain in somebody else's story?
Who's most likely to have a secret second phone?
Who's most likely to get married in Las Vegas?
Who's most likely to cry in a parking lot, then go back in like nothing happened?
Who's most likely to hold a grudge from grade four?
Who's most likely to laugh at a funeral?
Who's most likely to be on a true crime show, as the neighbour?
Who's most likely to stalk an ex's new partner online until 3 a.m.?
Who's most likely to get kicked out of a movie theatre?
Who's most likely to survive prison by being weirdly popular?
Who's most likely to ruin a surprise and deny it forever?
Who's most likely to spend rent money on something ridiculous?
Who's most likely to start a rumour about themselves?
Who's most likely to have a warrant they don't know about?
Who's most likely to break up with someone over text?
Who's most likely to say what everyone is thinking at the worst time?
Who's most likely to haunt the family out of pure spite?
Who's most likely to marry somebody after six weeks?
Who's most likely to be banned from a group chat they created?""")
QUIPS_BOLD = L("""
The worst thing to say on a first date
What the family will fight over at my funeral
The real reason they got divorced
A terrible thing to whisper to a stranger on a plane
The worst possible tattoo to get on a dare
Something you never want to hear from your surgeon
What's really in the neighbour's shed
The worst thing to find in your partner's coat pocket
A dating profile that gets zero matches
What the judge said right before the sentence
The worst thing to yell during a wedding ceremony
The last thing you want your boss to find on your desk
An honest slogan for getting older
The worst last words
What your ex tells people about you
A terrible name for a retirement home
The text you should never send at 2 a.m.
What the ghost in your house complains about
The worst thing to say to a police officer
Something you'd only admit to the dog""")
