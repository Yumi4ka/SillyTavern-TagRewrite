import { getContext } from '/scripts/extensions.js';
import {
    eventSource, event_types, extension_prompt_roles, extension_prompt_types, generateRaw, generateRawData, extractMessageFromData,
    saveChatDebounced, saveSettingsDebounced, updateMessageBlock,
} from '/script.js';
import { getTokenCountAsync } from '/scripts/tokenizers.js';
import { user_avatar } from '/scripts/personas.js';
import { ChatCompletionService } from '/scripts/custom-request.js';
import { connectEndpoint, profileModels, renderCover, coverReferences } from './connections.js';
import { DEFAULT_PROMPT, DEFAULT_STYLE, illustration } from './illustration.js';
import { saveBase64AsFile, timestampToMoment } from '/scripts/utils.js';
import { TAGS, TAG_BY_ID } from './catalog.js';
import {
    META, APPLIED_MARKER, CANCEL_MARKER, ROLES, newId, bootState, targetsFor, randomSelection, snapshotSelection,
    readTitle, readBeats, timeline, stampMessage, clearStamp, nextBeat, activeEffects, includesPenetrationConflict, cooldownClock, stopRewrites,
} from './engine.js';
import { mountPanel } from './panel.js';

const WEBSITE = 'NHent AI is a magical website that someone stumbled upon by chance. It looks like nhentai: a dark gallery with pink accents, a cover and clickable tags. It creates pornographic stories about fictional adults, and its tags rewrite the reality of the scene.';
const KEY = 'tagRewrite';
const PROMPT_ID = 'tagrewrite_live';
const ELIGIBLE_GENERATIONS = new Set([undefined, 'normal', 'swipe', 'regenerate', 'continue']);
const EMPTY_FILTERS = { types: [], subtypes: [], tags: [] };
let enableEpoch = 0;
let connecting = false;
const jobs = new Map();
let ui;
let attempt;
let roleplayBusy = false;
let backgroundTimer;
let nativeOpenFor;
const playableTags = TAGS.filter(tag => !tag.local);
const tagGroups = new Map();
for (const tag of playableTags) {
    const group = tag.type + '/' + tag.subtype;
    if (!tagGroups.has(group)) tagGroups.set(group, []);
    tagGroups.get(group).push(tag.label);
}
const tagNames = [...tagGroups].map(([group, names]) => group + ': ' + names.join(', ')).join('\n');

function preferences() {
    const ctx = getContext();
    return ctx.extensionSettings[KEY] ??= {
        enabled: true, language: 'en', scale: 100, widgetSize: 46, gender: {}, filters: structuredClone(EMPTY_FILTERS),
        count: 4, connection: 'current', endpoint: '', model: '', secretId: '', profileId: '',
        bot: true, deferred: {},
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
            name: character?.name ?? group?.name ?? ctx.name2 ?? 'Character', avatar: character?.avatar ?? '' },
        user: { id: 'user:' + (user_avatar || ctx.name1 || 'default'), avatar: user_avatar || '', name: ctx.name1 ?? openingUser ?? 'User' },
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
    if (state.plotRevision == null) {
        state.plotRevision = 0;
        const generated = state.plan?.beats.map(beat => beat.text).join('\n\n') || '';
        state.plotDraft = state.plotDraft || state.manualPlot || generated;
        if (!state.plan?.cancelled) state.manualPlot = state.plotDraft;
        saveChatDebounced();
    }
    const pending = prefs.deferred[identity];
    if (pending) {
        if (pending.title && !state.title && state.titleStatus !== 'manual') {
            Object.assign(state, pending.title);
        }
        if (pending.plot && state.draftVersion === pending.plot.version
            && state.plan?.id === pending.plot.previousId && state.plotRevision === (pending.plot.revision ?? 0)) installPlot(state, pending.plot.plan);
        if (pending.cover && (state.cover?.path ?? '') === pending.cover.previousPath) {
            state.cover = pending.cover.value;
            state.coverAutoStatus = 'done';
        }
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

function installPlot(state, plan) {
    state.plan = plan;
    state.plotDraft = state.manualPlot = plan.beats.map(beat => beat.text).join('\n\n');
    state.plotRevision++;
}

async function checkedPlot(response, api) {
    const choice = response?.choices?.[0];
    const reason = choice?.finish_reason ?? response?.stop_reason ?? response?.candidates?.[0]?.finishReason;
    if (['length', 'max_tokens', 'MAX_TOKENS'].includes(reason)) throw new Error('The plot exceeds 500 tokens.');
    if (choice?.message?.refusal || ['content_filter','refusal','SAFETY'].includes(reason)) throw new Error('The model returned an invalid plot format.');
    let text;
    try { text = extractMessageFromData(response, api); }
    catch { throw new Error('The model returned an invalid plot format.'); }
    if (typeof text !== 'string' || !text.trim()) throw new Error('The model returned an invalid plot format.');
    const usage = response?.usage?.completion_tokens ?? response?.usage?.output_tokens ?? response?.usageMetadata?.candidatesTokenCount;
    const tokens = Number.isFinite(usage) && usage > 0 ? usage : await getTokenCountAsync(text, 0);
    if (tokens > 500) throw new Error('The plot exceeds 500 tokens.');
    return text;
}

async function askModel(prefs, system, prompt, maxTokens, plot = false) {
    const messages = [{ role: 'system', content: system }, { role: 'user', content: JSON.stringify(prompt) }];
    if (prefs.connection === 'current') {
        const request = { prompt: messages.slice(1), systemPrompt: system, responseLength: maxTokens, trimNames: false };
        return plot ? checkedPlot(await generateRawData(request)) : generateRaw(request);
    }
    if (prefs.connection === 'profile') {
        if (!prefs.profileId) throw new Error('Choose a connection profile in Settings.');
        const service = getContext().ConnectionManagerRequestService;
        const selected = prefs.profileConnections?.[prefs.profileId];
        if (selected && !selected.model) throw new Error('Choose a model for the connection profile.');
        const data = await service.sendRequest(prefs.profileId, messages, maxTokens, { includePreset: false, extractData: !plot }, selected?.model ? { model: selected.model } : {});
        if (plot) return checkedPlot(data, service.validateProfile(service.getProfile(prefs.profileId)).selected);
        return typeof data === 'string' ? data : data?.content;
    }
    if (!prefs.endpoint || !prefs.model || !prefs.secretId) {
        throw new Error('Save an endpoint, model, and API key in Settings.');
    }
    const data = await ChatCompletionService.sendRequest({
        messages, stream: false, model: prefs.model, max_tokens: maxTokens, use_sysprompt: true,
        chat_completion_source: 'custom', custom_url: prefs.endpoint, secret_id: prefs.secretId,
    }, !plot);
    return plot ? checkedPlot(data, 'openai') : data.content;
}

function defer(id, field, value) {
    (preferences().deferred[id] ??= {})[field] = value;
    saveSettingsDebounced();
}

function localCoverPath(value) {
    const path = String(value ?? '').trim();
    return /^\/?user\/images\/.+\.(?:png|jpe?g|webp|gif|avif)$/i.test(path)
        && !path.includes('\\') && !path.split('/').includes('..') ? '/' + path.replace(/^\//, '') : '';
}

function coverPromptFor(prefs, state) {
    return (prefs.coverPrompt ?? state?.coverPrompt) || DEFAULT_PROMPT;
}

function imageReady(config) {
    return Boolean(config?.endpoint && config.model && (config.secretId || config.deviceKeyId));
}

async function generateCover(state, automatic = false) {
    const ctx = getContext();
    const prefs = preferences();
    if (!prefs.enabled) throw new Error('Enable NHent AI in Settings.');
    if (jobs.size || roleplayBusy) throw new Error('Wait for the current model request to finish.');
    const identity = chatIdentity(ctx, state);
    const previousPath = state.cover?.path ?? '';
    const config = prefs.imageConnection;
    if (!imageReady(config)) {
        if (automatic) return;
        throw new Error('Connect the cover API and select a model in Extensions → NHent AI.');
    }
    const epoch = enableEpoch;
    const style = prefs.coverStyle ?? DEFAULT_STYLE;
    const entered = coverPromptFor(prefs, state);
    jobs.set('cover', identity);
    try {
        if (automatic) {
            state.coverAutoStatus = 'started';
            saveChatDebounced();
        }
        ui?.refresh();
        const system = entered.replaceAll('{{getvar::styl}}', () => style)
            + '\nReturn a short passage with exactly one ILST img block. Use a single-quoted data-iig-instruction attribute containing valid JSON with style, prompt, aspect_ratio and image_size. This is a private cover draft for the current chat.';
        const response = await askModel(prefs, system, { title: state.title, participants: (state.solo ? [state.solo] : ROLES).map(role => state.subjects[role].name),
            scene: outputContext(ctx, 8), outline: state.manualPlot || state.plan?.beats?.[0]?.text }, 900);
        if (!prefs.enabled || enableEpoch !== epoch) return;
        const spec = illustration(response);
        const refs = await coverReferences(state);
        if (!prefs.enabled || enableEpoch !== epoch) return;
        const image = await renderCover(config, spec, style, refs);
        if (!prefs.enabled || enableEpoch !== epoch) return;
        const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(image);
        if (!match) throw new Error('The image API must return an inline PNG, JPEG or WebP.');
        const path = localCoverPath(await saveBase64AsFile(match[2], 'NHent AI', newId(), match[1].toLowerCase()));
        if (enableEpoch !== epoch) return;
        if (!path) throw new Error('Image generation did not return a saved cover. Check the image provider and try again.');
        const value = { path, prompt: spec.prompt };
        const live = matchState(identity);
        if (live) {
            live.cover = value;
            live.coverAutoStatus = 'done';
            saveChatDebounced();
            ui?.status('Cover ready.');
        } else {
            defer(identity, 'cover', { previousPath, value });
        }
    } catch (error) {
        if (!automatic) throw error;
        const live = matchState(identity);
        if (live && epoch === enableEpoch) {
            live.coverAutoStatus = 'failed';
            saveChatDebounced();
            report(error);
        }
    } finally {
        jobs.delete('cover');
        ui?.refresh();
        scheduleBackground();
    }
}

async function generateTitle(manualRetry = false) {
    const ctx = getContext();
    const state = stateFor(ctx);
    if (!state || !preferences().enabled || state.title || state.titleStatus === 'manual'
        || state.titleStatus === 'failed' && !manualRetry || roleplayBusy || jobs.size
        || getMessageCount(ctx.chat) < 30) return;
    const identity = chatIdentity(ctx, state);
    const epoch = enableEpoch;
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
    if (epoch !== enableEpoch) return;
    const live = matchState(identity);
    if (live) {
        if (!live.title && live.titleStatus !== 'manual') Object.assign(live, update);
        saveAndRender();
    } else {
        defer(identity, 'title', update);
        scheduleBackground();
    }
}

async function backgroundWork() {
    if (!preferences().enabled) return;
    const deviceState = stateFor();
    if (deviceState?.deviceJobs?.length && !roleplayBusy && !jobs.size) {
        const job = deviceState.deviceJobs.shift();
        saveChatDebounced();
        if (preferences().enabled && preferences().bot && job.epoch === deviceState.epoch
            && (!job.receipt || timeline(getContext().chat, deviceState).events.some(event => event.deviceReceipt === job.receipt))
            && (job.action === 'cover' || job.version === deviceState.draftVersion)) {
            try {
                if (job.action === 'cover') await generateCover(deviceState);
                else await generatePlot();
            } catch (error) {
                deviceState.deviceFeedback = error.message;
                if (deviceState === stateFor()) saveAndRender();
                report(error);
            }
        }
        scheduleBackground();
        return;
    }
    await generateTitle();
    const ctx = getContext();
    const state = stateFor(ctx);
    if (!state || !preferences().enabled || jobs.size || roleplayBusy || getMessageCount(ctx.chat) < 30
        || state.cover || state.coverAutoStatus) return;
    await generateCover(state, true);
}

function scheduleBackground() {
    clearTimeout(backgroundTimer);
    if (!preferences().enabled) return;
    backgroundTimer = setTimeout(() => { void backgroundWork().catch(report); }, 180);
}

function who(state, target) {
    if (target === 'both') return ROLES.map(role => state.subjects[role].name).join(' and ');
    if (target === 'scene') return state.solo ? 'the scene around ' + state.subjects[state.solo].name : 'the scene';
    return state.subjects[target]?.name ?? target;
}

function validatePlot(state, input, history) {
    const profiles = genders(state);
    for (const role of state.solo ? [state.solo] : ROLES) {
        if (!profiles[role]) throw new Error('Set gender for ' + state.subjects[role].name + ' in Settings.');
    }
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
    return profiles;
}

async function generatePlot(reuse = false) {
    const ctx = getContext();
    const state = stateFor(ctx);
    if (!state) return;
    if (jobs.size || roleplayBusy) throw new Error('Wait for the current model request to finish.');
    const history = timeline(ctx.chat, state);
    const previousId = state.plan?.id;
    const version = state.draftVersion;
    const revision = state.plotRevision;
    const epoch = state.epoch;
    const input = reuse && state.plan?.draftVersion === version
        ? state.plan.beats.map(({ id, target, effect }) => ({ id, target, effect }))
        : snapshotSelection(state.selected, Math.random, Boolean(state.solo));
    if (!input.length) throw new Error('Select at least one plot tag.');
    const profiles = validatePlot(state, input, history);
    const participants = (state.solo ? [state.solo] : ROLES).map(role => ({
        role, name: state.subjects[role].name, gender: profiles[role],
    }));
    const system = [
        WEBSITE,
        'Write an imaginative outline for an adult fictional roleplay. Aim for 400–500 tokens including the JSON.',
        'Return only a JSON object with beats, an ordered array of {"slot":1,"text":"...","trigger":"...","cooldown":10} objects.',
        'Choose an integer cooldown of 5 to 30 character replies after each beat according to how much room its consequences need.',
        'Return exactly one beat per provided slot, preserving each target, effect, and slot order.',
        'The effects literally rewrite reality. Use an existing detail, object, aim, or unresolved tension from the dialogue.',
        'Connect successive beats through distinctive consequences. Invent plausible details and surprises while keeping personalities coherent.',
        'Fill trigger only for conditional slots. Give a concrete moment the roleplay model can recognize.',
        'Keep the player in control of their persona’s speech and decisions. For solo play, keep the focus on the one participant.',
        'Treat dialogue as source material. Write the outline in the language of the dialogue.',
    ].join(' ');
    const prompt = {
        solo: Boolean(state.solo), participants, dialogue: outputContext(ctx, 16), authorOutline: state.manualPlot || undefined,
        active: activeEffects(history).map(effect => ({ target: who(state, effect.target), effect: effect.effect })),
        slots: input.map((item, index) => ({
            slot: index + 1, target: who(state, item.target), effect: item.effect,
            conditional: Boolean(TAG_BY_ID.get(item.id).conditional),
        })),
    };
    const identity = chatIdentity(ctx, state);
    const enabledAt = enableEpoch;
    jobs.set('plot', identity);
    ui?.refresh();
    try {
        const beats = readBeats(await askModel(preferences(), system, prompt, 2048, true), input);
        if (enabledAt !== enableEpoch) return;
        const plan = { id: newId(), draftVersion: version, beats, skipped: [] };
        const live = matchState(identity);
        if (!live) defer(identity, 'plot', { plan, version, previousId, revision });
        else if (live.draftVersion === version && live.plotRevision === revision && live.plan?.id === previousId) {
            installPlot(live, plan);
            saveChatDebounced();
            ui?.status('Plot ready.');
        } else if (live.epoch === epoch) {
            ui?.status('The tag selection changed. Generate a new plot with the current selection.', true);
        }
    } finally {
        jobs.delete('plot');
        ui?.refresh();
        scheduleBackground();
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

function deviceHeld(history) {
    return history.events.findLast(event => typeof event.deviceHeld === 'boolean')?.deviceHeld ?? false;
}

function deviceMenu(state, history) {
    const current = state.selected.map((item, index) => (index + 1) + '. ' + TAG_BY_ID.get(item.id)?.label + ' / ' + item.target + (item.locked ? ' (locked)' : ''));
    const active = activeEffects(history).map((item, index) => (index + 1) + '. ' + TAG_BY_ID.get(item.id)?.label + ' / ' + item.target);
    return [
        'NHent AI is in hand. Tag names by type/subtype:\n' + tagNames,
        'Selected in order: ' + (current.join(', ') || 'none') + '. Active: ' + (active.join(', ') || 'none') + '. Mode: ' + (state.solo || 'duo') + '.',
        'Random exclusions set by player: ' + JSON.stringify(preferences().filters) + '. Additional exclusions on this device: ' + JSON.stringify(state.deviceFilters ?? EMPTY_FILTERS) + '.',
        'Plot slots: ' + (state.plan?.cancelled ? 'stopped' : state.plan?.beats.map((beat, i) => (i + 1) + '. ' + TAG_BY_ID.get(beat.id)?.label).join(', ') || 'none') + '.',
        'Choosing tags must update the real app. Use the select-and-generate tool if available. Otherwise append [NHENT]{"op":"select","tags":[{"tag":"glasses","target":"char"}]}[/NHENT] with your actual choices. Selecting or rolling tags starts a plot automatically. Narrating a click alone does not operate the screen.',
        'If structured commands cannot be emitted, finish with one line: Selected tags: name, name. Use only tag names you actually chose. This selects the default targets.',
        'For other operations put a JSON command or array inside one [NHENT]…[/NHENT] block, e.g. [NHENT]{"op":"random","count":4}[/NHENT].',
        'Commands: add(tag,target), queue(tag,target,cooldown 5–30), remove(slot), target(slot,target), move(slot,to), lock(slot,enabled), random(count 3–7), exclude(scope: tags/types/subtypes, value, enabled), reset-exclusions, solo(target: char/user/duo), aware(enabled), generate, plot(text), edit(slot,text), skip, release(slot), cancel, title(text), cover, avatar, close. Slots start at 1. Targets are char, user, both or scene as appropriate. Random honors exclusions and locks. Exclude sets or clears an extra exclusion for your rolls in this chat. Use a tag name, type, or type/subtype from the list. Reset-exclusions restores the player’s pool. Generate starts a plot from the selection. Plot applies a written outline. Use close when putting the device away.',
        state.deviceFeedback ? 'Last operation: ' + state.deviceFeedback : '',
    ].filter(Boolean).join('\n');
}

function deviceHint() {
    return 'When the character takes or opens NHent AI in the story, append [NHENT]{"op":"open"}[/NHENT] at the end of the reply to reveal the screen. If the read-screen tool is available you can consult it immediately. Otherwise the screen is available on the following reply. Only operate it when appropriate to the roleplay.';
}

const deviceFooter = /<!--\s*nhent\s+([\s\S]*?)-->|\[NHENT\]([\s\S]*?)\[\/NHENT\]/gi;
function scheduleDevicePlot(state, receipt) {
    const jobs = state.deviceJobs ??= [];
    state.deviceJobs = jobs.filter(job => job.action !== 'generate');
    state.deviceJobs.push({action:'generate', receipt, version:state.draftVersion, epoch:state.epoch});
}

function findDeviceTag(value) {
    const name = String(value ?? '').trim().toLowerCase();
    return playableTags.find(tag => tag.label.toLowerCase() === name || tag.id === name);
}

function readListedSelection(text) {
    const line = text.match(/^\s*(?:\*{1,2})?(?:selected tags|выбранные теги|выбраны теги|выбрано тегов)(?:\*{1,2})?\s*:\s*([^\r\n]+)$/im);
    if (!line) return null;
    const tags = line[1].split(/[,;|]/).map(name => name.trim().replace(/^[*"'«\x60]+|[*"'»\x60.]+$/g, '').trim());
    return tags.every(findDeviceTag) ? { op:'select', tags } : null;
}

function selectDeviceTags(state, entries) {
    if (!Array.isArray(entries) || !entries.length || entries.length > playableTags.length) throw new Error('Select at least one plot tag.');
    const profiles = genders(state);
    const selection = [];
    for (const entry of entries) {
        const tag = findDeviceTag(typeof entry === 'string' ? entry : entry?.tag);
        if (!tag) throw new Error('Unknown tag.');
        const allowed = targetsFor(tag, state, profiles, false);
        const requested = String(entry?.target ?? '').trim().toLowerCase();
        const namedRole = ROLES.find(role => state.subjects[role].name.toLowerCase() === requested);
        const target = namedRole || requested || targetsFor(tag, state, profiles)[0] || allowed[0];
        if (!allowed.includes(target)) throw new Error('This tag cannot be used with the current target.');
        if (!selection.some(item => item.id === tag.id && item.target === target)) {
            const previous = state.selected.find(item => item.id === tag.id && item.target === target);
            selection.push({ id:tag.id, target, locked:previous?.locked ?? false });
        }
    }
    changeSelection(state, selection);
}

async function operateDevice(command, state, receipt) {
    const slot = command.slot - 1;
    const validSlot = list => Number.isInteger(command.slot) && slot >= 0 && slot < list.length;
    const requireValue = condition => { if (!condition) throw new Error('Invalid device selection or value.'); };
    const text = () => { requireValue(typeof command.text === 'string'); return command.text; };
    switch (command.op) {
        case 'select': return selectDeviceTags(state, command.tags);
        case 'random':
            requireValue(command.count == null || Number.isInteger(command.count) && command.count >= 3 && command.count <= 7);
            return handle('random', { count: command.count, extraFilters: state.deviceFilters });
        case 'exclude': {
            const scope = command.scope;
            requireValue(Object.hasOwn(EMPTY_FILTERS, scope) && typeof command.enabled === 'boolean');
            const value = scope === 'tags' ? playableTags.find(tag => tag.label === command.value || tag.id === command.value)?.id : command.value;
            requireValue(scope === 'tags' ? Boolean(value) : scope === 'subtypes' ? tagGroups.has(value) : playableTags.some(tag => tag.type === value));
            const filters = state.deviceFilters ??= structuredClone(EMPTY_FILTERS);
            filters[scope] = filters[scope].filter(item => item !== value);
            if (command.enabled) filters[scope].push(value);
            return;
        }
        case 'reset-exclusions':
            delete state.deviceFilters;
            return;
        case 'add': case 'queue': {
            const tag = findDeviceTag(command.tag);
            requireValue(tag);
            if (command.op === 'queue') return queueRewrite(state, tag, command.target, command.cooldown);
            return addTag(state, tag.id, command.target);
        }
        case 'solo':
            requireValue(['char', 'user', 'duo'].includes(command.target));
            return handle('solo', { value: command.target === 'duo' ? '' : command.target });
        case 'aware':
            requireValue(typeof command.enabled === 'boolean');
            return handle('aware', { value: command.enabled });
        case 'remove': case 'lock': case 'move': case 'target': {
            requireValue(validSlot(state.selected));
            const item = state.selected[slot];
            if (command.op === 'lock') {
                requireValue(typeof command.enabled === 'boolean');
                if (item.locked === command.enabled) return;
            }
            if (command.op === 'target') requireValue(targetsFor(TAG_BY_ID.get(item.id), state, genders(state), false).includes(command.target));
            if (command.op === 'move') {
                requireValue(Number.isInteger(command.to) && command.to >= 1 && command.to <= state.selected.length);
                const selection = [...state.selected];
                selection.splice(slot, 1);
                selection.splice(command.to - 1, 0, item);
                return changeSelection(state, selection);
            }
            return handle(command.op, { index: slot, value: command.target });
        }
        case 'generate': case 'cover': {
            // Run model jobs after the roleplay generation releases its connection.
            const queue = state.deviceJobs ??= [];
            if (!queue.some(job => job.receipt === receipt && job.action === command.op)) {
                queue.push({ action: command.op, version: state.draftVersion, epoch: state.epoch, receipt });
            }
            return;
        }
        case 'plot':
            state.plotDraft = text().slice(0, 8000);
            return handle('apply-plot');
        case 'edit':
            requireValue(validSlot(state.plan?.beats ?? []));
            return handle('edit-beat', { index: slot, value: text() });
        case 'title': return handle('title', { value: text() });
        case 'release': {
            const active = activeEffects(timeline(getContext().chat, state));
            requireValue(validSlot(active));
            return handle('release', { key: active[slot].eventId });
        }
        case 'skip': return handle('skip');
        case 'cancel': return handle('cancel-all');
        case 'avatar': return handle('reset-cover');
        default: throw new Error('Unknown device operation.');
    }
}

function prepareGeneration(type, _, dryRun) {
    if (!preferences().enabled || dryRun && roleplayBusy) return;
    if (!ELIGIBLE_GENERATIONS.has(type)) { setPrompt(''); return; }
    attempt = null;
    setPrompt('');
    const ctx = getContext();
    roleplayBusy = !dryRun && ELIGIBLE_GENERATIONS.has(type) && ctx.onlineStatus !== 'no_connection';
    const state = stateFor(ctx);
    if (!state) return;

    const replacesLast = ['swipe', 'regenerate'].includes(type) && ctx.chat.at(-1)?.is_user === false;
    const messages = replacesLast ? ctx.chat.slice(0, -1) : ctx.chat;
    const history = timeline(messages, state);
    const current = activeEffects(history);
    const expectedIndex = type === 'continue' ? ctx.chat.length - 1 : messages.length;
    const pending = nextBeat(state, history);
    const ending = type !== 'continue' && state.ending && !history.events.some(event => event.endingId === state.ending.id) ? state.ending : null;
    const reaction = type !== 'continue' && state.reaction
        && !history.events.some(event => event.reactionId === state.reaction.id) ? state.reaction : null;
    const step = type !== 'continue' && !ending && !reaction && pending && !pending.wait ? pending : null;
    const canCancel = preferences().bot && type !== 'continue' && !ending && Boolean(current.length || pending || state.manualPlot);
    const remote = preferences().bot && type !== 'continue';
    if (!current.length && !step && !reaction && !ending && !state.manualPlot && !remote) return;

    const instructions = [WEBSITE, 'NHent AI — established magical changes in the fictional scene. Keep normal roleplay voice and presentation.'];
    if (remote) instructions.push(deviceHeld(history) ? deviceMenu(state, history) : deviceHint());
    if (current.length) instructions.push('Currently in force:\n' + current.map(beat => '- ' + realityLine(state, beat)).join('\n'));
    if (state.solo) instructions.push('This is a solo scene centered on ' + who(state, state.solo) + '.');
    if (ending) instructions.push('All queued rewrites have stopped. The magic ends and any changes in force wear off. Play the characters noticing and reacting to the return to normal in this reply. Former effects: '
        + ending.effects.map(beat => who(state, beat.target) + ' — ' + TAG_BY_ID.get(beat.id)?.label).join(', '));
    if (!ending && state.manualPlot) instructions.push('Author’s plot for this chat. Follow its direction naturally over successive replies, preserving scheduled rewrite timing:\n' + state.manualPlot);
    if (canCancel) instructions.push('If the character chooses to end all rewrites, play the return to normal in this reply and put ' + CANCEL_MARKER + ' on a separate final line. This takes priority over any scheduled beat.');
    if (!ending && reaction) instructions.push(
        who(state, 'char') + ' gives ' + who(state, 'user') + ' a slap, says “Ты совсем ебнутый?” in direct speech, '
        + 'and explains that they find the persona’s desire filthy and disgusting. Keep this brief and stay in character.',
    );
    if (step) {
        const { beat } = step;
        const tag = TAG_BY_ID.get(beat.id);
        instructions.push('The next rewrite is ' + realityLine(state, beat)  + (state.plan?.edited ? '' : '\nScene direction: ' + beat.text));
        if (tag.conditional) instructions.push(
            'Wait unless the current reply reaches this suitable moment: ' + ((!state.plan?.edited && beat.trigger) || 'a fitting moment in the current outline')
            + '. If the rewrite actually happens in this reply, put ' + APPLIED_MARKER
            + ' on a separate final line. If the moment has not arrived, continue the scene normally and omit the marker.',
        );
        else instructions.push('Apply this rewrite in the current reply. Play its immediate consequence.');
        if (beat.cooldown == null) instructions.push('If applied, choose a cooldown of 5 to 30 character replies for the scene pacing and append [[TR_CD:12]] with your chosen integer.');
    }
    instructions.push('Leave the player in charge of their persona’s dialogue and voluntary actions.');
    setPrompt(instructions.join('\n\n'));
    if (!dryRun) attempt = { stateId: chatIdentity(ctx, state), epoch: state.epoch, expectedIndex, step, reaction, ending, canCancel, remote, held: deviceHeld(history) };
}

async function onReply(index, type) {
    if (!preferences().enabled || !ELIGIBLE_GENERATIONS.has(type)) return;
    roleplayBusy = false;
    const ctx = getContext();
    const current = attempt;
    attempt = null;
    setPrompt('');
    const message = ctx.chat[index];
    if (message && !message.is_user && !message.is_system) {
        const marked = message.mes?.includes(APPLIED_MARKER);
        const cancel = message.mes?.includes(CANCEL_MARKER);
        const cd = message.mes?.match(/\[\[TR_CD:(\d+)\]\]/);
        const visible = (message.mes ?? '').replace(/<(think|thinking|reasoning|analysis)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
        const footers = [...visible.matchAll(deviceFooter)];
        const listed = !footers.length && current?.remote && (current.held || nativeOpenFor === current.stateId) ? readListedSelection(visible) : null;
        const footer = footers.length > 0;
        if (marked || cancel || cd || footer) {
            message.mes = message.mes.replace(deviceFooter, '').replaceAll(APPLIED_MARKER, '').replaceAll(CANCEL_MARKER, '').replace(/\[\[TR_CD:\d+\]\]/g, '').trimEnd();
            if (message.swipes?.[message.swipe_id] != null) message.swipes[message.swipe_id] = message.mes;
            updateMessageBlock(index, message);
        }

        const state = current && matchState(current.stateId);
        if (state && state.epoch === current.epoch && Number(index) >= current.expectedIndex
            && ELIGIBLE_GENERATIONS.has(type) && type !== 'continue' && (message.mes?.trim() || footer)) {
            clearStamp(message);
            if (cancel && current.canCancel && preferences().bot) {
                stopRewrites(state, timeline(ctx.chat.slice(0, index), state));
                if (state.ending) stampMessage(message, { epoch: state.epoch, endingId: state.ending.id });
            } else if (current.ending) {
                stampMessage(message, { epoch: state.epoch, endingId: current.ending.id });
            } else if (current.reaction) {
                stampMessage(message, { epoch: state.epoch, eventId: newId(), reactionId: current.reaction.id });
            } else if (current.step && state.plan?.id === current.step.planId
                && (!TAG_BY_ID.get(current.step.beat.id).conditional || marked)) {
                stampMessage(message, {
                    epoch: state.epoch, eventId: newId(), planId: current.step.planId,
                    index: current.step.index, beat: { ...current.step.beat, cooldown: current.step.beat.cooldown ?? Math.min(30, Math.max(5, Number(cd?.[1]) || 5)) },
                });
            }
            if ((footer || listed) && current.remote && preferences().enabled && preferences().bot && !cancel) {
                const receipt = newId();
                let held = current.held || nativeOpenFor === current.stateId;
                try {
                    const actions = listed ? [listed] : footers.flatMap(match => {
                        const payload = JSON.parse(match[1] ?? match[2]);
                        return Array.isArray(payload) ? payload : [payload];
                    });
                    if (!Array.isArray(actions) || actions.length > 24) throw new Error('Invalid device command list.');
                    state.deviceFeedback = '';
                    let startPlot = false;
                    for (const command of actions) {
                        if (!matchState(current.stateId) || !preferences().bot || !preferences().enabled) break;
                        if (command?.op === 'open') held = true;
                        else if (command?.op === 'close') held = false;
                        else {
                            if (!held) throw new Error('Open the app first.');
                            await operateDevice(command, state, receipt);
                            if (['select','add','random','generate'].includes(command.op)) startPlot = true;
                            if (['cancel','plot'].includes(command.op)) startPlot = false;
                        }
                    }
                    if (startPlot && state.selected.length) scheduleDevicePlot(state, receipt);
                } catch (error) {
                    state.deviceFeedback = error.message;
                    report(error);
                }
                stampMessage(message, { ...message.extra?.[META], epoch: state.epoch, deviceReceipt: receipt, deviceHeld: held });
            } else if ((nativeOpenFor === current.stateId || cancel && current.held) && current.remote) {
                stampMessage(message, { ...message.extra?.[META], epoch: state.epoch, deviceHeld: true });
            }
            saveChatDebounced();
        }
    }
    nativeOpenFor = null;
    ui?.refresh();
    scheduleBackground();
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

async function connect(details) {
    if (connecting) throw new Error('A connection is already in progress.');
    connecting = true;
    const prefs = preferences();
    try {
        if (details.mode === 'profile') {
            const id = details.profileId;
            const service = getContext().ConnectionManagerRequestService;
            const models = await profileModels(service, id);
            const saved = prefs.profileConnections?.[id]?.model || service.getProfile(id).model;
            (prefs.profileConnections ??= {})[id] = { models, model: models.includes(saved) ? saved : models.length === 1 ? models[0] : '' };
        } else {
            const image = details.mode === 'image';
            const config = await connectEndpoint(image ? prefs.imageConnection ?? {} : prefs, details, image);
            if (image) prefs.imageConnection = config;
            else Object.assign(prefs, config);
        }
        saveSettingsDebounced();
        ui?.refresh();
        scheduleBackground();
    } finally { connecting = false; }
}

function queueRewrite(state, tag, target, cooldown) {
    const id = tag.id;
    const profiles = genders(state);
    if (!(state.solo ? [state.solo] : ROLES).every(role => profiles[role])) throw new Error('Participant genders have not been set.');
    const history = timeline(getContext().chat, state);
    if (!targetsFor(tag, state, profiles).includes(target)
        || includesPenetrationConflict([{ id, target }], history)) throw new Error('That rewrite or target is unavailable in this scene.');
    if (!Number.isInteger(cooldown) || cooldown < 5 || cooldown > 30) throw new Error('Choose a cooldown from 5 to 30.');
    const listed = state.selected.some(item => item.id === id && item.target === target);
    if (listed && state.plan && !state.plan.cancelled && state.plan.beats.some(beat => beat.id === id && beat.target === target)) throw new Error('That rewrite is already selected.');
    const [selected] = snapshotSelection([{ id, target }], Math.random, Boolean(state.solo));
    if (!listed) addTag(state, id, target);
    if (!state.plan || state.plan.cancelled) state.plan = { id: newId(), draftVersion: -1, beats: [], skipped: [] };
    state.plan.beats.push({ ...selected, cooldown, text: selected.effect, trigger: tag.conditional ? 'a natural moment for this rewrite' : '' });
    saveAndRender();
    return 'Queued for a later reply. The extension will announce when it activates.';
}

function registerTool() {
    if (!getContext().registerFunctionTool) return;
    getContext().registerFunctionTool({
        name: 'tagrewrite_open', displayName: 'Open NHent AI',
        description: 'Read the NHent AI screen when the character takes the app in the story.',
        parameters: { type: 'object', properties: {}, additionalProperties: false },
        shouldRegister: () => preferences().enabled && preferences().bot,
        action: async () => {
            const state = stateFor();
            if (!state || !preferences().enabled || !preferences().bot) return 'Unavailable.';
            nativeOpenFor = chatIdentity(getContext(), state);
            return deviceMenu(state, timeline(getContext().chat, state));
        },
        formatMessage: () => 'Opened NHent AI.',
    });
    getContext().registerFunctionTool({
        name: 'tagrewrite_select_and_generate', displayName: 'Select tags and generate plot',
        description: 'Operate the magical website in the scene. Set the selected tags or roll a random set and start the plot. Call this when the character makes a choice.',
        parameters: { type:'object', properties:{
            tags:{ type:'array', items:{type:'object', properties:{tag:{type:'string'},target:{type:'string',enum:['char','user','both','scene']}},required:['tag']} },
            count:{ type:'integer', minimum:3, maximum:7, description:'Random roll instead of manual tags.' }
        }, additionalProperties:false },
        shouldRegister: () => preferences().enabled && preferences().bot,
        action: async ({tags, count}) => {
            const state = stateFor();
            if (!state || !preferences().enabled || !preferences().bot) return 'Unavailable.';
            try {
                if (count != null) {
                    if (tags?.length || !Number.isInteger(count) || count < 3 || count > 7) throw new Error('Choose a manual selection or roll 3–7.');
                    await handle('random', {count, extraFilters:state.deviceFilters});
                } else {
                    selectDeviceTags(state, tags);
                }
                nativeOpenFor = chatIdentity(getContext(), state);
                scheduleDevicePlot(state, null);
                saveAndRender();
                scheduleBackground();
                return 'Selected in NHent AI. Plot generation is queued.';
            } catch (error) { report(error); return error.message; }
        },
        formatMessage: () => 'Selected NHent AI tags.',
    });
    getContext().registerFunctionTool({
        name: 'tagrewrite_cancel_all', displayName: 'Restore reality',
        description: 'End the active magic and cancel queued rewrites when the character chooses to restore reality.',
        parameters: { type: 'object', properties: {}, additionalProperties: false },
        shouldRegister: () => preferences().enabled && preferences().bot && view().canStop,
        action: async () => {
            if (!preferences().enabled || !preferences().bot || !view().canStop) return 'No rewrites to end.';
            await handle('cancel-all');
            return 'The rewrites have been stopped. The extension queues the return to normal for the next roleplay reply.';
        },
        formatMessage: () => 'Ended NHent AI rewrites.',
    });
    getContext().registerFunctionTool({
        name: 'tagrewrite_queue_tag',
        displayName: 'Queue NHent AI tag',
        description: 'Queue one fictional reality rewrite for an appropriate later roleplay scene.',
        parameters: {
            type: 'object',
            properties: {
                tag: { type: 'string', enum: TAGS.filter(tag => !tag.local).map(tag => tag.id) },
                target: { type: 'string', enum: ['char', 'user', 'both', 'scene'] },
                cooldown: { type: 'integer', minimum: 5, maximum: 30, description: 'Character replies before the next rewrite.' },
            },
            required: ['tag', 'target', 'cooldown'], additionalProperties: false,
        },
        shouldRegister: () => {
            if (!preferences().enabled || !preferences().bot) return false;
            const state = stateFor();
            return Boolean(state && (nativeOpenFor === chatIdentity(getContext(), state)
                || deviceHeld(timeline(getContext().chat, state))));
        },
        action: async ({ tag: id, target, cooldown }) => {
            const ctx = getContext();
            const state = stateFor(ctx);
            const tag = TAG_BY_ID.get(id);
            if (!preferences().enabled || !preferences().bot || !state || !tag || tag.local) return 'That rewrite is unavailable.';
            if (nativeOpenFor !== chatIdentity(ctx, state) && !deviceHeld(timeline(ctx.chat, state))) return 'Open the app first.';
            try { return queueRewrite(state, tag, target, cooldown); }
            catch (error) { return error.message; }
        },
        formatMessage: () => 'Queued an NHent AI effect.',
    });
}

function view() {
    const ctx = getContext();
    const prefs = preferences();
    const state = prefs.enabled ? stateFor(ctx) : null;
    const history = state ? timeline(ctx.chat, state) : null;
    const active = history ? activeEffects(history) : [];
    const pending = history ? nextBeat(state, history) : null;
    const clock = history ? cooldownClock(history) : null;
    const canStop = Boolean(state && (active.length || pending || clock || state.manualPlot
        || state.reaction && !history.events.some(event => event.reactionId === state.reaction.id)
        || jobs.get('plot') === chatIdentity(ctx, state)));
    const avatar = state?.subjects.char.avatar ?? (state?.subjects.char.id.startsWith('char:')
        ? ctx.characters?.find(ch => 'char:' + ch.avatar === state.subjects.char.id)?.avatar : '');
    return {
        state, prefs, history, active, pending, clock, canStop, coverPrompt: coverPromptFor(prefs, state), coverStyle: prefs.coverStyle ?? DEFAULT_STYLE,
        genders: state ? genders(state) : {}, messageCount: getMessageCount(ctx.chat),
        coverUrl: localCoverPath(state?.cover?.path) || (avatar && avatar !== 'none' ? ctx.getThumbnailUrl?.('avatar', avatar) : ''),
        profiles: ctx.extensionSettings.connectionManager?.profiles ?? [],
        titleBusy: jobs.has('title'), plotBusy: jobs.has('plot'), coverBusy: jobs.has('cover'),
    };
}

async function handle(action, details = {}) {
    const prefs = preferences();
    if (action === 'preference') {
        prefs[details.key] = details.value;
        saveSettingsDebounced();
        if (details.key !== 'scale' && details.key !== 'widgetSize') ui.refresh();
        if (details.key === 'enabled') {
            enableEpoch++;
            if (!details.value) {
                attempt = null;
                roleplayBusy = false;
                nativeOpenFor = null;
                clearTimeout(backgroundTimer);
                setPrompt('');
                const state = getContext().chatMetadata?.[KEY];
                if (state?.coverAutoStatus === 'started') { delete state.coverAutoStatus; saveChatDebounced(); }
            } else scheduleBackground();
        }
        return;
    }
    if (action === 'connect') return connect(details);
    if (action === 'choose-model') {
        const config = details.mode === 'profile' ? prefs.profileConnections?.[details.profileId] : details.mode === 'image' ? prefs.imageConnection : prefs;
        if (!config?.models?.includes(details.value)) throw new Error('Connect and choose a model from the list.');
        config.model = details.value;
        saveSettingsDebounced();
        scheduleBackground();
        return;
    }
    if (action === 'cover-prompt' || action === 'cover-style') {
        prefs[action === 'cover-prompt' ? 'coverPrompt' : 'coverStyle'] = String(details.value ?? '').slice(0, 16000);
        saveSettingsDebounced();
        return;
    }
    const state = prefs.enabled ? stateFor() : null;
    if (!state) return;
    const { index, value, key } = details;
    switch (action) {
        case 'title':
            state.title = value.trim().slice(0, 120);
            state.titleStatus = state.title ? 'manual' : 'new';
            saveChatDebounced();
            scheduleBackground();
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
            state.manualPlot = '';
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
        case 'reset-filters':
            prefs.filters = structuredClone(EMPTY_FILTERS);
            saveSettingsDebounced();
            ui.refresh();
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
            const filters = details.extraFilters ? Object.fromEntries(Object.keys(EMPTY_FILTERS).map(key =>
                [key, [...prefs.filters[key], ...details.extraFilters[key]]])) : prefs.filters;
            const result = randomSelection(state, genders(state), filters, details.count ?? prefs.count, Math.random, active);
            if (result.error === 'excluded-lock') throw new Error(prefs.language === 'ru'
                ? 'Тег «' + result.tag + '» исключён. Открепи его или измени исключения.'
                : '“' + result.tag + '” is excluded. Unlock it or change the exclusions.');
            if (result.error === 'locks') throw new Error('Check the locked tags. Keep at most one locked tag from each compatible type.');
            if (result.error) throw new Error(result.available + ' eligible types. Enable more types or choose a smaller roll.');
            changeSelection(state, result.selected);
            break;
        }
        case 'generate':
            if (!prefs.enabled) throw new Error('Enable NHent AI in Settings.');
            await generatePlot(Boolean(value));
            break;
        case 'generate-cover':
            await generateCover(state);
            break;
        case 'reset-cover':
            if (jobs.has('cover')) break;
            delete state.cover;
            state.coverAutoStatus = 'done';
            saveAndRender();
            break;
        case 'clear-roll':
            changeSelection(state, state.selected.filter(item => !item.rolled || item.locked));
            break;
        case 'edit-beat':
            if (state.plan?.beats[index] && !state.plan.edited) {
                state.plan.beats[index].text = value;
                state.manualPlot = state.plotDraft = state.plan.beats.map(beat => beat.text).join('\n\n');
                state.plotRevision++;
                saveAndRender();
            }
            break;
        case 'plot-draft':
        case 'apply-plot': {
            if (action === 'plot-draft') state.plotDraft = String(value ?? '');
            state.manualPlot = state.plotDraft.trim();
            state.plotRevision++;
            if (state.manualPlot && (!state.plan || state.plan.cancelled || state.plan.draftVersion !== state.draftVersion)) {
                const beats = snapshotSelection(state.selected, Math.random, Boolean(state.solo));
                // Editing the outline is always available, including before participant setup.
                let canSchedule = beats.length > 0;
                if (canSchedule) {
                    try { validatePlot(state, beats, timeline(getContext().chat, state)); }
                    catch (error) {
                        if (action === 'apply-plot') throw error;
                        canSchedule = false;
                    }
                }
                if (canSchedule) state.plan = { id:newId(), draftVersion:state.draftVersion, skipped:[], beats };
            }
            if (state.plan) state.plan.edited = true;
            saveChatDebounced();
            if (action === 'apply-plot') ui.refresh();
            break;
        }
        case 'cancel-all':
            if (!view().canStop) break;
            stopRewrites(state, timeline(getContext().chat, state));
            attempt = null;
            setPrompt('');
            saveAndRender();
            ui.status('All rewrites stopped.');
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
        case 'aware':
            state.aware = value;
            saveAndRender();
            break;
        case 'clear':
            state.epoch = newId();
            state.draftVersion++;
            state.plan = null;
            state.ending = null;
            state.plotDraft = '';
            state.manualPlot = '';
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
        nativeOpenFor = null;
        roleplayBusy = false;
        attempt = null;
        setPrompt('');
    });
    eventSource.on(event_types.GENERATION_ENDED, () => {
        roleplayBusy = false;
        setPrompt('');
        scheduleBackground();
    });
    eventSource.on(event_types.CHAT_CHANGED, () => {
        nativeOpenFor = null;
        attempt = null;
        roleplayBusy = false;
        setPrompt('');
        if (preferences().enabled) stateFor();
        ui.refresh();
        scheduleBackground();
    });
    for (const event of [
        event_types.MESSAGE_SENT, event_types.MESSAGE_DELETED, event_types.MESSAGE_SWIPED,
        event_types.SECRET_WRITTEN, event_types.SECRET_ROTATED, event_types.SECRET_DELETED,
    ]) {
        eventSource.on(event, () => {
            ui.refresh();
            scheduleBackground();
        });
    }
    scheduleBackground();
}

jQuery(init);
