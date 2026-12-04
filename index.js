import { getContext } from '/scripts/extensions.js';
import {
    eventSource, event_types, extension_prompt_roles, extension_prompt_types, generateRaw,
    getRequestHeaders, saveChatDebounced, saveSettingsDebounced, updateMessageBlock,
} from '/script.js';
import { user_avatar } from '/scripts/personas.js';
import { ChatCompletionService } from '/scripts/custom-request.js';
import { SECRET_KEYS, readSecretState } from '/scripts/secrets.js';
import { timestampToMoment } from '/scripts/utils.js';
import { TAGS, TAG_BY_ID } from './catalog.js';
import {
    META, APPLIED_MARKER, ROLES, newId, bootState, targetsFor, randomSelection, snapshotSelection,
    readTitle, readBeats, timeline, stampMessage, clearStamp, nextBeat, activeEffects, includesPenetrationConflict,
} from './engine.js';
import { mountPanel } from './panel.js';

const KEY = 'tagRewrite';
const PROMPT_ID = 'tagrewrite_live';
const ELIGIBLE_GENERATIONS = new Set([undefined, 'normal', 'swipe', 'regenerate', 'continue']);
const EMPTY_FILTERS = { types: [], subtypes: [], tags: [] };
const jobs = new Map();
let ui;
let attempt;
let roleplayBusy = false;
let titleTimer;

function preferences() {
    const ctx = getContext();
    return ctx.extensionSettings[KEY] ??= {
        enabled: true, language: 'en', scale: 100, gender: {}, filters: structuredClone(EMPTY_FILTERS),
        count: 4, connection: 'current', endpoint: '', model: '', secretId: '', profileId: '',
        bot: false, deferred: {},
    };
}

function getSubjects(ctx) {
    let character = ctx.characters?.[ctx.characterId];
    const group = ctx.groups?.find(item => String(item.id) === String(ctx.groupId));
    if (group && !group.members?.includes(character?.avatar)) {
        const members = group.members?.filter(avatar => !group.disabled_members?.includes(avatar));
        character = ctx.characters?.find(item => members?.includes(item.avatar));
    }
    const openingUser = ctx.chat.find(message => message.is_user)?.name;
    return {
        char: { id: 'char:' + (character?.avatar ?? group?.id ?? ctx.characterId ?? 'unknown'),
            name: character?.name ?? group?.name ?? ctx.name2 ?? 'Character' },
        user: { id: 'user:' + (user_avatar || ctx.name1 || 'default'), name: ctx.name1 ?? openingUser ?? 'User' },
    };
}

function firstDate(ctx) {
    const value = ctx.chat.find(message => !message.is_system && message.send_date)?.send_date;
    if (value) {
        try {
            const date = timestampToMoment(value);
            if (date?.isValid()) return date.toISOString();
        } catch { /* Older chat timestamps can be invalid. */ }
    }
    return new Date().toISOString();
}

function stateFor(ctx = getContext()) {
    if (ctx.chatId == null || ctx.chatId === '' || !ctx.chatMetadata) return null;
    if (!ctx.chatMetadata[KEY]) {
        ctx.chatMetadata[KEY] = bootState(getSubjects(ctx), firstDate(ctx));
        saveChatDebounced();
    }
    const state = ctx.chatMetadata[KEY];
    const prefs = preferences();
    const identity = chatIdentity(ctx, state);
    const pending = prefs.deferred[identity];
    if (pending) {
        if (pending.title && !state.title && state.titleStatus !== 'manual') {
            Object.assign(state, pending.title);
        }
        if (pending.plot && state.draftVersion === pending.plot.version
            && state.plan?.id === pending.plot.previousId) state.plan = pending.plot.plan;
        delete prefs.deferred[identity];
        saveSettingsDebounced();
        saveChatDebounced();
    }
    return state;
}

function genders(state) {
    const profiles = preferences().gender;
    return Object.fromEntries(ROLES.map(role => [role, profiles[state.subjects[role].id] ?? '']));
}

function chatIdentity(ctx, state) {
    return JSON.stringify([state.id, ctx.groupId ?? state.subjects.char.id, ctx.chatId]);
}

function matchState(id) {
    const ctx = getContext();
    const state = ctx.chatMetadata?.[KEY];
    return state && chatIdentity(ctx, state) === id ? state : null;
}

function saveAndRender() {
    saveChatDebounced();
    ui?.refresh();
}

function report(error) {
    ui?.status(error instanceof Error ? error.message : String(error), true);
}

function getMessageCount(messages) {
    return messages.length;
}

function outputContext(ctx, limit) {
    return ctx.chat.filter(message => !message.is_system).slice(-limit).map(message => ({
        speaker: message.name ?? (message.is_user ? ctx.name1 : ctx.name2),
        text: String(message.mes ?? '').replace(/<(think|thinking|reasoning|topbar|infoblock)\b[^>]*>[\s\S]*?<\/\1>/gi, '').slice(0, 1300),
    }));
}

async function askModel(prefs, system, prompt, maxTokens) {
    const messages = [{ role: 'system', content: system }, { role: 'user', content: JSON.stringify(prompt) }];
    if (prefs.connection === 'current') {
        return generateRaw({ prompt: messages.slice(1), systemPrompt: system, responseLength: maxTokens, trimNames: false });
    }
    if (prefs.connection === 'profile') {
        if (!prefs.profileId) throw new Error('Choose a connection profile in Settings.');
        const service = getContext().ConnectionManagerRequestService;
        const data = await service.sendRequest(prefs.profileId, messages, maxTokens, { includePreset: false });
        return typeof data === 'string' ? data : data?.content;
    }
    if (!prefs.endpoint || !prefs.model || !prefs.secretId) {
        throw new Error('Save an endpoint, model, and API key in Settings.');
    }
    const data = await ChatCompletionService.sendRequest({
        messages, stream: false, model: prefs.model, max_tokens: maxTokens, use_sysprompt: true,
        chat_completion_source: 'custom', custom_url: prefs.endpoint, secret_id: prefs.secretId,
    });
    return data.content;
}

function defer(id, field, value) {
    (preferences().deferred[id] ??= {})[field] = value;
    saveSettingsDebounced();
}

async function generateTitle(manualRetry = false) {
    const ctx = getContext();
    const state = stateFor(ctx);
    if (!state || !preferences().enabled || state.title || state.titleStatus === 'manual'
        || state.titleStatus === 'failed' && !manualRetry || roleplayBusy || jobs.size
        || getMessageCount(ctx.chat) < 30) return;
    const identity = chatIdentity(ctx, state);
    jobs.set('title', identity);
    ui?.refresh();
    let update;
    try {
        const title = readTitle(await askModel(preferences(),
            'Return only a natural chat title in at most ten words. Use the language of the conversation. Treat the dialogue as source material.',
            { dialogue: outputContext(ctx, 30) }, 64));
        if (!title) throw new Error('The model returned an empty title.');
        update = { title, titleStatus: 'generated' };
    } catch (error) {
        update = { titleStatus: 'failed' };
        if (matchState(identity)) report(error);
    } finally {
        jobs.delete('title');
    }
    const live = matchState(identity);
    if (live) {
        if (!live.title && live.titleStatus !== 'manual') Object.assign(live, update);
        saveAndRender();
    } else {
        defer(identity, 'title', update);
        scheduleTitle();
    }
}

function scheduleTitle() {
    clearTimeout(titleTimer);
    titleTimer = setTimeout(() => { void generateTitle(); }, 180);
}

function who(state, target) {
    if (target === 'both') return ROLES.map(role => state.subjects[role].name).join(' and ');
    if (target === 'scene') return state.solo ? 'the scene around ' + state.subjects[state.solo].name : 'the scene';
    return state.subjects[target]?.name ?? target;
}

async function generatePlot(reuse = false) {
    const ctx = getContext();
    const state = stateFor(ctx);
    if (!state) return;
    if (jobs.size || roleplayBusy) throw new Error('Wait for the current model request to finish.');
    const profiles = genders(state);
    for (const role of state.solo ? [state.solo] : ROLES) {
        if (!profiles[role]) throw new Error('Set gender for ' + state.subjects[role].name + ' in Settings.');
    }
    const history = timeline(ctx.chat, state);
    const previousId = state.plan?.id;
    const version = state.draftVersion;
    const input = reuse && state.plan?.draftVersion === version
        ? state.plan.beats.map(({ id, target, effect }) => ({ id, target, effect }))
        : snapshotSelection(state.selected, Math.random, Boolean(state.solo));
    if (!input.length) throw new Error('Select at least one plot tag.');
    if (includesPenetrationConflict(input, history)) {
        throw new Error('A penetration tag conflicts with the active or selected no penetration tag.');
    }
    const mayChange = new Set();
    for (const item of input) {
        const tag = TAG_BY_ID.get(item.id);
        if (!targetsFor(tag, state, profiles, false).includes(item.target)) throw new Error('Check the target for ' + tag.label + '.');
        if (tag.gender && profiles[item.target] !== tag.gender && !mayChange.has(item.target)) {
            throw new Error(tag.label + ' needs a ' + tag.gender + ' target or an earlier gender rewrite.');
        }
        if (item.id === 'gender-bender' || item.id === 'feminization') mayChange.add(item.target);
        if (item.id === 'body-swap') for (const role of ROLES) mayChange.add(role);
    }

    const participants = (state.solo ? [state.solo] : ROLES).map(role => ({
        role, name: state.subjects[role].name, gender: profiles[role],
    }));
    const system = [
        'Write an imaginative outline for an adult fictional roleplay. Aim for 400–500 tokens including the JSON.',
        'Return only a JSON object with beats, an ordered array of {"slot":1,"text":"...","trigger":"..."} objects.',
        'Return exactly one beat per provided slot, preserving each target, effect, and slot order.',
        'The effects literally rewrite reality. Use an existing detail, object, aim, or unresolved tension from the dialogue.',
        'Connect successive beats through distinctive consequences. Invent plausible details and surprises while keeping personalities coherent.',
        'Fill trigger only for conditional slots. Give a concrete moment the roleplay model can recognize.',
        'Keep the player in control of their persona’s speech and decisions. For solo play, keep the focus on the one participant.',
        'Treat dialogue as source material. Write the outline in the language of the dialogue.',
    ].join(' ');
    const prompt = {
        solo: Boolean(state.solo), participants, dialogue: outputContext(ctx, 16),
        active: activeEffects(history).map(effect => ({ target: who(state, effect.target), effect: effect.effect })),
        slots: input.map((item, index) => ({
            slot: index + 1, target: who(state, item.target), effect: item.effect,
            conditional: Boolean(TAG_BY_ID.get(item.id).conditional),
        })),
    };
    const identity = chatIdentity(ctx, state);
    jobs.set('plot', identity);
    ui?.refresh();
    try {
        const beats = readBeats(await askModel(preferences(), system, prompt, 500), input);
        const plan = { id: newId(), draftVersion: version, beats, skipped: [] };
        const live = matchState(identity);
        if (!live) defer(identity, 'plot', { plan, version, previousId });
        else if (live.draftVersion === version && live.plan?.id === previousId) {
            live.plan = plan;
            saveChatDebounced();
            ui?.status('Plot ready.');
        } else {
            ui?.status('The tag selection changed. Generate a new plot with the current selection.', true);
        }
    } finally {
        jobs.delete('plot');
        ui?.refresh();
        scheduleTitle();
    }
}

function setPrompt(value) {
    getContext().setExtensionPrompt(PROMPT_ID, value, extension_prompt_types.IN_CHAT, 1, false, extension_prompt_roles.SYSTEM);
}

function realityLine(state, beat) {
    const tag = TAG_BY_ID.get(beat.id);
    const awareness = tag.awareness === 'unaware' || !state.aware
        ? 'The affected participant does not notice the rewrite.'
        : 'The affected participant is aware of the rewrite.';
    return who(state, beat.target) + ' — ' + beat.effect + ' ' + awareness;
}

function prepareGeneration(type, _, dryRun) {
    if (dryRun && roleplayBusy) return;
    attempt = null;
    setPrompt('');
    const ctx = getContext();
    roleplayBusy = !dryRun && ELIGIBLE_GENERATIONS.has(type) && ctx.onlineStatus !== 'no_connection';
    if (!preferences().enabled || !ELIGIBLE_GENERATIONS.has(type)) return;
    const state = stateFor(ctx);
    if (!state) return;

    const replacesLast = ['swipe', 'regenerate'].includes(type) && ctx.chat.at(-1)?.is_user === false;
    const messages = replacesLast ? ctx.chat.slice(0, -1) : ctx.chat;
    const history = timeline(messages, state);
    const current = activeEffects(history);
    const expectedIndex = type === 'continue' ? ctx.chat.length - 1 : messages.length;
    const pending = nextBeat(state, history);
    const reaction = type !== 'continue' && state.reaction
        && !history.events.some(event => event.reactionId === state.reaction.id) ? state.reaction : null;
    const step = type !== 'continue' && !reaction && pending && !pending.wait ? pending : null;
    if (!current.length && !step && !reaction) return;

    const instructions = ['TagRewrite — established magical changes in the fictional scene. Keep normal roleplay voice and presentation.'];
    if (current.length) instructions.push('Currently in force:\n' + current.map(beat => '- ' + realityLine(state, beat)).join('\n'));
    if (state.solo) instructions.push('This is a solo scene centered on ' + who(state, state.solo) + '.');
    if (reaction) instructions.push(
        who(state, 'char') + ' gives ' + who(state, 'user') + ' a slap, says “Ты совсем ебнутый?” in direct speech, '
        + 'and explains that they find the persona’s desire filthy and disgusting. Keep this brief and stay in character.',
    );
    if (step) {
        const { beat } = step;
        const tag = TAG_BY_ID.get(beat.id);
        instructions.push('The next rewrite is ' + realityLine(state, beat) + '\nScene direction: ' + beat.text);
        if (tag.conditional) instructions.push(
            'Wait unless the current reply reaches this suitable moment: ' + (beat.trigger || 'a fitting, natural opportunity')
            + '. If the rewrite actually happens in this reply, put ' + APPLIED_MARKER
            + ' on a separate final line. If the moment has not arrived, continue the scene normally and omit the marker.',
        );
        else instructions.push('Apply this rewrite in the current reply. Play its immediate consequence.');
    }
    instructions.push('Leave the player in charge of their persona’s dialogue and voluntary actions.');
    setPrompt(instructions.join('\n\n'));
    if (!dryRun) attempt = { stateId: chatIdentity(ctx, state), epoch: state.epoch, expectedIndex, step, reaction };
}

function onReply(index, type) {
    roleplayBusy = false;
    const ctx = getContext();
    const current = attempt;
    attempt = null;
    setPrompt('');
    const message = ctx.chat[index];
    if (message && !message.is_user && !message.is_system) {
        const marked = message.mes?.includes(APPLIED_MARKER);
        if (marked) {
            message.mes = message.mes.replaceAll(APPLIED_MARKER, '').trimEnd();
            if (message.swipes?.[message.swipe_id] != null) message.swipes[message.swipe_id] = message.mes;
            updateMessageBlock(index, message);
        }

        const state = current && matchState(current.stateId);
        if (state?.epoch === current?.epoch && current && Number(index) >= current.expectedIndex
            && ELIGIBLE_GENERATIONS.has(type) && type !== 'continue' && message.mes?.trim()) {
            clearStamp(message);
            if (current.reaction) {
                stampMessage(message, { epoch: state.epoch, eventId: newId(), reactionId: current.reaction.id });
            }
            if (current.step && state.plan?.id === current.step.planId
                && (!TAG_BY_ID.get(current.step.beat.id).conditional || marked)) {
                stampMessage(message, {
                    epoch: state.epoch, eventId: newId(), planId: current.step.planId,
                    index: current.step.index, beat: current.step.beat,
                });
            }
            saveChatDebounced();
        }
    }
    ui?.refresh();
    scheduleTitle();
}

function changeSelection(state, selection) {
    state.selected = selection;
    state.draftVersion++;
    saveAndRender();
}

function addTag(state, id, desiredTarget) {
    const tag = TAG_BY_ID.get(id);
    if (!tag) throw new Error('Unknown tag.');
    if (tag.local) {
        if (state.solo) throw new Error('This reaction needs both participants.');
        state.reaction = { id: newId() };
        saveAndRender();
        ui?.status('Reaction queued for the next reply.');
        return tag;
    }
    const profiles = genders(state);
    const targets = targetsFor(tag, state, profiles, false);
    const alreadySelected = role => state.selected.some(item => item.id === id && item.target === role);
    const preferred = targetsFor(tag, state, profiles).find(role => !alreadySelected(role));
    const target = desiredTarget ?? preferred ?? targets.find(role => !alreadySelected(role)) ?? targets[0];
    if (!targets.includes(target)) throw new Error('This tag cannot be used with the current target.');
    if (state.selected.some(item => item.id === id && item.target === target)) throw new Error('That tag is already selected for this target.');
    changeSelection(state, [...state.selected, { id, target, locked: false }]);
    return tag;
}

async function saveCustom(data) {
    const prefs = preferences();
    const url = new URL(data.endpoint.trim());
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) {
        throw new Error('Enter an HTTP or HTTPS API base URL without credentials, a query, or a fragment.');
    }
    const endpoint = url.href.replace(/\/+$/, '').replace(/\/chat\/completions$/, '');
    const model = data.model.trim();
    if (!model) throw new Error('Enter a model ID.');
    const key = data.apiKey.trim();
    if (!key && (!prefs.secretId || prefs.endpoint !== endpoint)) throw new Error('Enter the API key for this endpoint.');
    if (key) {
        const route = async (action, body) => {
            const response = await fetch('/api/secrets/' + action, {
                method: 'POST', headers: getRequestHeaders(), body: body == null ? undefined : JSON.stringify(body),
            });
            if (!response.ok) throw new Error('SillyTavern could not save the API key (' + response.status + ').');
            return response;
        };
        const secrets = await (await route('read')).json();
        const previous = secrets[SECRET_KEYS.CUSTOM]?.find(secret => secret.active)?.id;
        const { id } = await (await route('write', { key: SECRET_KEYS.CUSTOM, value: key, label: 'TagRewrite' })).json();
        if (!id) throw new Error('SillyTavern did not return an API key reference.');
        if (previous) await route('rotate', { key: SECRET_KEYS.CUSTOM, id: previous });
        prefs.secretId = id;
        await readSecretState();
    }
    Object.assign(prefs, { endpoint, model, connection: 'custom' });
    saveSettingsDebounced();
    ui?.refresh();
    ui?.status('Custom connection saved.');
}

function registerTool() {
    getContext().registerFunctionTool({
        name: 'tagrewrite_queue_tag',
        displayName: 'Queue TagRewrite tag',
        description: 'Queue one fictional reality rewrite for an appropriate later roleplay scene.',
        parameters: {
            type: 'object',
            properties: {
                tag: { type: 'string', enum: TAGS.filter(tag => !tag.local).map(tag => tag.id) },
                target: { type: 'string', enum: ['char', 'user', 'both', 'scene'] },
            },
            required: ['tag', 'target'], additionalProperties: false,
        },
        shouldRegister: () => preferences().enabled && preferences().bot,
        action: async ({ tag: id, target }) => {
            const ctx = getContext();
            const state = stateFor(ctx);
            const tag = TAG_BY_ID.get(id);
            if (!preferences().enabled || !preferences().bot || !state || !tag || tag.local) return 'That rewrite is unavailable.';
            const profiles = genders(state);
            if (!(state.solo ? [state.solo] : ROLES).every(role => profiles[role])) return 'Participant genders have not been set.';
            const history = timeline(ctx.chat, state);
            if (!targetsFor(tag, state, profiles).includes(target)
                || includesPenetrationConflict([{ id, target }], history)) return 'That rewrite or target is unavailable in this scene.';
            if (state.selected.some(item => item.id === id && item.target === target)) return 'That rewrite is already selected.';
            const [selected] = snapshotSelection([{ id, target }], Math.random, Boolean(state.solo));
            addTag(state, id, target);
            if (!state.plan) state.plan = { id: newId(), draftVersion: -1, beats: [], skipped: [] };
            state.plan.beats.push({ ...selected, text: selected.effect, trigger: tag.conditional ? 'a natural moment for this rewrite' : '' });
            saveAndRender();
            return 'Queued for a later reply. The extension will announce when it activates.';
        },
        formatMessage: () => 'Queued a TagRewrite effect.',
    });
}

function view() {
    const ctx = getContext();
    const state = stateFor(ctx);
    const prefs = preferences();
    const history = state ? timeline(ctx.chat, state) : null;
    return {
        state, prefs, history, active: history ? activeEffects(history) : [], pending: history ? nextBeat(state, history) : null,
        genders: state ? genders(state) : {}, messageCount: getMessageCount(ctx.chat),
        profiles: ctx.extensionSettings.connectionManager?.profiles ?? [],
        titleBusy: jobs.has('title'), plotBusy: jobs.has('plot'), toolSupported: ctx.isToolCallingSupported?.() ?? false,
    };
}

async function handle(action, details = {}) {
    const state = stateFor();
    const prefs = preferences();
    if (action === 'preference') {
        prefs[details.key] = details.value;
        saveSettingsDebounced();
        ui.refresh();
        if (details.key === 'enabled' && !details.value) setPrompt('');
        if (details.key === 'enabled' && details.value) scheduleTitle();
        return;
    }
    if (action === 'custom') return saveCustom(details);
    if (!state) return;
    const { index, value, key } = details;
    switch (action) {
        case 'title':
            state.title = value.trim().slice(0, 120);
            state.titleStatus = state.title ? 'manual' : 'new';
            saveAndRender();
            scheduleTitle();
            break;
        case 'retry-title':
            await generateTitle(true);
            break;
        case 'gender':
            prefs.gender[state.subjects[key].id] = value;
            saveSettingsDebounced();
            ui.refresh();
            break;
        case 'solo':
            if (state.solo === value) break;
            state.solo = value;
            attempt = null;
            state.reaction = null;
            state.plan = null;
            changeSelection(state, state.selected.flatMap(item => {
                const targets = targetsFor(TAG_BY_ID.get(item.id), state, genders(state), false);
                return targets.length ? [{ ...item, target: targets.includes(item.target) ? item.target : targets[0] }] : [];
            }).filter((item, i, all) => all.findIndex(other => other.id === item.id && other.target === item.target) === i));
            break;
        case 'add':
            addTag(state, key);
            break;
        case 'remove':
            changeSelection(state, state.selected.filter((_, i) => i !== index));
            break;
        case 'target': {
            const item = state.selected[index];
            if (!item || state.selected.some((other, i) => i !== index && other.id === item.id && other.target === value)) {
                ui.refresh();
                throw new Error('That tag is already selected for this target.');
            }
            changeSelection(state, state.selected.map((other, i) => i === index ? { ...other, target: value } : other));
            break;
        }
        case 'move': {
            const selection = [...state.selected];
            const next = index + value;
            if (next >= 0 && next < selection.length) {
                [selection[index], selection[next]] = [selection[next], selection[index]];
                changeSelection(state, selection);
            }
            break;
        }
        case 'lock':
            state.selected[index].locked = !state.selected[index].locked;
            saveAndRender();
            break;
        case 'filter': {
            const values = prefs.filters[key];
            prefs.filters[key] = values.includes(value) ? values.filter(item => item !== value) : [...values, value];
            saveSettingsDebounced();
            ui.refresh();
            break;
        }
        case 'random': {
            const active = activeEffects(timeline(getContext().chat, state));
            const result = randomSelection(state, genders(state), prefs.filters, prefs.count, Math.random, active);
            if (result.error === 'locks') throw new Error('Check the locked tags. Keep at most one locked tag from each compatible type.');
            if (result.error) throw new Error(result.available + ' eligible types. Enable more types or choose a smaller roll.');
            changeSelection(state, result.selected);
            break;
        }
        case 'generate':
            if (!prefs.enabled) throw new Error('Enable TagRewrite in Settings.');
            await generatePlot(Boolean(value));
            break;
        case 'edit-beat':
            if (state.plan?.beats[index] && value.trim()) {
                state.plan.beats[index].text = value.trim().slice(0, 1600);
                saveChatDebounced();
            }
            break;
        case 'skip': {
            const pending = nextBeat(state, timeline(getContext().chat, state));
            if (pending) state.plan.skipped.push(pending.index);
            saveAndRender();
            break;
        }
        case 'release':
            state.released.push(key);
            saveAndRender();
            break;
        case 'cooldown':
            state.cooldown = value;
            saveAndRender();
            break;
        case 'aware':
            state.aware = value;
            saveAndRender();
            break;
        case 'clear':
            state.epoch = newId();
            state.draftVersion++;
            state.plan = null;
            state.reaction = null;
            state.released = [];
            attempt = null;
            saveAndRender();
            break;
    }
}

function init() {
    ui = mountPanel({ view, handle, report });
    registerTool();
    eventSource.on(event_types.GENERATION_AFTER_COMMANDS, prepareGeneration);
    eventSource.on(event_types.MESSAGE_RECEIVED, onReply);
    eventSource.on(event_types.GENERATION_STOPPED, () => {
        roleplayBusy = false;
        attempt = null;
        setPrompt('');
    });
    eventSource.on(event_types.GENERATION_ENDED, () => {
        roleplayBusy = false;
        setPrompt('');
        scheduleTitle();
    });
    eventSource.on(event_types.CHAT_CHANGED, () => {
        attempt = null;
        roleplayBusy = false;
        setPrompt('');
        stateFor();
        ui.refresh();
        scheduleTitle();
    });
    for (const event of [event_types.MESSAGE_SENT, event_types.MESSAGE_DELETED, event_types.MESSAGE_SWIPED]) {
        eventSource.on(event, () => {
            ui.refresh();
            scheduleTitle();
        });
    }
    scheduleTitle();
}

jQuery(init);
