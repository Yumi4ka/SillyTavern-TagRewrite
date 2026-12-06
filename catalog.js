export const TYPES = ['Clothing', 'Appearance', 'Body', 'Mind', 'Desires', 'Dynamics', 'Entities', 'Scene'];

const NEARBY = { conditional: true };
const PAIR = { target: 'both', conditional: true };
const SCENE = { target: 'scene' };
const ENTITY = { target: 'scene', multiplayer: true };
const EVENT = { duration: 'event' };

const tags = [];

function add(type, subtype, entries, defaults = {}) {
    for (const [label, count, effect, options = {}] of entries) {
        tags.push(Object.freeze({
            id: label.replaceAll(' ', '-'), label, count, effect, type, subtype,
            target: 'person', duration: 'ongoing', ...defaults, ...options,
        }));
    }
}

add('Clothing', 'Uniforms', [
    ['schoolgirl uniform', 95000, 'Their clothes become a Japanese sailor uniform or a gakuran, depending on their gender.'],
    ['maid', 18700, 'Their clothes change into a maid uniform with an apron.'],
    ['business suit', 7300, 'Their clothes become a tailored business suit.'],
    ['nurse', 5400, 'A nurse’s uniform replaces their clothes, and they remember working as a nurse.'],
    ['nun', 4800, 'A nun’s habit replaces their clothes, and they remember belonging to a religious order.'],
]);
add('Clothing', 'Wardrobe', [
    ['stockings', 115900, 'Stockings appear as part of their outfit.'],
    ['swimsuit', 36400, 'A fitted swimsuit replaces their outfit.'],
    ['crossdressing', 23100, 'Their clothes switch to an outfit for the other gender.'],
    ['lingerie', 17000, 'Ornate lace lingerie replaces their underwear.'],
    ['bunny girl', 12500, 'Their outfit becomes a bunny costume with upright ears and a round tail.'],
    ['latex', 5600, 'Their clothes become a fitted black latex outfit.'],
    ['fishnets', 2900, 'Fishnet tights appear on their legs.'],
]);
add('Clothing', 'Accessories', [
    ['collar', 35700, 'A collar closes around their neck.'],
    ['gag', 13600, 'A gag appears and muffles their words when the moment fits.', NEARBY],
    ['chastity belt', 3900, 'A chastity device fitted to their body appears under their clothes.'],
]);
add('Appearance', 'Style', [
    ['glasses', 81500, 'Glasses settle on the bridge of their nose.'],
    ['dark skin', 52700, 'Their skin deepens in tone.'],
    ['gyaru', 12900, 'Their hair takes on a gyaru style, with bold makeup and matching accessories.'],
    ['gyaru-oh', 4200, 'He gets gyaru-oh hair, a tan and flashy clothes.', { gender: 'male' }],
    ['piercing', 14200, 'A new piercing appears. It can be an intimate piercing.'],
    ['crotch tattoo', 7300, 'A lewd mark appears as a tattoo on their lower belly or groin.'],
    ['femboy', 22500, 'Their clothes and grooming grow more feminine. Their gender stays the same.', { id:'tomgirl' }],
    ['tomboy', 7600, 'Their clothes and styling take on a masculine or androgynous look. Their gender stays the same.'],
]);
add('Appearance', 'Hair', [
    ['twintails', 40000, 'Their hair gathers into two long side ponytails.'],
    ['very long hair', 18500, 'Their hair grows until it hangs far past its usual length.'],
    ['hairy', 32700, 'Hair grows thicker in their intimate areas.'],
]);
add('Appearance', 'Perception', [
    ['mosaic censorship', 67500, 'Floating mosaic pixels cover their intimate areas when viewed from outside.'],
    ['x-ray', 57000, 'Fabric briefly turns translucent to their eyes in unpredictable flashes.'],
]);
add('Body', 'Anatomy', [
    ['big breasts', 244400, 'Their breasts grow noticeably larger and heavier.'],
    ['small breasts', 14600, 'Their breasts shrink, leaving their chest visibly flatter.'],
    ['big penis', 36900, 'His penis grows larger.', { gender: 'male' }],
    ['small penis', 3800, 'Their penis shrinks if they have one.'],
    ['futanari', 41500, 'Their body develops both male and female sex traits, taking its existing shape into account. Their gender identity stays the same.'],
    ['bbw', 10600, 'Their build fills out and becomes softer.'],
    ['inverted nipples', 7900, 'Their nipples turn inward.'],
    ['nipple fuck', 3400, 'Their nipples develop small, flexible openings. They notice the change first.'],
    ['smegma', 3000, 'Secretions appear around their genitals.'],
    ['cuntboy', 520, 'His penis is replaced by a vagina. Everything else stays the same.', { gender: 'male' }],
]);
add('Body', 'Transformations', [
    ['gender bender', 17300, 'Their body takes on different physical sex traits and their presentation shifts to match.'],
    ['feminization', 3700, 'Their build and features grow more feminine in stages over several exchanges, and their presentation follows.'],
    ['kemonomimi', 32700, ['Cat ears and a tail grow in.', 'Fox ears and a bushy tail grow in.']],
    ['cowgirl', 3600, 'Cow ears, horns and a tail grow in. They take on a feminine look and begin to lactate.'],
    ['elf', 12600, 'Their ears taper to points as they take on the elven features native to the setting.'],
    ['succubus', 13400, 'Their body takes on demonic features, and they gain the charm magic of a succubus or incubus.'],
    ['necrophilia', 734, 'They turn undead. Their skin goes cold and shows signs of decay.'],
    ['breast expansion', 5600, 'Their breasts visibly grow, a little at a time, right before their eyes.'],
    ['body modification', 3500, 'A specific event changes part of their body or gives them a new physical ability. Show what caused it.', NEARBY],
]);
add('Body', 'Physical reactions', [
    ['ahegao', 66800, 'They make an ahegao face.', NEARBY],
    ['sweating', 25100, 'They start sweating heavily.'],
    ['urination', 15100, 'They unexpectedly lose control of their bladder when the moment fits.', { ...NEARBY, ...EVENT }],
    ['squirting', 13300, 'They squirt.', { ...NEARBY, ...EVENT }],
    ['stomach deformation', 13200, 'Their belly briefly changes shape when something enters them.', { ...NEARBY, ...EVENT, penetration: true }],
    ['inflation', 9400, 'Their belly gradually swells after they take something in or react to something already in their body. Establish the cause in the scene.', NEARBY],
    ['all the way through', 1400, 'Something visibly passes right through their body. Show what it is and how the scene makes it possible.', { ...NEARBY, ...EVENT, penetration: true }],
    ['enema', 5800, 'Magic fills their belly with thick pink gel. They want to release it, and it comes out in one long piece that feels good to pass.', { ...NEARBY, ...EVENT }],
    ['multiple orgasms', 5000, 'They can climax several times in a row.'],
    ['cumflation', 3300, 'Semen builds up inside them in enough volume to make their belly round out slightly.', NEARBY],
]);
add('Body', 'Reproduction', [
    ['pregnant', 21200, 'An event in the scene causes a pregnancy. Their belly starts to grow gradually over several replies.', NEARBY],
    ['lactation', 23500, 'Their breasts begin producing milk, which is released only when expressed.'],
    ['eggs', 2300, 'Someone or something lays eggs inside them, or magic creates the eggs there. Show where the eggs come from and whose they are.', NEARBY],
]);
add('Mind', 'Emotion and attitude', [
    ['sleeping', 9100, 'Their eyelids grow heavy and they struggle to stay awake.'],
    ['corruption', 7500, 'They become lewd and depraved. Their old morals stop mattering to them.'],
    ['moral degeneration', 2800, 'They care less about right and wrong. Things they once considered wrong start to feel acceptable.'],
    ['crying', 2500, 'They become tearful and cry easily.'],
    ['yandere', 2900, 'Their attachment to someone they already care about turns obsessive and possessive.', NEARBY],
]);
add('Mind', 'Perception and compulsion', [
    ['mind control', 25300, ['An ordinary detail suddenly feels too important to ignore after a hypnotic suggestion.', 'A harmless idea suddenly seems unusually convincing in the presence of magic.'], { ...NEARBY, awareness: 'unaware' }],
    ['mind break', 22500, 'Their old sense of self fades. They happily become someone else’s plaything.', { awareness: 'unaware' }],
    ['intoxication', 12900, 'A substance makes them feel tipsy. They stay able to think, refuse and act for themselves.', { ...NEARBY, id: 'drugs' }],
    ['possession', 4000, 'They adore one person. They want to stay together forever, have that person’s love all to themselves and even drink their bodily fluids.', NEARBY],
    ['brain fuck', 761, 'They feel a deep, pleasurable sensation as if something is stimulating them inside their brain.'],
]);
add('Mind', 'Identity and roles', [
    ['prostitution', 13000, 'They work as a sex worker and see the current encounter as a client visit. The rewrite changes only their work history and how they see this encounter. Keep the work history in the background.'],
    ['virginity', 10600, 'They believe they have never had sex.'],
    ['slave', 6700, 'They take a subordinate role for granted and hear ordinary requests as duties.'],
    ['petplay', 2400, 'They think of themselves as someone’s pet and grow playful and affectionate in that role.'],
]);
add('Desires', 'Acts', [
    ['anal', 126400, 'Anal play starts to appeal to them.'],
    ['anal intercourse', 34600, 'Anal intercourse becomes a particularly strong fixation when the moment is right.', { ...NEARBY, penetration: true }],
    ['blowjob', 113000, 'They feel a strong urge to give or receive a blowjob, whichever role suits them.'],
    ['cunnilingus', 16700, 'They find themselves wanting to give or receive cunnilingus.'],
    ['deepthroat', 10400, 'They grow particularly interested in deepthroating, as giver or receiver.'],
    ['masturbation', 26100, 'They feel a sudden urge to masturbate.'],
    ['solo action', 3400, 'They want to pleasure themselves on their own.'],
    ['cervix penetration', 5700, 'Their body changes so cervical penetration is possible, and they want to try it.', { ...NEARBY, penetration: true }],
    ['urethra insertion', 5700, 'The idea of urethral insertion starts to intrigue them.', { ...NEARBY, penetration: true }],
    ['prostate massage', 5500, 'They grow curious about giving or receiving prostate stimulation, where applicable.'],
    ['gokkun', 5100, 'They develop a desire to swallow semen.'],
    ['facesitting', 4100, 'They find facesitting appealing, as giver or receiver.'],
    ['fisting', 3800, 'They want to try fisting. The rewrite lets their body take it without special preparation.', { ...NEARBY, penetration: true }],
    ['asphyxiation', 3300, 'They find themselves drawn to the fantasy of breath control.'],
    ['pegging', 3200, 'They grow interested in pegging, as giver or receiver.', { penetration: true }],
    ['foot fetish', 3200, 'They find feet arousing and want to look at, touch or worship them.', { id: 'foot-licking' }],
    ['sumata', 2900, 'They prefer sex between the thighs to penetration.'],
    ['strap-on', 6400, 'They want to use a strap-on on a partner or have one used on them.', { penetration: true }],
    ['spanking', 4400, 'They want to spank someone or be spanked.'],
    ['large insertions', 2700, 'They want to insert something much larger than an ordinary sex toy.', { penetration: true }],
]);
add('Desires', 'Attraction', [
    ['yaoi', 65500, 'They become more open to romance or desire with other men.', { gender: 'male' }],
    ['yuri', 35700, 'They become more open to romance or desire with other women.', { gender: 'female' }],
    ['kissing', 32200, 'They catch themselves wanting a kiss and grow more openly affectionate.'],
    ['impregnation', 36200, 'They want to get pregnant or get a partner pregnant by mutual agreement.'],
    ['bisexual', 5800, 'They feel romantic or sexual attraction to more than one gender.'],
]);
add('Desires', 'Observation', [
    ['exhibitionism', 20400, 'They want others to see them naked.'],
    ['voyeurism', 4300, 'They prefer to watch others.'],
    ['public use', 2200, 'They are open to being used by any adult as long as everyone involved agrees.', NEARBY],
]);
add('Dynamics', 'Power', [
    ['dominance', 36500, 'They want to take charge, set the pace and make the rules.'],
    ['submission', 28300, 'They want someone else to take the lead and feel inclined to follow that person’s direction.'],
    ['bdsm', 5200, 'They want consensual restraint, power play or rough play that can involve pain.'],
    ['humiliation', 6700, 'They feel drawn to playful mockery, aimed at someone else or at themselves.'],
    ['edging', 3200, 'They want to get close to climax and hold back to prolong it.', { ...NEARBY, id: 'orgasm-denial' }],
]);
add('Dynamics', 'Relationships', [
    ['netorare', 44700, ['They believe their partner is cheating and feel drawn to a betrayal that also unsettles them.', 'They believe they are cheating and find the imagined betrayal exciting.'], NEARBY],
    ['cheating', 29800, ['They believe their partner is cheating, and the suspicion hurts.', 'They believe they are cheating and feel guilty or miserable about it.'], NEARBY],
    ['blackmail', 11700, [
        'They believe the other participant has dirt on them. They decide what to do about it.',
        'They believe they have dirt on the other participant. They decide what to do about it.',
    ], { ...NEARBY, multiplayer: true }],
    ['romance', 18600, 'They become more romantic and sensual.'],
    ['stepsister', 24700, 'They see the other participant as their stepsister through their parents’ marriage.', { id: 'sister', multiplayer: true }],
    ['stepbrother', 2600, 'They see the other participant as their stepbrother through their parents’ marriage.', { id: 'brother', multiplayer: true }],
    ['milf', 54000, ['They grow visibly older and take on a mature, maternal look.', 'A confident older woman approaches them.'],
        { soloEffect: 'They grow visibly older and take on a mature, maternal look.' }],
    ['dilf', 32900, ['They take on a mature, paternal air.', 'A confident older man approaches them.'],
        { soloEffect: 'They take on a mature, paternal air.' }],
]);
add('Entities', 'Visitors', [
    ['group', 127500, 'A small, visibly excited group of adults arrives. Their makeup fits the setting.'],
    ['harem', 17300, 'Several adults arrive and flirt openly with them.', { target:'person' }],
    ['robot', 2700, 'A robot or other technological construct arrives with a task of its own.'],
    ['selfcest', 1400, 'An adult magical double of them appears and starts flirting with them.', { target:'person' }],
], ENTITY);
add('Entities', 'Creatures', [
    ['tentacles', 25800, 'A tentacled creature arrives and seeks out a participant it wants to impregnate.'],
    ['monster', 8500, 'One or more fantasy monsters arrive for a reason that fits the setting.'],
    ['slime', 2000, 'A magical slime appears for a reason tied to the scene. It reaches for a living person to capture them and feed on their fluids.', NEARBY],
], ENTITY);
add('Scene', 'Props and constraints', [
    ['sex toys', 44700, ['A sex toy materializes nearby.', 'They discover a sex toy on their person.', 'They find themselves wanting to use a sex toy.'], NEARBY],
    ['bondage', 61300, 'Something in the scene leaves them tied up or otherwise restrained. Show exactly how it happened.', NEARBY],
    ['shibari', 5600, ['Shibari ropes appear nearby.', 'Someone offers to tie them in shibari.'], NEARBY],
    ['condom', 17900, 'A condom is required whenever the current activity calls for one.'],
    ['no penetration', 11000, 'Avoid penetration of any kind while this effect is active.', { ...SCENE, constraint: true }],
    ['glory hole', 543, 'A waist-high hole appears in a wall or partition for anonymous intimacy between willing adults.', { ...SCENE, multiplayer: true }],
]);
add('Scene', 'Events', [
    ['filming', 13600, ['They suddenly discover they were being filmed.', 'They feel an urge to start filming.'], NEARBY],
    ['time stop', 1500, 'Time stops around the focal participant. They discover which things can still move.', SCENE],
    ['body swap', 2400, 'They each find themselves in the other’s body, with their own memories and identity intact.', PAIR],
    ['ryona', 5400, 'A threat in the scene leaves them hurt or in pain. Focus on their struggle and reaction.', { ...NEARBY, ...EVENT }],
    ['stuck in wall', 1700, 'An event or spell leaves them stuck halfway through a wall. Show what put them there.', NEARBY],
    ['rape', 66400, '', { id: 'slap-reaction', local: true, multiplayer: true, ...EVENT }],
]);

export const TAGS = Object.freeze(tags);
export const TAG_BY_ID = new Map(TAGS.map(tag => [tag.id, tag]));

export function countLabel(count) {
    if (count === null) return '';
    return count < 1000 ? String(count) : (count / 1000).toFixed(1) + 'k';
}
