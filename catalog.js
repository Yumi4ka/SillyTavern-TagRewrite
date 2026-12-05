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
    ['schoolgirl uniform', 95000, 'An adult target magically appears in a school-inspired costume. Their age stays the same.'],
    ['maid', 18700, 'A maid uniform replaces the target’s outfit.'],
    ['business suit', 7300, 'A tailored business suit replaces the target’s outfit.'],
    ['nurse', 5400, 'The target gains a nurse uniform and believes that nursing is their occupation.'],
    ['nun', 4800, 'The target appears in a habit and believes they are a member of a religious order.'],
]);
add('Clothing', 'Wardrobe', [
    ['stockings', 115900, 'Stockings appear as part of the target’s outfit.'],
    ['swimsuit', 36400, 'The target’s outfit becomes a swimsuit that fits them.'],
    ['crossdressing', 23100, 'Magic dresses the target in clothes associated with a different gender presentation.'],
    ['lingerie', 17000, 'A set of ornate lace underwear appears on the target.'],
    ['bunny girl', 12500, 'A bunny costume with ears and a tail replaces the target’s outfit, whatever their gender.'],
    ['latex', 5600, 'The target appears in a fitted latex outfit.'],
    ['fishnets', 2900, 'The target is suddenly wearing fishnet tights.'],
]);
add('Clothing', 'Accessories', [
    ['collar', 35700, 'A collar appears around the target’s neck.'],
    ['gag', 13600, 'A gag materializes on the target in a fitting setting. Depict its practical effect on speech.', NEARBY],
    ['chastity belt', 3900, 'A chastity device fitted to the target’s anatomy materializes.'],
]);
add('Appearance', 'Style', [
    ['glasses', 81500, 'A pair of glasses appears on the target’s face.'],
    ['dark skin', 52700, 'The target’s skin becomes darker. Everything else about their identity stays consistent.'],
    ['gyaru', 12900, 'The target acquires gyaru-inspired makeup, hair styling, and styling details.'],
    ['piercing', 14200, 'One fitting piercing appears. Vary its location between plausible options.'],
    ['crotch tattoo', 7300, 'A small tattoo appears near the target’s lower hip, usually hidden by clothing.'],
    ['femboy', 22500, 'The target acquires a feminine style and presentation while keeping their gender.', { id:'tomgirl' }],
    ['tomboy', 7600, 'The target acquires a masculine or androgynous style while keeping their gender.'],
]);
add('Appearance', 'Hair', [
    ['twintails', 40000, 'The hair reshapes into two long side ponytails.'],
    ['very long hair', 18500, 'The target’s hair grows dramatically longer.'],
    ['hairy', 32700, 'The target grows thicker body hair, mostly in areas usually covered by clothes.'],
]);
add('Appearance', 'Perception', [
    ['mosaic censorship', 67500, 'Intimate areas are literally obscured by floating mosaic pixels as seen from outside.'],
    ['x-ray', 57000, 'The target gains unreliable X-ray sight that may briefly see through fabric.'],
]);
add('Body', 'Anatomy', [
    ['big breasts', 244400, 'The target’s chest becomes fuller and their top fits more snugly.'],
    ['small breasts', 14600, 'The target’s chest becomes flatter and their top fits more loosely.'],
    ['big penis', 36900, 'The target’s intimate anatomy increases in size. Show how the change affects the fit of their clothing.'],
    ['small penis', 3800, 'The target’s intimate anatomy decreases in size, changing how familiar clothing fits.'],
    ['futanari', 41500, 'The target gains a mix of physical sex traits. Show the change through their silhouette and the fit of their clothes.'],
    ['bbw', 10600, 'The target gains a fuller, softer build.'],
    ['inverted nipples', 7900, 'The target’s chest contour changes subtly inward.'],
    ['nipple fuck', 3400, 'A magical change leaves the target’s chest unexpectedly sensitive to the texture of their clothes.'],
    ['smegma', 3000, 'A temporary buildup makes the target uncomfortable and prompts a private cleanup.'],
]);
add('Body', 'Transformations', [
    ['gender bender', 17300, 'Magic changes the target’s physical sex traits and presentation. Fit the new presentation to the starting profile.'],
    ['feminization', 3700, 'The target gradually takes on a more feminine body and presentation, with changes unfolding over several replies.'],
    ['kemonomimi', 32700, ['The target gains cat ears and a tail.', 'The target gains fox ears and a tail.']],
    ['cowgirl', 3600, 'The target acquires cow ears, horns and a tail, and a feminine cow-person appearance.'],
    ['elf', 12600, 'The target becomes an elf, with pointed ears and setting-appropriate traits.'],
    ['succubus', 13400, 'The target becomes an adult succubus or a gender-appropriate counterpart, with demonic traits and charm magic.'],
    ['necrophilia', 734, 'The target transforms into an undead version of themselves with cold skin and visible decay.'],
]);
add('Body', 'Physical reactions', [
    ['ahegao', 66800, 'At a moment of overwhelming sensation, the target briefly makes an exaggerated, dazed face.', NEARBY],
    ['sweating', 25100, 'The target starts sweating heavily, even under ordinary conditions.'],
    ['urination', 15100, 'The target has a sudden accident when the setting makes it relevant.', { ...NEARBY, ...EVENT }],
    ['squirting', 13300, 'After an intense private moment, the target is startled to discover a small wet patch that needs cleaning up.', { ...NEARBY, ...EVENT }],
    ['stomach deformation', 13200, 'The target’s abdomen visibly changes shape during a relevant interaction.', { ...NEARBY, ...EVENT }],
    ['inflation', 9400, 'A magical substance or pressure causes the target’s abdomen to round out. Use an explanation native to the scene.', NEARBY],
    ['all the way through', 1400, 'An object or magical effect visibly passes through the target in a fantastical scene.', { ...NEARBY, ...EVENT }],
]);
add('Body', 'Reproduction', [
    ['pregnant', 21200, 'Magic causes a pregnancy. Explore when the adult target learns what has changed and how it affects their plans.'],
    ['lactation', 23500, 'The target starts producing milk. Treat it as a physical change that may affect daily routines.'],
    ['eggs', 2300, 'The adult target develops magical eggs internally. Let this manifest when the scene can accommodate it.', NEARBY],
]);
add('Mind', 'Emotion and attitude', [
    ['sleeping', 9100, 'A wave of drowsiness leaves the target on the brink of falling asleep.'],
    ['corruption', 7500, 'The target becomes increasingly uninhibited and dismissive of social conventions.'],
    ['moral degeneration', 2800, 'The target’s moral reservations erode to a significant degree, consistent with the world and their established motives.'],
    ['crying', 2500, 'The target unexpectedly begins to cry. Establish an immediate emotional or physical cause if it fits.', EVENT],
    ['yandere', 2900, 'The target becomes intensely possessive and obsessive toward a person already important to them.', NEARBY],
]);
add('Mind', 'Perception and compulsion', [
    ['mind control', 25300, ['A hypnotic suggestion makes an ordinary detail seem unexpectedly important to the target.', 'A magical presence makes a harmless idea feel unusually persuasive to the target. Leave the response up to them.'], { ...NEARBY, awareness: 'unaware' }],
    ['mind break', 22500, 'The target accepts a particular absurd contradiction as entirely normal and rationalizes clear inconsistencies.', { awareness: 'unaware' }],
    ['drugs', 12900, 'A clearly marked fictional potion appears. Its effect is disclosed up front. The target can choose whether to try it.', { ...NEARBY, mental: false }],
    ['possession', 4000, 'The target becomes obsessed with an existing person and interprets ordinary details through that fixation.', NEARBY],
]);
add('Mind', 'Identity and roles', [
    ['prostitution', 13000, 'The adult target believes their current occupation is sex work, interpreting the situation through that assumption.'],
    ['virginity', 10600, 'The target believes they have no previous sexual experience.'],
    ['slave', 6700, 'The target believes they occupy a subordinate role and reads mundane requests through that belief.'],
    ['petplay', 2400, 'The target thinks of themselves as a pet, becoming playful and affectionate in that role.'],
]);
add('Desires', 'Acts', [
    ['anal', 126400, 'The target develops an unexpected interest in anal play.'],
    ['anal intercourse', 34600, 'The target develops an intense anal fixation; when appropriate, make it a central theme.', { ...NEARBY, penetration: true }],
    ['blowjob', 113000, 'The target develops a strong desire to give or receive a blowjob, as appropriate to the target.'],
    ['cunnilingus', 16700, 'The target develops a desire to give or receive cunnilingus.'],
    ['deepthroat', 10400, 'The target acquires a pronounced interest in deepthroating, as giver or receiver.'],
    ['masturbation', 26100, 'The target develops an urge to masturbate.'],
    ['solo action', 3400, 'The target wants private solo activity and refuses participation from any other character.'],
    ['cervix penetration', 5700, 'The target becomes curious about an unfamiliar deep sensation low in the abdomen. Keep the private moment off-page and focus on their surprise afterward.', { ...NEARBY, penetration: true }],
    ['urethra insertion', 5700, 'The target becomes unusually aware of a sensitive area and takes a private moment to check how they feel.', { ...NEARBY, penetration: true }],
    ['prostate massage', 5500, 'The target grows curious about a private massage for deep tension in the lower body.'],
    ['gokkun', 5100, 'The target becomes fixated on a surprising aftertaste from a private moment and wants to talk about it.'],
    ['facesitting', 4100, 'The target develops an interest in facesitting, as giver or receiver.'],
    ['fisting', 3800, 'The target develops an interest in fisting.', { ...NEARBY, penetration: true }],
    ['asphyxiation', 3300, 'The target develops a fictional breath-control fixation. Keep it a narrative trait without real-world instructions.'],
    ['pegging', 3200, 'The target develops an interest in pegging, as giver or receiver.', { penetration: true }],
    ['foot licking', 3200, 'The target develops an interest in licking feet or having their feet licked.'],
    ['sumata', 2900, 'The target develops an interest in intercrural sex.'],
]);
add('Desires', 'Attraction', [
    ['yaoi', 65500, 'The male target grows more open to romantic or sexual attraction to other men.', { gender: 'male' }],
    ['yuri', 35700, 'The female target grows more open to romantic or sexual attraction to other women.', { gender: 'female' }],
    ['kissing', 32200, 'The target is more romantic and develops a desire for a kiss.'],
    ['impregnation', 36200, 'The adult target starts seriously considering having a child and may bring up the possibility with a partner.'],
]);
add('Desires', 'Observation', [
    ['exhibitionism', 20400, 'The target develops a desire to be seen in a suitably private or consensual adult setting.'],
    ['voyeurism', 4300, 'The target becomes curious about watching a private performance where the performers have welcomed spectators.'],
    ['public use', 2200, 'The adult target enjoys being the focus of attention and wonders about volunteering for a performance with an invited audience.', NEARBY],
]);
add('Dynamics', 'Power', [
    ['dominance', 36500, 'The target wants to take the lead, set rules, and steer the scene in their own manner.'],
    ['submission', 28300, 'The target wants to yield the lead and follow another participant’s direction when one is present.'],
    ['bdsm', 5200, 'The target develops an interest in negotiated power exchange and restraint.'],
    ['humiliation', 6700, 'The target becomes inclined to mock another participant or make themselves the butt of a joke, as appropriate.'],
    ['orgasm denial', 3200, 'The target wants to draw out the anticipation and pause the encounter before the tension breaks, if the other participant agrees.', NEARBY],
]);
add('Dynamics', 'Relationships', [
    ['netorare', 44700, ['The target believes a partner is being unfaithful and has a conflicted but intrigued reaction.', 'The target believes they are the unfaithful partner and enjoys the imagined betrayal.'], NEARBY],
    ['cheating', 29800, ['The target believes their partner is cheating and is distressed by it.', 'The target believes they are cheating and feels guilty or unhappy about it.'], NEARBY],
    ['blackmail', 11700, 'A staged secret becomes a playful bargaining chip in a game the participants agreed to. The target decides whether to play along.', { ...NEARBY, mental: false }],
    ['romance', 18600, 'The target grows more open to a romantic connection. Build it slowly through shared moments, with the other participant free to reciprocate.'],
    ['sister', 24700, ['The selected target is perceived as an adult stepsister.', 'The selected target’s established adult sister appears.'], NEARBY],
    ['brother', 2600, ['The selected target is perceived as an adult stepbrother.', 'The selected target’s established adult brother appears.'], NEARBY],
    ['milf', 54000, ['The adult target gains a mature maternal presence.', 'A confident mature woman approaches the selected target.'],
        { soloEffect: 'The adult target gains a mature maternal presence.' }],
    ['dilf', 32900, ['The adult target gains a mature paternal presence.', 'A confident mature man approaches the selected target.'],
        { soloEffect: 'The adult target gains a mature paternal presence.' }],
]);
add('Entities', 'Visitors', [
    ['group', 127500, 'A small group of visibly excited adults arrives. Choose their genders to fit the scene.'],
    ['harem', 17300, 'Several adult NPCs show up and openly flirt with the selected target.', { target:'person' }],
    ['robot', 2700, 'A humanoid robot enters the scene with its own immediate goal.'],
    ['selfcest', 1400, 'An adult magical double of the selected target appears and attempts to charm them.', { target:'person' }],
], ENTITY);
add('Entities', 'Creatures', [
    ['tentacles', 25800, 'A tentacled creature enters the scene and reaches for a nearby object. Give it a motive that fits the setting and leave the characters room to respond.'],
    ['monster', 8500, 'One or more monsters arrive. Choose forms and motives that suit this setting.'],
    ['slime', 2000, 'A curious magical slime slips through gaps in the setting, leaving sticky, luminous trails across objects it investigates.'],
], ENTITY);
add('Scene', 'Props and constraints', [
    ['sex toys', 44700, ['A toy materializes nearby.', 'The target discovers a toy already present on them.', 'The target develops a sudden desire to use a toy.'], NEARBY],
    ['bondage', 61300, 'A set of magical restraints appears nearby. The target can choose to try them and release them at any time.', NEARBY],
    ['shibari', 5600, ['Decorative ropes appear nearby.', 'The target is offered a decorative, removable rope arrangement to try if interested.'], NEARBY],
    ['condom', 17900, 'Make use of a condom mandatory for any applicable activity in the current scene.'],
    ['no penetration', 11000, 'All activity in the scene avoids penetration. This rule remains in effect while the tag is active.', { ...SCENE, constraint: true }],
]);
add('Scene', 'Events', [
    ['filming', 13600, ['A camera starts recording the selected target.', 'The selected target starts making a recording when it fits.'], NEARBY],
    ['time stop', 1500, 'Time temporarily stops around the focal participant. Establish what remains able to move.', SCENE],
    ['body swap', 2400, 'The two participants swap bodies. Keep the minds and bodies separately identified.', PAIR],
    ['rape', 66400, '', { id: 'slap-reaction', local: true, multiplayer: true, ...EVENT }],
]);

export const TAGS = Object.freeze(tags);
export const TAG_BY_ID = new Map(TAGS.map(tag => [tag.id, tag]));

export function countLabel(count) {
    if (count === null) return '';
    return count < 1000 ? String(count) : (count / 1000).toFixed(1) + 'k';
}
