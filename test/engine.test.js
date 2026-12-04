import test from 'node:test';
import assert from 'node:assert/strict';
import { TAGS, TAG_BY_ID } from '../catalog.js';
import {
    bootState, targetsFor, randomSelection, snapshotSelection, readTitle, readBeats,
    timeline, stampMessage, nextBeat, activeEffects,
} from '../engine.js';

const profiles = { char: 'male', user: 'female' };
const filters = { types: [], subtypes: [], tags: [] };
const selected = (id, target = 'char', locked = false) => ({ id, target, locked });
const create = () => bootState({}, '2026-12-04T00:00:00.000Z');

test('the catalogue has unique tag IDs and the local reaction is never planned', () => {
    assert.equal(TAGS.length, TAG_BY_ID.size);
    assert.equal(TAG_BY_ID.get('slap-reaction').label, 'rape');
    assert.deepEqual(snapshotSelection([selected('slap-reaction')]), []);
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
    state.solo = 'user';
    assert.deepEqual(targetsFor(TAG_BY_ID.get('body-swap'), state, profiles), []);
    assert.match(snapshotSelection([selected('milf', 'user')], () => 0.9, true)[0].effect, /target gains/);
});

test('chat title and plot output honor the word cap and slot order', () => {
    assert.equal(readTitle('Title: one two three four five six seven eight nine ten eleven'), 'one two three four five six seven eight nine ten');
    const input = snapshotSelection([selected('glasses'), selected('ahegao')]);
    const beats = readBeats('{"beats":[{"slot":1,"text":"First","trigger":"ignore","cooldown":5},{"slot":2,"text":"Second","trigger":"later","cooldown":30}]}', input);
    assert.deepEqual(beats.map(beat => beat.cooldown), [5, 30]);
    for (const cooldown of [4, 31, 5.5, null]) {
        assert.throws(() => readBeats(JSON.stringify({ beats: [{ slot: 1, text: 'First', cooldown }] }), input.slice(0, 1)), /invalid plot format/);
    }
    assert.equal(beats[0].trigger, '');
    assert.equal(beats[1].trigger, 'later');
    assert.throws(() => readBeats('{"beats":[{"slot":2,"text":"First"},{"slot":1,"text":"Second"}]}', input), /invalid plot format/);
});

test('effects follow the active swipe and cooldown counts completed replies', () => {
    const state = create();
    state.plan = { id: 'plan', skipped: [], beats: snapshotSelection([selected('glasses'), selected('glasses')]) };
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
