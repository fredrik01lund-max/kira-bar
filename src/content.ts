/**
 * Alt innhold på ett sted. Bare fakta som er bekreftet: adresse, telefon, åpningstider (Google-profilen),
 * priser og navn (drikkemenyen), og det eieren har fortalt. Ikke legg til tider, tilbud eller retter som ikke er bekreftet.
 */
export const INFO = {
  name: 'Kira Bar & Restaurant',
  address: ['17, 20-22 Main Road', 'Bophut, Koh Samui', 'Surat Thani 84320, Thailand'],
  phone: '+66 95 421 1287',
  phoneHref: 'tel:+66954211287',
  hours: '14:00 to 02:00 every day',
  facebook: 'https://www.facebook.com/p/kira-bar-restaurant-61572102791082/',
  messenger: 'https://m.me/61572102791082',
  maps: 'https://maps.google.com/?cid=4403024120088442939',
  tripadvisor: 'https://www.tripadvisor.com/Restaurant_Review-g1179396-d34862850-Reviews-Kira_bar_restaurant-Bophut_Ko_Samui_Surat_Thani_Province.html',
  reviewGoogle: 'https://search.google.com/local/writereview?placeid=ChIJLROK9SzxVDAROzhZ5xuvGj0',
  reviewTrip: 'https://www.tripadvisor.com/UserReviewEdit-g1179396-d34862850',
  /** Inngangen, fra Google Maps. */
  geo: [9.560898, 100.0222095] as const,
};

export const SECTIONS = [
  { n: 1, short: 'Pim', color: '#f6c81a', title: 'Pim & pool', line: 'Pim runs the bar. Ask her for a game' },
  { n: 2, short: 'Cocktails', color: '#1f6fd1', title: 'Cocktails', line: 'See the menu and watch Pim mix one' },
  { n: 3, short: 'Food', color: '#e23b2e', title: 'Food', line: "Food from Pim's kitchen" },
  { n: 4, short: 'Sport', color: '#7a3fb0', title: 'Sport', line: "Today's big matches. Ask Pim to put yours on" },
  { n: 5, short: 'Talk', color: '#ff6a2b', title: 'Conversations', line: 'Questions to get a chat going at the bar' },
  { n: 6, short: 'Birthdays', color: '#1f9d55', title: 'Birthdays', line: 'Celebrate with Pim at Kira' },
  { n: 7, short: 'Quiz', color: '#8d2b2b', title: 'Quiz & karaoke', line: 'The days change, so check Facebook' },
  { n: 8, short: 'Find us', color: '#15151a', title: 'Find us', line: 'Main Road in Bophut, look for the blue neon sign' },
];

/** p = pris i baht. pick = anbefalt på menyen (tommel opp). */
export type Item = { name: string; p?: number | string; note?: string; pick?: boolean };
export type Group = { title: string; note?: string; items: Item[] };

/** Farger til drinken Pim lager når du velger en: [i glasset, mikseren, pynten]. Anslag – Pim bør se over. */
export const LOOKS: Record<string, [string, string, string]> = {
  'Gin & Tonic': ['#e4f3ff', '#cfe8ff', '#8fd14f'],
  'Mojito': ['#bfe69a', '#4fbf5a', '#2f9e4a'],
  'Kira Fire Garden': ['#ff7a9a', '#e23b5a', '#e2362b'],
  'Pornstar Martini': ['#ffb21f', '#ff8a1f', '#4a1d3a'],
  'Amaretto Sour': ['#e8b45a', '#c98a2e', '#e2362b'],
  'Whiskey Sour': ['#f0c060', '#d9a441', '#ffa51f'],
  'Old Fashioned': ['#b8651f', '#8a4b12', '#ffa51f'],
  'Cuba Libre': ['#5a2a0e', '#3b1a08', '#8fd14f'],
  'Sex on the Beach': ['#ff7a3a', '#ff4d6d', '#ffa51f'],
  'Mai Tai': ['#ff9a2e', '#c9601a', '#8fd14f'],
  'Vodka Red Bull': ['#e8c84a', '#d9b23a', '#f3ead2'],
  'Piña Colada': ['#fff3d6', '#ffe9a8', '#ffd23f'],
  'Blue Hawaii': ['#3aa8ff', '#2a67c9', '#ffd23f'],
  'Margarita': ['#d8f0a0', '#b9e07a', '#8fd14f'],
  'Apple Martini': ['#a8e05a', '#7fc93a', '#d8f26a'],
  'Screwdriver': ['#ffa51f', '#ff8a1f', '#ffa51f'],
  'Aperol Spritz': ['#ff6a2b', '#ff8a3a', '#ffa51f'],
  'Tequila Sunrise': ['#ff8a2a', '#e2362b', '#ffa51f'],
  'Moscow Mule': ['#f0e6c0', '#e0d09a', '#8fd14f'],
  'Black Russian': ['#2a160c', '#1b0e07', '#f3ead2'],
  'White Russian': ['#e8d8c0', '#fff6ec', '#5a2a0e'],
  'Long Island Iced Tea': ['#b8742a', '#8a4b12', '#ffe14a'],
};

export const MENU: Group[] = [
  {
    title: 'Premium cocktails',
    items: [
      { name: 'Gin & Tonic', p: 200, note: 'Base price. Or pick your own gin and tonic: 80 + your gin (6 cl).' },
      { name: 'Mojito', p: 200, note: 'Classic, mango, strawberry or passion fruit' },
      { name: 'Kira Fire Garden', p: 200, note: 'Chilli rum, lemongrass syrup, citrus juice, pink Smirnoff', pick: true },
      { name: 'Pornstar Martini', p: 250, note: 'Vodka, vanilla, fresh passion fruit, citrus', pick: true },
      { name: 'Amaretto Sour', p: 250, note: 'Disaronno, fresh lime, syrup, egg white', pick: true },
      { name: 'Whiskey Sour', p: 250, note: 'Whiskey, fresh lime, syrup, egg white' },
      { name: 'Old Fashioned', p: 300, note: 'Premium whiskey, brown sugar, bitters, orange peel' },
    ],
  },
  {
    title: 'Kira cocktails',
    items: [
      { name: 'Cuba Libre', p: 180 },
      { name: 'Sex on the Beach', p: 200, pick: true },
      { name: 'Mai Tai', p: 200, pick: true },
      { name: 'Vodka Red Bull', p: 250 },
      { name: 'Piña Colada', p: 200 },
      { name: 'Blue Hawaii', p: 200 },
      { name: 'Margarita', p: 200, note: 'Spicy or normal', pick: true },
      { name: 'Apple Martini', p: 200, pick: true },
      { name: 'Screwdriver', p: 200 },
      { name: 'Aperol Spritz', p: 200 },
      { name: 'Tequila Sunrise', p: 200 },
      { name: 'Moscow Mule', p: 200, pick: true },
      { name: 'Black Russian', p: 200 },
      { name: 'White Russian', p: 200 },
      { name: 'Long Island Iced Tea', p: 250 },
    ],
  },
  {
    title: 'Gin',
    items: [
      { name: "Gilbey's", p: 150 }, { name: "Gordon's", p: 180 }, { name: 'Bombay Sapphire', p: 200 },
      { name: 'Tanqueray', p: 250 }, { name: 'The Botanist Islay', p: 280, pick: true }, { name: "Hendrick's", p: 300 },
      { name: 'Roku Gin (Japan)', p: 300 }, { name: "Hendrick's Grand Cabaret", p: 300, pick: true },
    ],
  },
  {
    title: 'Whiskey',
    items: [
      { name: 'Hong Thong', p: 130, pick: true }, { name: 'Johnnie Walker Black Label', p: 260 }, { name: 'Jameson', p: 200 },
      { name: "Jack Daniel's", p: 200 }, { name: 'Chivas Regal', p: 250 }, { name: 'Monkey Shoulder', p: 270, pick: true },
    ],
  },
  {
    title: 'Rum & liqueur',
    items: [
      { name: 'Sangsom', p: 130, pick: true }, { name: 'Havana Club', p: 160 }, { name: 'Bacardi', p: 160 },
      { name: 'Flor de Caña', p: 240, pick: true }, { name: 'Disaronno Amaretto', p: 190 },
    ],
  },
  {
    title: 'Beer',
    note: 'Large / small',
    items: [
      { name: 'Chang', p: '160 / 100' }, { name: 'Leo', p: '160 / 100' }, { name: 'Singha', p: '160 / 100' },
      { name: 'Tiger', p: '- / 100' }, { name: 'San Miguel', p: 120 }, { name: 'Heineken', p: 120 }, { name: 'Heineken 0.0%', p: 120 },
    ],
  },
  {
    title: 'Shots',
    items: [
      { name: 'Peppermint', p: 130 }, { name: 'Tequila Rose', p: 160 }, { name: 'B-52', p: 180 }, { name: 'Fireball', p: 180 },
      { name: 'Jäger Bomb', p: 180 }, { name: 'Jägermeister', p: 180 }, { name: 'Sambuca', p: 180 }, { name: 'Baileys', p: 180 },
    ],
  },
  {
    title: 'Wine & cider',
    items: [
      { name: 'White wine, glass', p: 200 }, { name: 'Red wine, glass', p: 200 }, { name: 'Moose cider', p: 120 }, { name: 'Smirnoff Ice', p: 120 },
    ],
  },
  {
    title: 'Soft drinks',
    items: [
      { name: 'Juice', p: 80, note: 'Orange, apple, cranberry, pineapple, passion fruit or young coconut' },
      { name: 'Coca-Cola / Coke Zero', p: 60 }, { name: 'Fanta', p: 60, note: 'Orange or strawberry' }, { name: 'Sprite', p: 60 },
      { name: 'Schweppes', p: 60 }, { name: 'Soda water', p: 60 }, { name: 'Red Bull', p: 60 }, { name: 'Fever-Tree tonic', p: 90 }, { name: 'Water', p: 30 },
    ],
  },
];

/** Små samtalestartere til «Conversations»-kula. */
export const STARTERS = [
  "What's the most useless talent you have?",
  'Which meal would you fly back to Samui for?',
  "What's a rule you break every time?",
  'Who taught you to play pool, and do they regret it?',
  'What did you believe as a kid for far too long?',
  "If a drink was named after you, what would be in it?",
  "What's the best bad decision you ever made on holiday?",
  'Which song do you know all the words to without wanting to?',
  'What would your nine-year-old self think of your job?',
  'Pineapple on pizza, yes or no? Ten words to defend it.',
  "What's the smallest thing that can make your whole day?",
  'Which sport would you be worst at in the Olympics?',
];

/** Det Pim sier ved bordet. */
/** Pims replikker i boblen. Hun snakker engelsk slik en thai gjør det: korte setninger, «na» og «ka». Vennlig, aldri harselas. */
export const PIM_LINES = {
  hello: 'Sawasdee ka! Play pool with me?',
  how: 'Drag back to aim, let go to shoot na.',
  back: 'You come back! Play again?',
  aim: 'No pressure na',
  shot: 'Oooh!',
  rest: ['Not bad na!', 'So cute shot!', 'Lucky lucky!', 'Same same, but I win.'],
  go: (title: string) => `${title} na?`,
};

/** Pims replikker når dere spiller et parti. */
export const GAME_LINES = {
  /** Åpningsreplikken, én per nivå (1 = første parti, 4 = som på Kira). */
  start: ['OK! You break first na.', 'You beat me last time. Now I try harder na. You break.', 'OK, no more nice Pim ka. You break.', 'Now I play like at Kira na. You break.'],
  rules: 'First to 5 wins. Black ball last ka, it counts 2.',
  youPot: ['Oh! Good shot na.', 'Wow, you can play!', 'Hmm. Not bad ka.', 'Lucky lucky. Do again?'],
  youMiss: [
    'You miss! My turn na',
    'Thank you ka. So kind.',
    'So close. Not really na.',
    'Oh. You aim there on purpose?',
    'Ball is shy today na?',
    'Aiya. Come Kira, practise with me ka.',
    'You need practice. I am at Kira every day na.',
    'Nice try na. Real table at Kira is waiting.',
    'Hmm. Maybe you better at darts ka?',
    'I see why you play on phone na',
  ],
  youScratch: ['White ball in hole! That one not on the menu ka.', 'Wrong ball na! White one stay on table.', 'Oops. Hole say thank you ka'],
  early8: 'Black ball is last ka! No cheating na',
  pimPot: ['Easy na.', 'One more ka.', 'Same same.', 'I play every day na.', 'You take notes na?', 'Watch and learn ka'],
  pimMiss: ['Oh no, your turn ka.', 'Aiya! Your turn.', 'I let you play na.', "I give you chance. Don't waste ka."],
  pimScratch: 'Oops! You see nothing na. Your turn.',
  pimEarly8: 'Oops, black ball too early. Your turn ka.',
  pimWins: 'I win ka! Want revenge? Come Kira, real table na',
  youWin: 'You win?! Lucky lucky. Come Kira, we play for real na!',
};

/** Små hemmeligheter du finner ved å trykke rundt i lokalet. */
export const SECRET_LINES = {
  bull: ['Bullseye?! OK, who are you ka', 'Bullseye! Now try on the real board na.'],
  dartOk: ['Not bad na. Real darts at Kira ka.', 'Ooh, close! One more ka.', 'OK OK, you can throw na.'],
  dartBad: ['Careful! That one nearly hit the TV na', 'The board is the round thing ka', 'Hmm. Maybe pool is your game na.'],
  dragon: ['He likes you ka', "Shh, don't wake him na.", 'He only blinks for nice people ka.'],
  mic: ['You sing first na', 'Mic is ready. Are you ka?', 'I sing, you dance. Deal na?'],
};
