import { TAGS, TAG_BY_ID, TYPES } from './catalog.js';

export const META = 'tagRewrite';
export const APPLIED_MARKER = '[[TR_APPLIED]]';
export const ROLES = ['char', 'user'];

export function newId() {
    return globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
}

export function bootState(subjects, createdAt) {
    return {
        version: 1, id: newId(), epoch: newId(), subjects, createdAt,
        title: '', titleStatus: 'new', solo: '', selected: [], reaction: null,
        draftVersion: 0, plan: null, cooldown: 2, aware: true, released: [],
    };
}

export function targetsFor(tag, state, genders, checkGender = true) {
    if (state.solo && (tag.multiplayer || tag.target === 'both')) return [];
    if (tag.target === 'both' || tag.target === 'scene') return [tag.target];
    const roles = state.solo ? [state.solo] : ROLES;
    return roles.filter(role => !checkGender || !tag.gender || genders[role] === tag.gender);
}

function conflictsWith(tag, selection) {
    return selection.some(item => {
        const other = TAG_BY_ID.get(item.id);
        return (tag.constraint && other?.penetration) || (tag.penetration && other?.constraint);
    });
}

function pick(items, random) {
    return items[Math.floor(random() * items.length)];
}

export function randomSelection(state, genders, filters, count, random = Math.random, active = []) {
    const locked = state.selected.filter(item => item.locked && !TAG_BY_ID.get(item.id)?.local);
    const lockedTypes = new Set(locked.map(item => TAG_BY_ID.get(item.id)?.type));
    if (lockedTypes.size !== locked.length || locked.length > count) {
        return { error: 'locks', available: lockedTypes.size };
    }
    if (locked.some(item => {
        const tag = TAG_BY_ID.get(item.id);
        return !tag || !targetsFor(tag, state, genders).includes(item.target)
            || conflictsWith(tag, [...locked, ...active]);
    })) return { error: 'locks', available: lockedTypes.size };

    const pools = new Map();
    for (const tag of TAGS) {
        if (tag.local || lockedTypes.has(tag.type) || filters.types.includes(tag.type)
            || filters.subtypes.includes(tag.type + '/' + tag.subtype) || filters.tags.includes(tag.id)) continue;
        const targets = targetsFor(tag, state, genders);
        if (targets.length && !conflictsWith(tag, [...locked, ...active])) {
            if (!pools.has(tag.type)) pools.set(tag.type, []);
            pools.get(tag.type).push({ tag, targets });
        }
    }

    // Two compatible pools cover the only cross-type constraint. Pick the best available one.
    const keep = [false, true].map(allowConstraint => new Map([...pools].map(([type, entries]) => [type,
        entries.filter(({ tag }) => allowConstraint ? !tag.penetration : !tag.constraint),
    ]).filter(([, entries]) => entries.length)));
    const available = locked.length + Math.max(...keep.map(pool => pool.size));
    if (available < count) return { error: 'types', available };

    const pool = pick(keep.filter(option => option.size + locked.length >= count), random);
    const availableTypes = TYPES.filter(type => pool.has(type));
    const selected = [];
    while (selected.length + locked.length < count) {
        const index = Math.floor(random() * availableTypes.length);
        const [type] = availableTypes.splice(index, 1);
        const { tag, targets } = pick(pool.get(type), random);
        selected.push({ id: tag.id, target: pick(targets, random), locked: false });
    }

    for (const item of locked) {
        const position = Math.min(state.selected.indexOf(item), selected.length);
        selected.splice(position, 0, item);
    }
    return { selected, available };
}

export function snapshotSelection(selection, random = Math.random, solo = false) {
    return selection.flatMap(item => {
        const tag = TAG_BY_ID.get(item.id);
        if (!tag || tag.local) return [];
        const options = solo && tag.soloEffect ? [tag.soloEffect]
            : Array.isArray(tag.effect) ? tag.effect : [tag.effect];
        return [{ id: item.id, target: item.target, effect: pick(options, random) }];
    });
}

export function readTitle(output) {
    return cleanOutput(output).split(/\r?\n/).find(line => line.trim())
        ?.replace(/^title\s*:\s*/i, '').replace(/^["“”'`#*\s]+|["“”'`*\s]+$/g, '')
        .trim().split(/\s+/).slice(0, 10).join(' ').slice(0, 120) ?? '';
}

function cleanOutput(output) {
    return String(output ?? '').replace(/<(think|thinking|reasoning)\b[^>]*>[\s\S]*?<\/\1>/gi, '').trim();
}

export function readBeats(output, input) {
    const clean = cleanOutput(output);
    const start = clean.indexOf('{');
    const end = clean.lastIndexOf('}');
    if (start < 0 || end < start) throw new Error('The model did not return a plot object.');
    const parsed = JSON.parse(clean.slice(start, end + 1));
    if (!Array.isArray(parsed.beats) || parsed.beats.length !== input.length) {
        throw new Error('The model returned the wrong number of plot beats.');
    }
    return input.map((item, index) => {
        const raw = parsed.beats[index];
        if (raw?.slot !== index + 1 || typeof raw.text !== 'string' || !raw.text.trim()) {
            throw new Error('A plot beat is missing or out of order.');
        }
        const tag = TAG_BY_ID.get(item.id);
        return { ...item, text: raw.text.trim().slice(0, 1600),
            trigger: tag.conditional ? String(raw.trigger ?? '').trim().slice(0, 320) : '' };
    });
}

function messageStamp(message) {
    const swipe = message?.swipe_info?.[message.swipe_id];
    return (swipe ? swipe.extra : message?.extra)?.[META];
}

export function timeline(messages, state) {
    const events = [];
    let turns = 0;
    for (const message of messages) {
        const stamp = messageStamp(message);
        if (message.is_user || (message.is_system && !stamp)) continue;
        turns++;
        if (stamp?.epoch === state.epoch) events.push({ ...stamp, turn: turns });
    }
    return { events, turns, released: new Set(state.released ?? []) };
}

export function stampMessage(message, stamp) {
    message.extra ??= {};
    message.extra[META] = stamp;
    const swipe = message.swipe_info?.[message.swipe_id];
    if (swipe) {
        swipe.extra ??= {};
        swipe.extra[META] = stamp;
    }
}

export function clearStamp(message) {
    if (message.extra) delete message.extra[META];
    const swipe = message.swipe_info?.[message.swipe_id];
    if (swipe?.extra) delete swipe.extra[META];
}

export function nextBeat(state, history) {
    const plan = state.plan;
    if (!plan) return null;
    const done = new Set(history.events.filter(event => event.planId === plan.id).map(event => event.index));
    const index = plan.beats.findIndex((_, i) => !done.has(i) && !plan.skipped.includes(i));
    if (index === -1) return null;
    const beat = plan.beats[index];
    const previous = history.events.findLast(event => event.beat?.id === beat.id && event.beat?.target === beat.target);
    return { index, planId: plan.id, beat, wait: previous ? Math.max(0, state.cooldown - (history.turns - previous.turn)) : 0 };
}

export function activeEffects(history) {
    const active = [];
    for (const event of history.events) {
        const beat = event.beat;
        const tag = TAG_BY_ID.get(beat?.id);
        if (!tag || tag.local || tag.duration === 'event') continue;
        const conflicting = active.findIndex(effect => effect.target === beat.target && (
            effect.id === beat.id || ['dominance', 'submission'].includes(effect.id) && ['dominance', 'submission'].includes(beat.id)
        ));
        if (conflicting !== -1) active.splice(conflicting, 1);
        active.push({ ...beat, eventId: event.eventId });
    }
    return active.filter(beat => !history.released.has(beat.eventId));
}

export function includesPenetrationConflict(selection, history) {
    const active = activeEffects(history);
    return selection.some(item => {
        const tag = TAG_BY_ID.get(item.id);
        return tag && conflictsWith(tag, [...selection, ...active]);
    });
}
