// A compact built-in emoji set for the picker. Each entry is "emoji keywords...".

export type EmojiCategory = {
  key: string;
  icon: string;
  items: { emoji: string; words: string }[];
};

const parse = (lines: string) =>
  lines
    .trim()
    .split('\n')
    .map((line) => {
      const [emoji, ...words] = line.trim().split(' ');
      return { emoji, words: words.join(' ') };
    });

export const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    key: 'smileys',
    icon: '😀',
    items: parse(`
😀 grin happy smile
😃 smile happy joy
😄 laugh happy smile
😁 grin beam teeth
😆 laugh squint
😅 sweat nervous laugh
🤣 rofl rolling laugh
😂 joy tears laugh cry
🙂 slight smile
🙃 upside down silly
😉 wink
😊 blush smile happy
😇 angel halo innocent
🥰 love hearts adore
😍 heart eyes love
🤩 star struck wow
😘 kiss blow love
😗 kiss
😚 kiss closed eyes
😋 yum tasty delicious
😛 tongue
😜 wink tongue crazy
🤪 zany crazy goofy
😝 squint tongue
🤑 money rich dollar
🤗 hug hugging
🤭 oops giggle hand
🤫 shush quiet secret
🤔 think thinking hmm
🤐 zipper mouth secret
🤨 raised eyebrow sus
😐 neutral meh
😑 expressionless
😶 no mouth silent
😏 smirk
😒 unamused meh
🙄 eye roll
😬 grimace awkward
😌 relieved calm
😔 pensive sad
😪 sleepy
🤤 drool
😴 sleep zzz tired
😷 mask sick
🤒 sick fever
🤕 hurt injured bandage
🤢 nausea sick green
🤮 vomit sick
🥵 hot sweat
🥶 cold freezing
🥴 woozy drunk dizzy
😵 dizzy
🤯 mind blown exploding
🤠 cowboy
🥳 party celebrate birthday
😎 cool sunglasses
🤓 nerd geek
🧐 monocle curious
😕 confused
😟 worried
🙁 frown sad
😮 open mouth wow surprised
😯 hushed surprised
😲 astonished shocked
😳 flushed embarrassed
🥺 pleading puppy eyes
😦 frowning
😧 anguished
😨 fearful scared
😰 anxious sweat
😥 sad relieved
😢 cry sad tear
😭 sob crying
😱 scream fear shock
😖 confounded
😣 persevere
😞 disappointed
😓 downcast sweat
😩 weary tired
😫 tired exhausted
🥱 yawn bored
😤 triumph huff angry
😡 angry rage mad
😠 angry mad
🤬 cursing swearing
😈 devil smiling evil
👿 devil angry
💀 skull dead
☠️ skull crossbones
💩 poop
🤡 clown
👻 ghost
👽 alien
🤖 robot
`),
  },
  {
    key: 'people',
    icon: '👋',
    items: parse(`
👋 wave hello bye
🤚 raised back hand
✋ hand stop high five
🖖 vulcan
👌 ok perfect
🤌 pinched fingers italian
✌️ peace victory
🤞 fingers crossed luck
🤟 love you
🤘 rock horns metal
🤙 call me shaka
👈 point left
👉 point right
👆 point up
👇 point down
☝️ index up
👍 thumbs up like yes
👎 thumbs down dislike no
✊ fist
👊 punch fist bump
🤛 left fist
🤜 right fist
👏 clap applause
🙌 raise hands celebrate
👐 open hands
🤲 palms up
🤝 handshake deal
🙏 pray please thanks
✍️ writing
💅 nails
💪 muscle strong flex
🦾 robot arm
🧠 brain smart
👀 eyes look
👁️ eye
👅 tongue
👄 mouth lips
👶 baby
🧒 child
👦 boy
👧 girl
🧑 person
👨 man
👩 woman
🧓 older person
👴 old man
👵 old woman
👮 police cop
🕵️ detective
💂 guard
👷 construction worker
🤴 prince
👸 princess
🧑‍⚕️ doctor health
🧑‍🍳 cook chef
🧑‍🔧 mechanic
🧑‍🚒 firefighter
🧑‍✈️ pilot
🦸 superhero
🦹 villain
🧛 vampire
🧟 zombie
🏃 run running
💃 dance woman
🕺 dance man
👯 party bunny
🧘 yoga meditate
`),
  },
  {
    key: 'animals',
    icon: '🐶',
    items: parse(`
🐶 dog puppy
🐱 cat kitten
🐭 mouse
🐹 hamster
🐰 rabbit bunny
🦊 fox
🐻 bear
🐼 panda
🐨 koala
🐯 tiger
🦁 lion
🐮 cow
🐷 pig
🐸 frog
🐵 monkey
🙈 see no evil monkey
🙉 hear no evil
🙊 speak no evil
🐔 chicken
🐧 penguin
🐦 bird
🦅 eagle
🦉 owl
🦇 bat
🐺 wolf
🐴 horse
🦄 unicorn
🐝 bee
🦋 butterfly
🐌 snail
🐞 ladybug
🐢 turtle
🐍 snake
🦖 dinosaur trex
🐙 octopus
🦈 shark
🐬 dolphin
🐳 whale
🐠 fish
🌵 cactus
🌲 tree pine
🌴 palm tree
🍀 clover luck
🌹 rose flower
🌸 blossom flower
🌻 sunflower
🌈 rainbow
☀️ sun
🌙 moon night
⭐ star
🔥 fire lit hot
💧 drop water
🌊 wave ocean
❄️ snow cold
⚡ lightning
`),
  },
  {
    key: 'food',
    icon: '🍔',
    items: parse(`
🍏 green apple
🍎 apple red
🍌 banana
🍉 watermelon
🍇 grapes
🍓 strawberry
🍒 cherries
🍑 peach
🍍 pineapple
🥭 mango
🥑 avocado
🌶️ chili pepper hot
🌽 corn
🥕 carrot
🥐 croissant
🍞 bread
🧀 cheese
🥚 egg
🍳 cooking fried egg
🥓 bacon
🥩 steak meat
🍗 chicken leg
🌭 hot dog
🍔 burger hamburger
🍟 fries
🍕 pizza
🥪 sandwich
🌮 taco
🌯 burrito
🥗 salad
🍝 pasta spaghetti
🍜 ramen noodles
🍣 sushi
🍤 shrimp
🍩 donut
🍪 cookie
🎂 cake birthday
🍰 cake slice
🧁 cupcake
🍫 chocolate
🍬 candy
🍿 popcorn
☕ coffee
🍵 tea
🥤 soda drink
🧋 boba bubble tea
🍺 beer
🍻 beers cheers
🍷 wine
🥂 champagne toast
🍸 cocktail
🥃 whiskey
`),
  },
  {
    key: 'activity',
    icon: '⚽',
    items: parse(`
⚽ soccer football
🏀 basketball
🏈 american football
⚾ baseball
🎾 tennis
🏐 volleyball
🎱 pool billiards 8 ball
🏓 ping pong
🥊 boxing glove
🥋 martial arts
🎯 target bullseye dart
⛳ golf
🎣 fishing
🏋️ weight lifting gym
🚴 cycling bike
🏆 trophy win
🥇 gold medal first
🥈 silver medal
🥉 bronze medal
🎮 video game controller
🕹️ joystick arcade
🎲 dice game
🃏 joker cards
🎰 slot machine casino
🎨 art paint
🎬 movie film
🎤 microphone sing karaoke
🎧 headphones music
🎸 guitar
🎹 piano keyboard
🥁 drum
🎉 party popper celebrate tada
🎊 confetti
🎁 gift present
🎈 balloon
`),
  },
  {
    key: 'travel',
    icon: '🚗',
    items: parse(`
🚗 car
🚕 taxi
🚙 suv
🚌 bus
🏎️ race car
🚓 police car
🚑 ambulance
🚒 fire truck
🚚 truck delivery
🚜 tractor
🏍️ motorcycle bike
🛵 scooter
🚲 bicycle
🚨 siren police light
🚦 traffic light
⛽ fuel gas station
🚁 helicopter
✈️ plane airplane flight
🚀 rocket
🛥️ boat
⚓ anchor
🗺️ map
📍 pin location
🏠 house home
🏢 office building
🏥 hospital
🏦 bank
🏪 store shop
🏰 castle
⛺ tent camping
🌃 night city
🌆 city sunset
🏖️ beach
🏝️ island
🌋 volcano
⛰️ mountain
`),
  },
  {
    key: 'objects',
    icon: '💡',
    items: parse(`
⌚ watch
📱 phone mobile
💻 laptop
⌨️ keyboard
🖥️ computer desktop
📷 camera photo
🎥 video camera
📺 tv television
📞 telephone call
⏰ alarm clock
⌛ hourglass time
💡 idea light bulb
🔦 flashlight torch
💸 money flying
💵 dollar cash
💰 money bag
💳 credit card
💎 gem diamond
🔧 wrench tool
🔨 hammer
🔫 water pistol gun
💣 bomb
🔪 knife
🛡️ shield
🔑 key
🔒 lock
🚪 door
🛏️ bed
🛒 shopping cart
📦 package box
✉️ envelope mail
📝 memo note
📅 calendar
📌 pushpin
✂️ scissors
💊 pill medicine
💉 syringe
🧸 teddy bear
`),
  },
  {
    key: 'symbols',
    icon: '❤️',
    items: parse(`
❤️ heart love red
🧡 orange heart
💛 yellow heart
💚 green heart
💙 blue heart
💜 purple heart
🖤 black heart
🤍 white heart
💔 broken heart
❣️ heart exclamation
💕 two hearts
💞 revolving hearts
💓 beating heart
💗 growing heart
💖 sparkling heart
💘 cupid arrow heart
💯 hundred perfect
💢 anger
💥 boom collision
💫 dizzy star
💦 sweat drops
💨 dash wind
💬 speech bubble chat
💭 thought bubble
💤 zzz sleep
✅ check done yes
❌ cross no wrong
❗ exclamation
❓ question
‼️ double exclamation
⚠️ warning
🚫 prohibited no
⛔ no entry
🔞 adult
♻️ recycle
✨ sparkles
🎵 music note
➕ plus
➖ minus
🆗 ok button
🆕 new
🆒 cool
🔴 red circle
🟢 green circle
🔵 blue circle
`),
  },
];

/** Every emoji matching a search term (word starts), in category order. */
export function searchEmoji(term: string) {
  const query = term.trim().toLowerCase();
  if (!query) return [];
  const results: string[] = [];
  for (const category of EMOJI_CATEGORIES) {
    for (const item of category.items) {
      if (item.words.split(' ').some((word) => word.startsWith(query))) results.push(item.emoji);
    }
  }
  return results;
}
