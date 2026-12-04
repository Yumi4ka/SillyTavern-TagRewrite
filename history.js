import { newId } from './engine.js';

const cache = new WeakMap();
const order = new WeakMap();
const STORE = 'nhentHistory';
const PAGES = 'nhentActions';

function snapshot(state) {
    const {deviceJobs, ...data} = state;
    return structuredClone(data);
}

function entry(message, create) {
    if (!message) return null;
    const variant = message.swipe_id ?? 0;
    const swipe = message.swipe_info?.[variant];
    let page = swipe ? swipe.extra?.[PAGES] : (!variant || variant < (message.swipes?.length ?? 0) ? message.extra?.[PAGES] : null);
    if (!page && !create) return null;
    page ??= {id:newId(), fields:{}};
    (message.extra ??= {})[PAGES] = page;
    if (swipe) (swipe.extra ??= {})[PAGES] = page;
    return page;
}

export function startHistory(ctx, state) {
    if (!ctx.chatMetadata[STORE]) ctx.chatMetadata[STORE] = {base:snapshot(state), root:{id:newId(),fields:{}}};
    if (!cache.has(state)) restoreHistory(ctx, state);
}

export function requestAnchor(ctx) {
    return (entry(ctx.chat.at(-1), true) ?? ctx.chatMetadata[STORE].root).id;
}

export function findAnchor(ctx, id) {
    const journal = ctx.chatMetadata[STORE];
    if (!journal) return null;
    if (journal.root.id === id) return journal.root;
    for (const message of ctx.chat) {
        const page = entry(message, false);
        if (page?.id === id) return page;
    }
    return null;
}

function apply(target, fields) {
    for (const [key, values] of Object.entries(fields)) {
        if (values.length) target[key] = structuredClone(values[0]);
        else delete target[key];
    }
}

export function recordHistory(ctx, state, origin) {
    const before = cache.get(state);
    if (!before) return;
    const after = snapshot(state);
    const changed = {};
    for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
        if (JSON.stringify(before[key]) !== JSON.stringify(after[key])) changed[key] = key in after ? [after[key]] : [];
    }
    if (Object.keys(changed).length) {
        const page = typeof origin === 'object' && origin ? origin : findAnchor(ctx, origin ?? requestAnchor(ctx));
        if (page) Object.assign(page.fields, changed);
    }
    cache.set(state, after);
    rememberOrder(ctx,state);
}

export function attachNativeChanges(message, fields) {
    Object.assign(entry(message,true).fields, fields);
}

export function rememberOrder(ctx,state) {
    order.set(state,ctx.chat.slice());
}

export function forgetDeletedTail(ctx,state) {
    const previous = order.get(state);
    if (!previous || previous.length <= ctx.chat.length) return;
    const first = ctx.chat.findIndex((message,index) => previous[index] !== message);
    if (first < 0) return;
    for (const message of ctx.chat.slice(first)) {
        for (const extra of [message.extra, ...(message.swipe_info ?? []).map(s => s?.extra)]) {
            if (extra) { delete extra[PAGES]; delete extra.tagRewrite; }
        }
    }
}

export function restoreHistory(ctx, state) {
    const journal = ctx.chatMetadata[STORE];
    if (!journal) return;
    const rebuilt = structuredClone(journal.base);
    apply(rebuilt, journal.root.fields);
    for (const message of ctx.chat) {
        const page = entry(message, false);
        if (page) apply(rebuilt, page.fields);
    }
    for (const key of Object.keys(state)) if (key !== 'deviceJobs' && !(key in rebuilt)) delete state[key];
    Object.assign(state, rebuilt);
    cache.set(state, snapshot(state));
    rememberOrder(ctx,state);
}
