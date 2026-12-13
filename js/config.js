/* Constants shared across the app: settings defaults, word lists, the sample text. */

export const WPM = 130;                 // speaking speed used for time estimates
export const MIN_SECTION_WORDS = 25;    // chunk mode: shorter paragraphs are merged
export const STEP_MIN = 5, STEP_MAX = 50, STEP_DELTA = 5;
export const XP = { level: 10, noPeek: 5, master: 50, recital: 20 };
export const DEFAULT_SETTINGS = { step: 20, style: 'random', chunk: false, hints: true, adaptive: true, challenge: false };
export const STYLE_OPTS = [
  ['random', '🎲 Random', 'any word'],
  ['easy',   '🌱 Easy start', 'small words first'],
  ['hard',   '🔥 Hard start', 'key words first'],
];
// Short "glue" words in English and French. The hiding styles use both lists together;
// language detection (text.js) compares how many of each a script contains.
export const STOP_WORDS_EN = new Set(('a an the and or but if of to in on at by for with from as is are was were be been it its this that these those ' +
  'there their they them we our you your he she his her i me my not no so than then too very can will just also about into over').split(' '));
export const STOP_WORDS_FR = new Set(('le la les un une des du de d l et ou mais si à au aux en dans sur par pour avec sans ce cet cette ces il elle ils elles on nous vous ' +
  'je tu me te se ne pas plus que qui quoi dont où est sont été être a ont son sa ses leur leurs notre nos votre vos mon ma mes ton ta tes y').split(' '));
export const STOP_WORDS = new Set([...STOP_WORDS_EN, ...STOP_WORDS_FR]);

// Script languages (SPEC 6.10). 'auto' guesses from the text.
export const LANGS = { 'en-US': 'English', 'fr-FR': 'Français' };
export const LANG_OPTS = [['auto', 'Auto'], ['en-US', 'English'], ['fr-FR', 'Français']];

// Voice practice preferences (saved in data.prefs.voice)
export const DEFAULT_VOICE = { enabled: false, stallMs: 3000, cursor: true, privateMode: false, noticeSeen: false };
export const LINES = ["You've got this!", 'Read it out loud!', 'Almost there!', 'No peeking… unless you need to 😉',
  'One level at a time!', 'Your brain is a muscle. Flex it!', 'Practice makes perfect!'];
export const SAMPLE = {
  title: 'Sample: Why sleep matters',
  content: `Good morning everyone. Today I want to talk about something we all do every night, yet rarely think about: sleep. On average, we spend about a third of our lives asleep, and that time is anything but wasted.

While we sleep, the brain sorts through everything we experienced during the day. It strengthens the memories that matter and quietly lets go of the rest. This is why a good night's rest before an exam is often worth more than one more hour of revision.

Sleep also protects the body. It helps regulate our mood, our appetite and our immune system. People who regularly sleep less than six hours are more likely to get sick, and they find it harder to concentrate.

So tonight, try something simple: put your phone away thirty minutes before bed, keep your room dark and cool, and go to sleep at the same time as yesterday. Your future self will thank you. Thank you for listening.`
};
