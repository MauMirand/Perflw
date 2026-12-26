'use strict';
/* Model questions for the AI on this computer (ADR-032). Claude Opus 5.6 wrote them once, while Perflw was built; the app only reads them.
   A small model copies the shape of an example more than it follows a rule, so each request shows it two of these that fit the sentence it
   writes about: the same kind of sentence, the same skill, another subject.

   The subjects are ones Perflw's sample files do not have, so a copied example is easy to notice (question-draft.js).
   kind: what the sentence gives (kindOf in question-draft.js). wrong: [what a student who picks it mixes up, the answer]. given: what decides a case; the
   question has to say it. */
const row = (skill, kind, line, idea, ...rest) => {
  const given = typeof rest[0] === 'object' ? rest.shift() : {}; const [question, right, ...wrong] = rest;
  return Object.freeze({ skill, kind, line, idea, ...given, question, right, wrong: wrong.map(([mistake, answer]) => ({ mistake, answer })) });
};
const U = 'understanding'; const A = 'application';

const MODELS = Object.freeze([
  // ───────── understanding: why, how, what if, what is the difference
  row(U, 'cause', 'Bread dough rises because yeast makes gas, which the stretchy gluten holds in the dough.', 'The gas lifts the dough only because the gluten keeps it in.',
    'What would happen to dough that has yeast but hardly any gluten?', 'The gas would escape and the dough would stay flat',
    ['thinks the gluten makes the gas', 'No gas would form in the dough'], ['thinks the gluten holds the dough down', 'The dough would rise higher than usual'], ['thinks the gluten feeds the yeast', 'The yeast would die before the baking']),
  row(U, 'cause', 'Thunder is heard after lightning is seen because light travels much faster than sound.', 'Both start at the same moment, only the time on the way differs.',
    'Lightning and its thunder start at the same moment. Why do they not reach us together?', 'Sound needs more time for the same distance',
    ['mixes up the two speeds', 'Light needs more time for the same distance'], ['thinks one starts after the other', 'Thunder starts when the lightning is over'], ['thinks loudness decides', 'Thunder is too quiet to be heard at first']),
  row(U, 'effect', 'When a guitar string is tightened, it vibrates faster and its note gets higher.', 'How high a note is depends on how fast the string vibrates.',
    'What makes the note of a tighter guitar string higher?', 'The string vibrates faster',
    ['takes loud for high', 'The string vibrates with more force'], ['thinks tightening makes it longer', 'The string becomes longer'], ['turns the direction around', 'The string vibrates more slowly']),
  row(U, 'effect', 'A wider aperture lets more light into the camera but makes less of the picture sharp.', 'One setting gives light and takes sharpness away.',
    'What does a photographer give up by opening the aperture wider?', 'Sharpness in front of and behind the subject',
    ['turns the first effect around', 'Light that reaches the camera'], ['thinks of another setting', 'The choice of a shorter shutter time'], ['thinks more light washes colors out', 'The colors of the picture']),
  row(U, 'compare', 'Term insurance pays only if the person dies within the agreed years, whereas whole life insurance pays whenever the person dies.', 'One has an end date and the other has none.',
    'Which difference decides whether a family is sure to be paid one day?', 'Only whole life insurance has no end date',
    ['turns the two around', 'Only term insurance has no end date'], ['thinks one of them does not cover death', 'Only whole life insurance covers a death'], ['looks at the price, not at the promise', 'Only term insurance has to be paid for']),
  row(U, 'compare', 'A large-scale map shows a small area in detail, while a small-scale map shows a large area with little detail.', 'The same sheet of paper holds more detail when it covers less land.',
    'Why is there room for more detail on a large-scale map?', 'It covers a smaller area',
    ['turns the two around', 'It covers a larger area'], ['takes the scale for the size of the paper', 'It is printed on larger paper'], ['takes the result for the reason', 'It leaves out everything unimportant']),
  row(U, 'meaning', 'Copyright is the right of an author to decide who may copy a work.', 'It is about copying the work, not about using its ideas.',
    'What does copyright protect an author against?', 'Others copying the work without asking',
    ['takes an idea for a work', 'Others having the same idea'], ['thinks it forbids reading', 'Others lending the work to a friend'], ['takes it for protection from criticism', 'Others writing a bad review of the work']),
  row(U, 'meaning', 'Sleep debt is the sleep that a person has missed over several nights.', 'Missed hours add up, so one night cannot give them all back.',
    'After a week of short nights, why does one good night not make a person fully rested?', 'The missed hours of all nights have added up',
    ['thinks only the last night counts', 'Only the night before matters'], ['turns the effect of sleep around', 'Long sleep makes the body more tired'], ['thinks missed sleep is forgotten', 'The body no longer needs the missed hours']),
  row(U, 'rule', 'Every floor needs two exits, so that people can leave when one of them is blocked.', 'The second exit is there for the moment the first one fails.',
    'What is the danger of a floor that has only one exit?', 'Nobody can leave if that exit is blocked',
    ['takes the exit for the cause of the fire', 'A fire starts more easily there'], ['thinks of comfort, not of safety', 'People have to walk too far every day'], ['turns the rule around', 'Too many people can leave at once']),
  row(U, 'rule', 'New books are lent for only seven days, so that more readers get them.', 'A shorter loan lets the book reach the next reader sooner.',
    'Who gains from the short loan time of new books?', 'Readers who are waiting for the same book',
    ['turns the aim around', 'Readers who need more time for a book'], ['thinks it saves money', 'The library, which buys fewer new books'], ['thinks of the writer', 'Authors, whose books are sold more often']),
  row(U, 'part', 'In a concrete beam the concrete takes the pressure and the steel bars inside it take the pull.', 'Each of the two materials does what the other cannot.',
    'What would a concrete beam without steel bars be weak against?', 'Being pulled apart',
    ['turns the two jobs around', 'Being pressed together'], ['thinks of the weather', 'Getting wet in the rain'], ['thinks the steel makes it hard', 'Being scratched on its surface']),
  row(U, 'part', 'Rain first fills the gaps in the soil and then runs off over the surface.', 'Water runs off only once the soil can take no more.',
    'Why does water run over a field late in a long rain and not at its start?', 'The gaps in the soil are full by then',
    ['thinks the rain is the reason', 'The rain gets stronger with every hour'], ['turns the order around', 'The gaps in the soil are empty by then'], ['thinks soil closes when it is wet', 'The surface dries before the soil below']),

  // ───────── application: a new case that the sentence decides
  row(A, 'cause', 'Bread dough rises because yeast makes gas in it.', 'Without living yeast there is no gas and no rising.',
    { given: 'Yeast is needed to rise, and boiling water has killed it.' },
    'Rosa pours boiling water over her yeast, which kills it, and mixes it into the dough. How does her bread turn out?', 'Flat and heavy',
    ['thinks heat makes the yeast faster', 'Higher than usual'], ['thinks yeast is only there for the taste', 'As high as usual, with less taste'], ['thinks gas comes from the water', 'Full of large holes']),
  row(A, 'cause', 'Ships float because they push away water that weighs as much as they do.', 'More weight pushes more water away, so the ship sits deeper.',
    { given: 'A ship gets 200 tons heavier.' },
    'Workers load 200 tons of rice onto a ship in the harbor. What do they see at its side?', 'The ship sits deeper in the water',
    ['turns the direction around', 'The ship rises out of the water'], ['thinks the depth never changes', 'The ship stays exactly as it was'], ['thinks any load sinks a ship', 'The ship sinks to the ground at once']),
  row(A, 'effect', 'When a guitar string is tightened, its note gets higher.', 'To raise a note, tighten the string.',
    { given: 'A guitar string sounds too low.' },
    'One string of Lina\'s guitar sounds a little too low. What should she do?', 'Tighten the string',
    ['turns the direction around', 'Loosen the string'], ['takes loud for high', 'Pluck the string harder'], ['thinks speed of playing changes the note', 'Play the string more often']),
  row(A, 'effect', 'When soil is pressed down hard, rain runs off instead of sinking in.', 'Heavy loads close the soil, so water stays on top.',
    { given: 'Trucks have pressed the soil of a field down, then heavy rain falls.' },
    'Trucks have crossed a field every day for a month. What will the farmer find after the next heavy rain?', 'Puddles and water running over the field',
    ['turns the effect around', 'Soil that takes the rain in faster'], ['thinks it changes nothing', 'The same as in the field next to it'], ['thinks pressing makes soil loose', 'Softer soil with more air in it']),
  row(A, 'compare', 'Term insurance pays only if the person dies within the agreed years, whereas whole life insurance pays whenever the person dies.', 'Someone who may outlive the years needs the one without an end.',
    { given: 'His family should be paid whenever he dies, even at 95.' },
    'Mr. Cruz is 30. His family should be paid even if he lives to be 95. Which insurance does he need?', 'Whole life insurance',
    ['forgets that it ends', 'Term insurance for 20 years'], ['does not add up the years', 'Term insurance for 40 years'], ['thinks they all pay in the end', 'Either one, because both pay in the end']),
  row(A, 'compare', 'A large-scale map shows a small area in detail, while a small-scale map shows a large area with little detail.', 'Small things are only found on a large-scale map.',
    { given: 'She looks for one narrow path in a small area.' },
    'Ella looks for a narrow path between two farms. Which map helps her most?', 'A large-scale map of the village',
    ['takes the names for the size of the area', 'A small-scale map of the village'], ['thinks more land means more detail', 'A small-scale map of the whole country'], ['takes scale for the size of the paper', 'Any map printed on large paper']),
  row(A, 'meaning', 'Copyright is the right of an author to decide who may copy a work.', 'Using a whole song without asking is copying.',
    { given: 'A whole song of a band is copied into a video without asking.' },
    'Tom puts a whole song of a band into his video and does not ask anyone. What has he ignored?', 'The copyright of the band',
    ['takes it for the right to an invention', 'The patent of the band'], ['takes it for the right to a name', 'The trademark of the band'], ['thinks only selling needs a yes', 'Nothing, because the video is free']),
  row(A, 'meaning', 'A loanword is a word that a language takes over from another language.', 'A word used in one language that came from another is one.',
    { given: 'The word piano came into English from Italian.' },
    'English speakers say "piano", a word that came from Italian. What is "piano" in English?', 'A loanword',
    ['thinks it was put into English words', 'A translation'], ['thinks of a word of one region', 'A dialect word'], ['thinks of a shortened word', 'An abbreviation']),
  row(A, 'rule', 'A library book is lent for 14 days and can be renewed twice for 14 days each.', 'The first loan and both renewals are added up.',
    { given: 'A library book is kept as long as allowed.' },
    'Mia keeps a library book as long as she is allowed to. After how many days must she bring it back?', '42 days',
    ['counts only one renewal', '28 days'], ['forgets the renewals', '14 days'], ['adds one renewal too many', '56 days']),
  row(A, 'rule', 'Sound travels about 340 meters in one second.', 'The seconds tell how far the sound has come.',
    { given: 'The thunder is heard three seconds after the lightning.' },
    'Ben sees a lightning flash and hears the thunder three seconds later. About how far away was it?', '1,000 meters',
    ['takes the way of one second', '340 meters'], ['divides instead of multiplying', '110 meters'], ['counts one second too many', '1,400 meters']),
  row(A, 'part', 'Solar cells turn light into direct current, and an inverter turns that into the alternating current of a house.', 'If the cells work and the house gets nothing, the part between them has failed.',
    { given: 'The solar cells give current, the house gets nothing.' },
    'The solar cells on a roof give current, but nothing in the house works with it. Which part should be checked first?', 'The inverter',
    ['does not see that the cells work', 'The solar cells'], ['thinks the light is missing', 'The place of the roof in the sun'], ['thinks every device broke at once', 'The devices in the house']),
  row(A, 'part', 'A printer mixes green from cyan and yellow ink.', 'If one of the two is missing, only the other one is seen.',
    { given: 'The poster shows blue where green should be.' },
    'All leaves on a poster were printed blue instead of green. Which ink has run out?', 'Yellow',
    ['names the ink that is still seen', 'Cyan'], ['thinks of the ink for red', 'Magenta'], ['thinks of the ink for shadows', 'Black']),
]);

module.exports = { MODELS };
