import test from 'node:test';
import assert from 'node:assert/strict';
import { TAGS, TAG_BY_ID } from '../catalog.js';
import {
    bootState, targetsFor, randomSelection, snapshotSelection, readTitle, readPlot,
    timeline, stampMessage, nextBeat, activeEffects, includesPenetrationConflict,
} from '../engine.js';

const profiles = { char: 'male', user: 'female' };
const filters = { types: [], subtypes: [], tags: [] };
const selected = (id, target = 'char', locked = false) => ({ id, target, locked });
const create = () => bootState({}, '2026-12-04T00:00:00.000Z');

test('the catalogue has unique tag IDs and the local reaction is never planned', () => {
    assert.equal(TAGS.length, TAG_BY_ID.size);
    assert.equal(TAG_BY_ID.get('slap-reaction').label, 'rape');
    assert.deepEqual(snapshotSelection([selected('slap-reaction')]), []);
    assert.equal(TAG_BY_ID.get('foot-licking').label, 'foot fetish');
    assert.equal(TAG_BY_ID.get('orgasm-denial').label, 'edging');
    assert.equal(TAG_BY_ID.get('drugs').label, 'intoxication');
    assert.equal(TAG_BY_ID.get('cuntboy').label, 'pussyboy');
    for (const id of ['brain-fuck', 'cumflation', 'glory-hole']) assert.equal(TAG_BY_ID.has(id), false);
});

test('a roll returns the requested number of distinct eligible types', () => {
    const state = create();
    state.solo = 'user';
    const lock = selected('stockings', 'user', true);
    state.selected = [lock];
    for (let count = 3; count <= 7; count++) {
        const { selected: roll } = randomSelection(state, profiles, {
            types: [], subtypes: ['Body/Anatomy'], tags: ['glasses'],
        }, count);
        assert.equal(roll.length, count);
        assert.strictEqual(roll[0], lock);
        const tags = roll.map(item => TAG_BY_ID.get(item.id));
        assert.equal(new Set(tags.map(tag => tag.type)).size, count);
        assert.ok(tags.every(tag => !tag.local && !tag.multiplayer && tag.target !== 'both'));
        assert.ok(tags.every(tag => tag.subtype !== 'Anatomy' && tag.id !== 'glasses'));
    }
});

test('duplicate locks and unavailable types fail cleanly', () => {
    const state = create();
    state.selected = [selected('stockings', 'user', true), selected('maid', 'user', true)];
    assert.equal(randomSelection(state, profiles, filters, 4).error, 'locks');
    state.selected = [selected('stockings', 'user', true)];
    for (const excluded of [{ tags: ['stockings'] }, { types: ['Clothing'] }, { subtypes: ['Clothing/' + TAG_BY_ID.get('stockings').subtype] }]) {
        assert.equal(randomSelection(state, profiles, { ...filters, ...excluded }, 4).error, 'excluded-lock');
    }
    state.selected = [];
    assert.deepEqual(randomSelection(state, profiles, {
        ...filters, types: ['Body', 'Mind', 'Appearance', 'Desires', 'Dynamics', 'Entities'],
    }, 3), { error: 'types', available: 2 });
});

test('gender-sensitive effects and solo variants resolve independently', () => {
    const state = create();
    assert.deepEqual(targetsFor(TAG_BY_ID.get('yuri'), state, profiles), ['user']);
    assert.deepEqual(targetsFor(TAG_BY_ID.get('dominance'), state, profiles), ['char', 'user']);
    for (const id of ['big-penis', 'cuntboy', 'gyaru-oh']) {
        assert.deepEqual(targetsFor(TAG_BY_ID.get(id), state, profiles), ['char']);
    }
    state.solo = 'user';
    assert.deepEqual(targetsFor(TAG_BY_ID.get('body-swap'), state, profiles), []);
    const tag = TAG_BY_ID.get('milf');
    assert.equal(snapshotSelection([selected('milf', 'user')], () => 0.9, true)[0].effect, tag.soloEffect);
    assert.notEqual(tag.soloEffect, tag.effect[1]);
    assert.deepEqual(targetsFor(TAG_BY_ID.get('sister'), state, profiles), []);
});

test('a saved plan skips removed tags and keeps the remaining slot indexes', () => {
    const state = create();
    const [glasses] = snapshotSelection([selected('glasses')]);
    state.plan = {
        id: 'saved-plan', startTurn: 0, skipped: [],
        beats: [{id:'brain-fuck', target:'char', effect:'Legacy effect'}, glasses],
    };
    const next = nextBeat(state, timeline([], state));
    assert.equal(next.index, 1);
    assert.equal(next.beat.id, 'glasses');
});

test('conditional transformations retain their cues and respect no penetration', () => {
    const input = snapshotSelection([selected('pregnant'), selected('inflation')]);
    const { beats } = readPlot(JSON.stringify({
        synopsis: 'The rite starts a pregnancy. The potion makes the abdomen swell.',
        beats: [
            {slot: 1, cooldown: 0, trigger: 'The rite concludes', excerpt: 'The rite starts a pregnancy'},
            {slot: 2, cooldown: 0, trigger: 'The drink takes effect', excerpt: 'The potion makes the abdomen swell'},
        ],
    }), input);
    assert.deepEqual(beats.map(beat => beat.trigger), ['The rite concludes', 'The drink takes effect']);
    const history = timeline([], create());
    for (const id of ['stomach-deformation', 'all-the-way-through', 'strap-on', 'large-insertions']) {
        assert.equal(includesPenetrationConflict([selected('no-penetration', 'scene'), selected(id)], history), true);
    }
});

test('chat title and plot output honor the word cap and slot order', () => {
    assert.equal(readTitle('Title: one two three four five six seven eight nine ten eleven'), 'one two three four five six seven eight nine ten');
    const input = snapshotSelection([selected('glasses'), selected('ahegao')]);
    const { synopsis, beats } = readPlot(JSON.stringify({
        synopsis: 'The door opens.',
        beats: [
            {slot:'2', trigger:'later', cooldown:'20', excerpt:'The door opens'},
            {slot:1, trigger:'The bell rings', cooldown:5, excerpt:'The door opens'},
        ],
    }), input);
    assert.equal(synopsis, 'The door opens.');
    assert.deepEqual(beats.map(beat => beat.cooldown), [5, 20]);
    for (const cooldown of [-1, 21, 5.5]) {
        assert.throws(() => readPlot(JSON.stringify({ synopsis: 'The door opens.', beats: [{ slot: 1, cooldown }] }), input.slice(0, 1)), /invalid plot format/);
    }
    assert.equal(beats[0].trigger, 'The bell rings');
    assert.equal(beats[1].trigger, 'later');
    assert.throws(() => readPlot('{"synopsis":"The door opens.","beats":[{"slot":2},{"slot":"2"}]}', input), /invalid plot format/);
    assert.throws(() => readPlot('{"synopsis":"The door opens.","beats":[{"slot":2},{"slot":3}]}', input), /invalid plot format/);
    const three = snapshotSelection([selected('glasses'), selected('maid'), selected('filming')]);
    assert.throws(() => readPlot('{"synopsis":"The door opens.","beats":[{"slot":1,"cooldown":0,"excerpt":"The door opens"}]}', three), error => {
        assert.deepEqual(error.slots, [2,3]);
        assert.match(error.message, /maid, filming/);
        return true;
    });
});

test('one listing paragraph can schedule seven tags without a paragraph per tag', () => {
    const selection = snapshotSelection(['glasses','filming','maid','elf','crying','stockings','time-stop'].map(id => selected(id)));
    const excerpts = ['New glasses sharpen the view', 'a hidden camera records it', 'wears a maid uniform', 'ears taper into points',
        'tears rise', 'stockings appear', 'the clock and everyone around it freeze'];
    const synopsis = 'New glasses sharpen the view while a hidden camera records it. Rin wears a maid uniform as her ears taper into points. Suddenly tears rise, stockings appear, and the clock and everyone around it freeze.';
    const output = {synopsis, beats:[1, 2, 4, 5, 3, 7, 6].map(slot => ({slot, cooldown:slot - 1, excerpt:excerpts[slot - 1]}))};
    const plot = readPlot(JSON.stringify(output), selection);
    assert.equal(plot.synopsis, synopsis);
    assert.deepEqual(plot.beats.map(beat => beat.cooldown), [0,1,2,3,4,5,6]);
    const required = readPlot(JSON.stringify({
        synopsis, beats: [{slot:1, cooldown:0, excerpt:excerpts[0], trigger:'Rin opens the case'}],
    }), [{...selection[0], requestedCooldown:3}]);
    assert.equal(required.beats[0].cooldown, 3);
    assert.equal(required.beats[0].trigger, 'Rin opens the case');
});

test('effects follow the active swipe and cooldown counts completed replies', () => {
    const state = create();
    state.plan = { id: 'plan', skipped: [], beats: snapshotSelection([selected('glasses'), selected('glasses')]) };
    state.plan.startTurn = 1;
    state.plan.beats[1].cooldown = 5;
    const response = { swipe_id: 0, swipe_info: [{}, {}] };
    stampMessage(response, { epoch: state.epoch, planId: 'plan', index: 0, eventId: 'first', beat: state.plan.beats[0] });
    const hidden = { ...response, is_system: true };
    assert.equal(activeEffects(timeline([hidden], state)).length, 1);
    assert.equal(nextBeat(state, timeline([response], state)).wait, 5);
    assert.equal(nextBeat(state, timeline([response, { is_user: true }, { is_system: true }, {}], state)).wait, 4);
    state.released.push('first');
    assert.equal(activeEffects(timeline([response], state)).length, 0);
    response.swipe_id = 1;
    assert.equal(nextBeat(state, timeline([response], state)).index, 0);
});

test('personal tags use the chosen participant and a 70/30 random split', () => {
    const state = create();
    assert.equal(TAG_BY_ID.get('tomgirl').label, 'femboy');
    for (const id of ['netorare','cheating','blackmail','sister','brother','harem','filming','selfcest']) {
        assert.deepEqual(targetsFor(TAG_BY_ID.get(id), state, profiles), ['char','user']);
    }
    const onlyGlasses = {...filters, tags:TAGS.map(tag => tag.id).filter(id => id !== 'glasses')};
    let chars = 0;
    for (let i = 0; i < 100; i++) {
        const [tag] = randomSelection(state, profiles, onlyGlasses, 1, () => i / 100).selected;
        if (tag.target === 'char') chars++;
    }
    assert.equal(chars,70);
});


test('message changes follow swipes, delayed completions and deletion after reload', async () => {
    const {startHistory, recordHistory, requestAnchor, findAnchor, restoreHistory, forgetDeletedTail} = await import('../history.js');
    const ctx = {chatMetadata:{},chat:[]};
    const state = create();
    startHistory(ctx,state);
    const first = {is_user:true,mes:'one'};
    ctx.chat.push(first);
    const origin = requestAnchor(ctx);
    state.title = 'First'; recordHistory(ctx,state);
    const second = {swipe_id:0,swipes:['one','two'],swipe_info:[{extra:{}},{extra:{}}]};
    ctx.chat.push(second);
    state.title = 'First swipe'; recordHistory(ctx,state);
    second.swipe_id = 1; restoreHistory(ctx,state);
    assert.equal(state.title,'First');
    state.title = 'Second swipe'; recordHistory(ctx,state);
    state.cover = {path:'cover.png'}; recordHistory(ctx,state,origin);
    second.swipe_id = 0; restoreHistory(ctx,state);
    assert.equal(state.title,'First swipe');
    assert.equal(state.cover.path,'cover.png');
    const loaded = structuredClone(ctx);
    const restored = create();
    startHistory(loaded,restored);
    loaded.chat[1].swipe_info.splice(0,1); loaded.chat[1].swipes.splice(0,1);
    restoreHistory(loaded,restored);
    assert.equal(restored.title,'Second swipe');
    loaded.chat.shift(); forgetDeletedTail(loaded,restored); restoreHistory(loaded,restored);
    assert.equal(restored.cover,undefined);
    assert.equal(restored.title,'');
    assert.equal(findAnchor(loaded,origin),null);
});
