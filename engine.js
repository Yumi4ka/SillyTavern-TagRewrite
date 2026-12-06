import { TAGS, TAG_BY_ID, TYPES } from './catalog.js';

export const META = 'tagRewrite';
export const APPLIED_MARKER = '[[TR_APPLIED]]';
export const CANCEL_MARKER = '[[TR_CANCEL_ALL]]';
export const ROLES = ['char', 'user'];

export function newId() {
    return globalThis.crypto?.randomUUID?.() ?? Date.now().toString(36) + Math.random().toString(36).slice(2);
}

export function bootState(subjects, createdAt) {
    return {
        version: 1, id: newId(), epoch: newId(), subjects, createdAt,
        title: '', titleStatus: 'new', solo: '', selected: [], reaction: null,
        draftVersion: 0, plan: null, plotDraft: '', manualPlot: '', released: [],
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
    const excluded = tag => filters.types.includes(tag.type) || filters.subtypes.includes(tag.type + '/' + tag.subtype)
        || filters.tags.includes(tag.id);
    const locked = state.selected.filter(item => item.locked && TAG_BY_ID.has(item.id) && !TAG_BY_ID.get(item.id).local);
    const blocked = locked.map(item => TAG_BY_ID.get(item.id)).find(tag => tag && excluded(tag));
    if (blocked) return { error: 'excluded-lock', tag: blocked.label };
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
        if (tag.local || lockedTypes.has(tag.type) || excluded(tag)) continue;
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
        const target = targets.includes('char') && targets.includes('user') ? (random() < 0.7 ? 'char' : 'user') : targets[0];
        selected.push({ id: tag.id, target, locked: false, rolled: true });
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

export class MissingPlotSlotsError extends Error {
    constructor(slots, input) {
        const tags = slots.map(slot => TAG_BY_ID.get(input[slot - 1].id).label);
        super('The model left out these tags: ' + tags.join(', ') + '.');
        this.slots = slots;
    }
}

export function readPlot(output, input) {
    const invalid = () => new Error('The model returned an invalid plot format.');
    const declined = () => new Error('The model declined to write the plot.');
    const refusal = /^(?:as an ai\b|(?:i['’]m sorry[, .!]*(?:but )?)?i (?:cannot|can['’]t|am unable to) (?:assist|help|comply|generate|write|provide|fulfill)|(?:извините[, .!]*(?:но )?)?я не могу (?:помочь|выполнить (?:этот|ваш) запрос|создать такой|написать такой))/i;
    const reasoning = /<\/?(?:think|thinking|reasoning|analysis)\b|^(?:analysis|reasoning|chain of thought)\s*:/i;
    const text = String(output).trim();
    if (refusal.test(text)) throw declined();
    let parsed;
    try { parsed = JSON.parse(text); } catch { throw invalid(); }
    const synopsis = typeof parsed?.synopsis === 'string' ? parsed.synopsis.trim().replace(/\r\n?/g, '\n') : '';
    if (refusal.test(synopsis)) throw declined();
    if (!synopsis || reasoning.test(synopsis)) throw invalid();
    if (!Array.isArray(parsed.beats) || parsed.beats.length > input.length || Object.keys(parsed).some(k => k !== 'beats' && k !== 'synopsis')) throw invalid();
    const bySlot = new Map();
    const covered = new Set();
    const synopsisText = synopsis.replace(/\s+/g, ' ').toLowerCase();
    for (const raw of parsed.beats) {
        const slot = typeof raw?.slot === 'string' && /^\d+$/.test(raw.slot) ? Number(raw.slot) : raw?.slot;
        const supplied = raw?.cooldown ?? 0;
        const cooldown = typeof supplied === 'string' && /^\d+$/.test(supplied) ? Number(supplied) : supplied;
        if (!Number.isInteger(slot) || slot < 1 || slot > input.length || bySlot.has(slot)
            || !Number.isInteger(cooldown) || cooldown < 0 || cooldown > 20
            || (raw.trigger != null && typeof raw.trigger !== 'string')
            || (raw.excerpt != null && typeof raw.excerpt !== 'string')
            || reasoning.test(raw.trigger || '') || Object.keys(raw).some(k => !['slot','trigger','cooldown','excerpt'].includes(k))) throw invalid();
        if (refusal.test(raw.trigger?.trim() || '')) throw declined();
        const excerpt = raw.excerpt?.trim().replace(/\s+/g, ' ').toLowerCase();
        if (excerpt && synopsisText.includes(excerpt)) covered.add(slot);
        const { requestedCooldown, ...item } = input[slot - 1];
        const delay = requestedCooldown ?? cooldown;
        const trigger = TAG_BY_ID.get(item.id).conditional || delay > 0 ? (raw.trigger ?? '').trim() : '';
        bySlot.set(slot, {...item, cooldown: delay, trigger});
    }
    const slots = input.map((_, index) => index + 1);
    const missing = slots.filter(slot => !covered.has(slot));
    if (missing.length) throw new MissingPlotSlotsError(missing, input);
    const beats = slots.map(slot => bySlot.get(slot));
    return { synopsis, beats };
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
        if (stamp?.epoch === state.epoch) {
            events.push({ ...stamp, turn: turns });
            for (const effect of stamp.applied ?? []) events.push({...effect, turn:turns});
        }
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

export function pendingBeats(state, history) {
    const plan = state.plan;
    if (!plan || plan.cancelled) return [];
    const done = new Set(history.events.filter(event => event.planId === plan.id).map(event => event.index));
    const elapsed = Math.max(0, history.turns - (plan.startTurn ?? history.turns));
    return plan.beats.flatMap((beat, index) => {
        if (!TAG_BY_ID.has(beat.id) || done.has(index) || plan.skipped.includes(index)) return [];
        const wait = Math.max(0, (beat.cooldown ?? 0) - elapsed);
        return [{ index, planId:plan.id, beat, wait }];
    });
}

export function nextBeat(state, history) {
    return pendingBeats(state, history)[0] ?? null;
}

export function stopRewrites(state, history) {
    const active = activeEffects(history);
    const summary = active.map(beat => ({ id: beat.id, target: beat.target }));
    const hadScene = Boolean(active.length || state.manualPlot || nextBeat(state, history) || state.reaction || history.events.some(event => event.beat));
    // Keep an unacknowledged ending if a second stop arrives before the reply.
    if (hadScene) state.ending = { id: newId(), effects: summary };
    else if (history.events.some(event => event.endingId === state.ending?.id && event.endingId)) state.ending = null;
    clearScene(state);
}

export function clearScene(state) {
    state.epoch = newId();
    state.draftVersion++;
    state.plotRevision = (state.plotRevision ?? 0) + 1;
    state.selected = [];
    state.plan = null;
    state.manualPlot = '';
    state.plotDraft = '';
    state.reaction = null;
    state.released = [];
    state.deviceJobs = [];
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
