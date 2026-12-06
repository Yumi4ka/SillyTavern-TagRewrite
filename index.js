import { startHistory, requestAnchor, findAnchor, recordHistory, restoreHistory, rememberOrder, forgetDeletedTail, attachNativeChanges } from './history.js';
import { getContext } from '/scripts/extensions.js';
import {
    eventSource, event_types, extension_prompt_roles, extension_prompt_types, generateRaw, generateRawData, extractMessageFromData,
    saveChatDebounced, saveSettings, saveSettingsDebounced, updateMessageBlock,
} from '/script.js';
import { getTokenCountAsync } from '/scripts/tokenizers.js';
import { parseReasoningFromString } from '/scripts/reasoning.js';
import { user_avatar } from '/scripts/personas.js';
import { ChatCompletionService } from '/scripts/custom-request.js';
import { baseUrl, saveCredential, discoverModels, profileModels, renderCover, coverReferences } from './connections.js';
import { COVER_SCENE_GUIDANCE, DEFAULT_PROMPT, DEFAULT_STYLE, ExplicitCoverPromptError, illustration } from './illustration.js';
import { saveBase64AsFile, timestampToMoment } from '/scripts/utils.js';
import { TAGS, TAG_BY_ID } from './catalog.js';
import {
    META, APPLIED_MARKER, CANCEL_MARKER, ROLES, newId, bootState, targetsFor, randomSelection, snapshotSelection,
    readTitle, readPlot, MissingPlotSlotsError, timeline, stampMessage, clearStamp, nextBeat, activeEffects, includesPenetrationConflict, pendingBeats, stopRewrites, clearScene,
} from './engine.js';
import { mountPanel } from './panel.js';

const WEBSITE = 'NHent AI is a website that changes reality.';
const SCENE_BOUNDARIES = 'Apply each rewrite only to what its effect describes. Carry over the established setting, props, appearance, clothes and personality unless an assigned rewrite or an action in the scene changes them. Treat active rewrites as facts of the scene. A change in attraction, perception or mood shapes what a participant feels. Each participant chooses how to respond and whether to become intimate. If a situation leaves no room for a voluntary choice, follow its magical, physical or emotional consequences.';
const KEY = 'tagRewrite';
const PROMPT_ID = 'tagrewrite_live';
const PLOT_MAX_TOKENS = 6000;
const COVER_PROMPT_MAX_TOKENS = 6000;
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
let nativeDraft;
let nativeWrite;
let nativeSelectionFor;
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
    const prefs = ctx.extensionSettings[KEY] ??= {
        enabled: true, language: 'en', scale: 100, widgetSize: 46, gender: {}, filters: structuredClone(EMPTY_FILTERS),
        count: 4, connection: 'current', endpoint: '', model: '', secretId: '', profileId: '',
        bot: true, allowPersonaMentalEffects: false, deferred: {},
    };
    if (!prefs.coverPresets) {
        prefs.coverPresets = [];
        const old = Object.values(prefs.coverAccounts ?? {});
        if (prefs.imageConnection) old.push(prefs.imageConnection);
        for (const config of old) {
            if (!config.endpoint) continue;
            const prior = prefs.coverPresets.find(p => p.config.endpoint === config.endpoint && p.config.type === config.type);
            const preset = prior ?? {id:newId(), name:defaultPresetName(config)};
            preset.config = config;
            if (!prior) prefs.coverPresets.push(preset);
            if (config === prefs.imageConnection) prefs.coverPresetId = preset.id;
        }
        delete prefs.coverAccounts;
        saveSettingsDebounced();
    }
    return prefs;
}

function defaultPresetName(config) {
    return new URL(config.endpoint).host + ' · ' + config.type;
}

function updateImageConfig(prefs, config) {
    prefs.imageConnection = config;
    const preset = prefs.coverPresets.find(item => item.id === prefs.coverPresetId);
    if (preset) preset.config = config;
}

function pickModel(models, image) {
    return (image && models.find(id => /image|imagen|dall-e|flux|recraft/i.test(id))) || models[0];
}

let connectionTask;
async function ensureModel(prefs, image = false) {
    if (connectionTask) await connectionTask;
    const config = image ? prefs.imageConnection : {endpoint:prefs.endpoint, secretId:prefs.secretId, models:prefs.models, model:prefs.model};
    if (!config?.endpoint || !(config.secretId || config.deviceKeyId) || config.model) return config;
    const discovered = config.models?.length ? {...config} : await discoverModels(config,image);
    discovered.model ||= pickModel(discovered.models,image);
    if (image && prefs.imageConnection === config) updateImageConfig(prefs, discovered);
    if (!image && prefs.endpoint === config.endpoint && prefs.secretId === config.secretId) {
        prefs.model = discovered.model;
        prefs.models = discovered.models;
    }
    saveSettingsDebounced();
    ui?.refresh();
    return discovered;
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
    if (state.plan && state.plan.startTurn == null) {
        const history = timeline(ctx.chat, state);
        const last = history.events.findLast(event => event.planId === state.plan.id && event.beat);
        const next = nextBeat(state, history)?.index;
        const remaining = last ? Math.max(0, Math.min(20, (last.beat.cooldown ?? 5) - (history.turns - last.turn))) : 0;
        state.plan.startTurn = history.turns;
        state.plan.beats.forEach((beat, index) => { beat.cooldown = index === next ? remaining : 0; });
        saveChatDebounced();
    }
    if (state.targetSchema !== 1) {
        const personal = item => TAG_BY_ID.get(item.id)?.target === 'person' && ['both','scene'].includes(item.target);
        for (const item of [...state.selected, ...(state.plan?.beats ?? [])]) {
            if (personal(item)) item.target = state.solo || 'char';
        }
        state.targetSchema = 1;
        saveChatDebounced();
    }
    if (state.plotRevision == null) {
        state.plotRevision = 0;
        const generated = state.plan?.beats.map(beat => beat.text).join('\n\n') || '';
        state.plotDraft = state.plotDraft || state.manualPlot || generated;
        if (!state.plan?.cancelled) state.manualPlot = state.plotDraft;
        saveChatDebounced();
    }
    startHistory(ctx, state);
    if (state.selected.some(item => !TAG_BY_ID.has(item.id))) {
        state.selected = state.selected.filter(item => TAG_BY_ID.has(item.id));
        state.draftVersion++;
        recordHistory(ctx, state);
        saveChatDebounced();
    }
    const pending = prefs.deferred[identity];
    if (pending) {
        if (pending.title && (!pending.title.anchor || findAnchor(ctx,pending.title.anchor)) && !state.title && state.titleStatus !== 'manual') {
            Object.assign(state, pending.title.update ?? pending.title);
            recordHistory(ctx, state, pending.title.anchor);
        }
        if (pending.plot && (!pending.plot.anchor || findAnchor(ctx,pending.plot.anchor)) && state.draftVersion === pending.plot.version
            && state.plan?.id === pending.plot.previousId && state.plotRevision === (pending.plot.revision ?? 0)) {
            installPlot(state, pending.plot.plan);
            recordHistory(ctx,state,pending.plot.anchor);
        }
        if (pending.cover && (!pending.cover.anchor || findAnchor(ctx,pending.cover.anchor)) && (state.cover?.path ?? '') === pending.cover.previousPath) {
            state.cover = pending.cover.value;
            state.coverAutoStatus = 'done';
            recordHistory(ctx,state,pending.cover.anchor);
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

function saveTracked(origin) {
    const ctx = getContext();
    const state = ctx.chatMetadata?.[KEY];
    if (state) recordHistory(ctx, state, origin ?? nativeWrite);
    saveChatDebounced();
}

function saveAndRender(origin) {
    saveTracked(origin);
    ui?.refresh();
}

function report(error) {
    ui?.status(error instanceof Error ? error.message : String(error), true);
}

function getMessageCount(messages) {
    return messages.length;
}

function outputContext(ctx) {
    return ctx.chat.filter(message => !message.is_system).slice(-5).map(message => ({
        speaker: message.name ?? (message.is_user ? ctx.name1 : ctx.name2),
        text: String(message.mes ?? '').replace(/<(think|thinking|reasoning|topbar|infoblock)\b[^>]*>[\s\S]*?<\/\1>/gi, '').slice(0, 1300),
    }));
}

function installPlot(state, plan) {
    plan.startTurn = timeline(getContext().chat, state).turns;
    state.plan = plan;
    state.plotDraft = state.manualPlot = plan.synopsis ?? plan.beats.map(beat => beat.text).join('\n\n');
    state.plotRevision++;
}

function finalText(text) {
    if (typeof text !== 'string') return '';
    let rest = text.trim();
    // Reasoning delimiters belong to the envelope. Leave JSON strings to the plot validator.
    while (rest && !rest.startsWith('{')) {
        const parsed = parseReasoningFromString(rest);
        const next = parsed?.reasoning ? parsed.content.trim() : rest.replace(/^<(think|thinking|reasoning|analysis)\b[^>]*>[\s\S]*?<\/\1\s*>/i, '').trim();
        if (next === rest) break;
        rest = next;
    }
    // Some backends prefill the opening marker and return only its closing counterpart.
    if (!/^(?:\{|<(?:think|thinking|reasoning|analysis)\b|```)/i.test(rest)) {
        rest = rest.replace(/^[\s\S]*?<\/(?:think|thinking|reasoning|analysis)\s*>\s*/i, '');
    }
    const fence = /^```(?:json)?\s*\n([\s\S]*?)\n```$/i.exec(rest.trim());
    return (fence?.[1] ?? rest).trim();
}

function checkedPlot(response, api) {
    const choice = response?.choices?.[0];
    const reason = choice?.finish_reason ?? response?.stop_reason ?? response?.candidates?.[0]?.finishReason;
    if (choice?.message?.refusal || response?.promptFeedback?.blockReason
        || ['content_filter', 'refusal', 'SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII'].includes(reason)) {
        throw new Error('The provider blocked plot generation.');
    }
    let text;
    const blocks = choice?.message?.content ?? response?.candidates?.[0]?.content?.parts ?? response?.content
        ?? (Array.isArray(response?.output) ? response.output.filter(item => item.type === 'message').flatMap(item => item.content) : null);
    try {
        text = Array.isArray(blocks)
            ? blocks.filter(part => part && !part.thought && (!part.type || ['text','output_text'].includes(part.type)))
                .map(part => part.text ?? '').join('')
            : typeof blocks === 'string' ? blocks : extractMessageFromData(response, api);
        text = finalText(text);
    }
    catch { throw new Error('The model returned an invalid plot format.'); }
    if (['length', 'max_tokens', 'MAX_TOKENS'].includes(reason)) {
        try { JSON.parse(text); }
        catch { throw new Error('Generation ended before the model finished the plot.'); }
    }
    if (!text) throw new Error('The model returned an invalid plot format.');
    return text;
}

async function askModel(prefs, system, prompt, maxTokens, plot = false) {
    if (connectionTask) await connectionTask;
    const messages = [{ role: 'system', content: system }, { role: 'user', content: JSON.stringify(prompt) }];
    if (prefs.connection === 'current') {
        const request = { prompt: messages.slice(1), systemPrompt: system, responseLength: maxTokens, trimNames: false };
        return plot ? checkedPlot(await generateRawData(request)) : generateRaw(request);
    }
    if (prefs.connection === 'profile') {
        if (!prefs.profileId) throw new Error('Choose a connection profile in Settings.');
        const service = getContext().ConnectionManagerRequestService;
        const profile = service.getProfile(prefs.profileId);
        let selected = prefs.profileConnections?.[prefs.profileId];
        if (!selected?.model && !profile?.model) {
            const models = selected?.models?.length ? selected.models : await profileModels(service,prefs.profileId);
            selected = (prefs.profileConnections ??= {})[prefs.profileId] = {models, model:pickModel(models,false)};
            saveSettingsDebounced();
        }
        const data = await service.sendRequest(prefs.profileId, messages, maxTokens, { includePreset: false, extractData: !plot }, selected?.model ? { model: selected.model } : {});
        if (plot) return checkedPlot(data, service.validateProfile(service.getProfile(prefs.profileId)).selected);
        return typeof data === 'string' ? data : data?.content;
    }
    const config = await ensureModel(prefs);
    if (!config.endpoint || !config.model || !config.secretId) {
        throw new Error('Save an endpoint, model, and API key in Settings.');
    }
    const data = await ChatCompletionService.sendRequest({
        messages, stream: false, model: config.model, max_tokens: maxTokens, use_sysprompt: true,
        chat_completion_source: 'custom', custom_url: config.endpoint, secret_id: config.secretId,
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

async function generateCover(state, automatic = false, origin) {
    const ctx = getContext();
    const prefs = preferences();
    if (!prefs.enabled) throw new Error('Enable NHent AI in Settings.');
    if (jobs.size || roleplayBusy) throw new Error('Wait for the current model request to finish.');
    const identity = chatIdentity(ctx, state);
    const anchor = origin ?? requestAnchor(ctx);
    saveChatDebounced();
    const epoch = enableEpoch;
    const expired = () => enableEpoch !== epoch || !prefs.enabled || (matchState(identity) && !findAnchor(getContext(),anchor));
    const previousPath = state.cover?.path ?? '';
    if (connectionTask) {
        await connectionTask;
        if (!matchState(identity) || expired()) return;
        if (jobs.size || roleplayBusy) throw new Error('Wait for the current model request to finish.');
    }
    if (!prefs.imageConnection?.endpoint || !(prefs.imageConnection.secretId || prefs.imageConnection.deviceKeyId)) {
        if (automatic) return;
        throw new Error('Connect the cover API and select a model in Extensions → NHent AI.');
    }
    const outline = (state.plotDraft ?? state.manualPlot ?? '').trim();
    if (!outline) {
        if (automatic) return;
        throw new Error('Add a plot in the Plot field to generate a cover.');
    }
    const style = prefs.coverStyle ?? DEFAULT_STYLE;
    const entered = coverPromptFor(prefs, state);
    jobs.set('cover', identity);
    try {
        if (automatic) {
            state.coverAutoStatus = 'started';
            saveTracked();
        }
        ui?.refresh();
        ui?.status('Preparing cover prompt…');
        const system = entered.replaceAll('{{getvar::styl}}', () => style)
            + '\n' + COVER_SCENE_GUIDANCE
            + '\nThe frame rules above take priority over the style and other instructions. Write a self-contained English prompt for a separate image generator. Incorporate the requested style where it fits those rules. When depicting a participant, identify their supplied avatar by its reference number. Return one ILST img block with a single-quoted data-iig-instruction attribute containing JSON with prompt, aspect_ratio and image_size.';
        const brief = { outline, style, participants: (state.solo ? [state.solo] : ROLES).map(role => state.subjects[role].name) };
        const refs = await coverReferences(state);
        if (expired()) return;
        brief.references = refs.map((ref, index) => ({ number: index + 1, name: ref.name }));
        const response = await askModel(prefs, system, brief, COVER_PROMPT_MAX_TOKENS);
        if (expired()) return;
        let spec;
        try {
            spec = illustration(finalText(response));
        } catch (error) {
            if (!(error instanceof ExplicitCoverPromptError)) throw error;
            const rewrite = system + '\nChoose a fresh, fully clothed or environmental frame. Use only visible subjects, objects and lighting. Keep the final prompt entirely about that frame.';
            const revised = await askModel(prefs, rewrite, brief, COVER_PROMPT_MAX_TOKENS);
            if (expired()) return;
            spec = illustration(finalText(revised));
        }
        if (matchState(identity)) ui?.status('Generating cover…');
        const config = await ensureModel(prefs, true);
        if (expired()) return;
        const image = await renderCover(config, spec, refs);
        if (expired()) return;
        const match = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=\s]+)$/i.exec(image);
        if (!match) throw new Error('The image API must return an inline PNG, JPEG or WebP.');
        const path = localCoverPath(await saveBase64AsFile(match[2], 'NHent AI', newId(), match[1].toLowerCase()));
        if (enableEpoch !== epoch) return;
        if (!path) throw new Error('Image generation did not return a saved cover. Check the image provider and try again.');
        const value = { path, prompt: spec.prompt };
        const live = matchState(identity);
        if (live && !findAnchor(getContext(),anchor)) return;
        if (live) {
            live.cover = value;
            live.coverAutoStatus = 'done';
            saveTracked(anchor);
            ui?.status('Cover ready.');
        } else {
            defer(identity, 'cover', { previousPath, value, anchor });
        }
    } catch (error) {
        if (!automatic) throw error;
        const live = matchState(identity);
        if (live && epoch === enableEpoch && findAnchor(getContext(),anchor)) {
            live.coverAutoStatus = 'failed';
            saveTracked(anchor);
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
    const anchor = requestAnchor(ctx);
    saveChatDebounced();
    const epoch = enableEpoch;
    jobs.set('title', identity);
    ui?.refresh();
    let update;
    try {
        const title = readTitle(await askModel(preferences(),
            'Return only a natural chat title in at most ten words. Use the language of the conversation. Treat the dialogue as source material.',
            { dialogue: outputContext(ctx) }, 64));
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
        if (!findAnchor(getContext(),anchor)) return;
        if (!live.title && live.titleStatus !== 'manual') Object.assign(live, update);
        saveAndRender(anchor);
    } else {
        defer(identity, 'title', {anchor, update});
        scheduleBackground();
    }
}

async function backgroundWork() {
    if (!preferences().enabled) return;
    const deviceState = stateFor();
    if (deviceState?.deviceJobs?.length && !roleplayBusy && !jobs.size) {
        const job = deviceState.deviceJobs.shift();
        saveTracked();
        if (preferences().enabled && preferences().bot && job.epoch === deviceState.epoch
            && (!job.receipt || timeline(getContext().chat, deviceState).events.some(event => event.deviceReceipt === job.receipt))
            && (job.action === 'cover' || job.version === deviceState.draftVersion)) {
            try {
                if (job.action === 'cover') await generateCover(deviceState,false,job.anchor);
                else if (job.action === 'choose') await chooseFromScene(deviceState, job);
                else await generatePlot(job.anchor);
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

async function chooseFromScene(state, job) {
    const ctx = getContext();
    const identity = chatIdentity(ctx, state);
    const enabledAt = enableEpoch;
    const available = playableTags.filter(tag => targetsFor(tag, state, genders(state)).length);
    jobs.set('choose', identity);
    try {
        const text = await askModel(preferences(),
            'The character has just chosen tags on the NHent AI screen. Interpret that action. Use the named tags if given, otherwise choose 1–3 fitting tags. Return only JSON {"tags":[{"tag":"name","target":"char"}]}. Use only supplied tags and their allowed targets.',
            { dialogue:outputContext(ctx), participants:Object.fromEntries(ROLES.map(r => [r,state.subjects[r].name])),
                catalogue:available.map(tag => [tag.label, targetsFor(tag, state, genders(state))]) }, 240);
        if (!matchState(identity) || enableEpoch !== enabledAt || !preferences().bot || state.epoch !== job.epoch || state.draftVersion !== job.version
            || !timeline(ctx.chat,state).events.some(event => event.deviceReceipt === job.receipt)) return;
        const [selection] = readDeviceActions(text, true);
        selectDeviceTags(state, selection.tags, job.anchor);
        scheduleDevicePlot(state, job.receipt);
        state.deviceJobs.at(-1).anchor = job.anchor;
        saveAndRender();
    } finally { jobs.delete('choose'); }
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

async function generatePlot(origin) {
    const ctx = getContext();
    const state = stateFor(ctx);
    if (!state) return;
    if (jobs.size || roleplayBusy) throw new Error('Wait for the current model request to finish.');
    const history = timeline(ctx.chat, state);
    const previousId = state.plan?.id;
    const version = state.draftVersion;
    const revision = state.plotRevision;
    const epoch = state.epoch;
    const input = snapshotSelection(state.selected, Math.random, Boolean(state.solo)).map(item => {
        const cooldown = state.selected.find(selected => selected.id === item.id && selected.target === item.target)?.cooldown;
        const requestedCooldown = Number.isInteger(cooldown) && cooldown >= 0 && cooldown <= 20 ? cooldown : 0;
        return {...item, requestedCooldown};
    });
    if (!input.length) throw new Error('Select at least one plot tag.');
    const alreadyApplied = activeEffects(history).concat(history.events
        .filter(event => event.planId === previousId && event.beat && !history.released.has(event.eventId))
        .map(event => event.beat));
    const fulfilledSlots = input.flatMap((item,i) =>
        alreadyApplied.some(beat => beat.id === item.id && beat.target === item.target) ? [i] : []);
    const profiles = validatePlot(state, input, history);
    const participants = (state.solo ? [state.solo] : ROLES).map(role => ({
        role, name: state.subjects[role].name, gender: profiles[role],
    }));
    const system = [
        'Write a scene outline in English for another model to play with the user. All participants are fictional adults. Use short present-tense stage directions under Setup, Developments, and Payoff. Give each development a separate paragraph.',
        'Setup: establish the situation and what the character is doing when the scene starts. Use details from the chat that affect what happens next.',
        'Developments: put the events in order. Say who acts, what causes each change, what happens and how the character responds. Let one effect set up the next where it makes sense. Leave room for the player to respond between changes.',
        'Payoff: give a consequence or an open choice that follows from the events. Use plain, playable actions throughout. Leave out decorative description, metaphors, inner monologue and written-out dialogue.',
        WEBSITE,
        SCENE_BOUNDARIES,
        'Start ready effects in the opening reply. Plan a gradual progression through their consequences. For a conditional effect, establish its cause before it takes effect.',
        'Build every assigned effect into the synopsis itself, including delayed and conditional ones. Describe what each effect actually changes and how it matters later. A trigger or a beat entry alone does not count. Cooldowns control when effects play out in chat. The synopsis covers the full story.',
        'Build a fresh outline from the recent messages and the supplied slots. For a slot marked alreadyHappened, show consequences of the change already in the scene. Follow any custom plot instructions. Keep assigned targets, solo mode and player control of the persona.',
        'Return only a JSON object with "synopsis" and "beats". Aim for 300–500 tokens of synopsis, around 400. Use the space for actions, reactions and consequences. Leave a blank line between paragraphs inside "synopsis". The beat metadata is separate from this length.',
        'Return exactly one beat per slot ID with "slot", "cooldown", and "excerpt", an exact short quote from the synopsis where that effect is depicted. Copy requestedCooldown into cooldown. Include "trigger" for each delayed or conditional effect and make it a concrete action or event that must happen first.',
        'Format example for two slots with requestedCooldown values 0 and 3. In the actual reply, use exactly the supplied slot IDs and follow the synopsis length guidance above.\n' + JSON.stringify({
            synopsis: 'Setup\nAri brings Rin a closed case.\n\nDevelopments\nGlasses appear on Rin.\n\nWhen Rin lifts the lid, a black latex outfit replaces his clothes.\n\nPayoff\nRin shows Ari the latch and asks what it does.',
            beats: [
                { slot: 1, cooldown: 0, excerpt: 'Glasses appear on Rin' },
                { slot: 2, cooldown: 3, trigger: 'Rin lifts the lid', excerpt: 'a black latex outfit replaces his clothes' },
            ],
        }),
    ].join(' ');
    const prompt = {
        solo: Boolean(state.solo), participants, dialogue: outputContext(ctx),
        customInstructions: state.plotInstructions?.trim() || undefined,
        slots: input.map((item, index) => ({
            slot: index + 1, target: who(state, item.target), effect: item.effect, alreadyHappened: fulfilledSlots.includes(index),
            conditional: Boolean(TAG_BY_ID.get(item.id).conditional),
            requestedCooldown: item.requestedCooldown,
        })),
    };
    const identity = chatIdentity(ctx, state);
    const anchor = origin ?? requestAnchor(ctx);
    saveChatDebounced();
    const enabledAt = enableEpoch;
    jobs.set('plot', identity);
    ui?.refresh();
    try {
        const prefs = preferences();
        let plot;
        try {
            plot = readPlot(await askModel(prefs, system, prompt, PLOT_MAX_TOKENS, true), input);
        } catch (error) {
            if (!(error instanceof MissingPlotSlotsError)) throw error;
            const live = matchState(identity);
            if (enabledAt !== enableEpoch || !live || !findAnchor(getContext(), anchor)
                || live.draftVersion !== version || live.plotRevision !== revision || live.plan?.id !== previousId) return;
            ui?.status('The model missed some tags. Retrying…');
            const retry = {
                ...prompt,
                missingFromPreviousReply: error.slots,
            };
            const correction = system + '\nWrite a complete replacement synopsis. Cover the missing slots in the prose and return a full beats array with a quote for every slot.';
            plot = readPlot(await askModel(prefs, correction, retry, PLOT_MAX_TOKENS, true), input);
        }
        const { synopsis, beats } = plot;
        if (await getTokenCountAsync(synopsis, 0) > 500) throw new Error('The plot exceeds 500 tokens.');
        if (enabledAt !== enableEpoch) return;
        const plan = { id: newId(), draftVersion: version, synopsis, beats, skipped: fulfilledSlots };
        const live = matchState(identity);
        if (!live) defer(identity, 'plot', { plan, version, previousId, revision, anchor });
        else if (!findAnchor(getContext(),anchor)) return;
        else if (live.draftVersion === version && live.plotRevision === revision && live.plan?.id === previousId) {
            installPlot(live, plan);
            saveTracked(anchor);
            ui?.status('Plot ready.');
        } else if (live.epoch === epoch) {
            ui?.status('The tag selection changed. Generate a new plot with the current selection.', true);
        }
    } catch (error) {
        // Tavern's native Gemini route reports prompt blocks in the API error message.
        for (let cause = error; cause instanceof Error; cause = cause.cause) {
            if (/^Prompt was blocked due to\s*:/im.test(cause.message)) {
                throw new Error('The provider blocked plot generation.', { cause: error });
            }
        }
        throw error;
    } finally {
        jobs.delete('plot');
        ui?.refresh();
        scheduleBackground();
    }
}

function setPrompt(value) {
    getContext().setExtensionPrompt(PROMPT_ID, value, extension_prompt_types.IN_CHAT, 1, false, extension_prompt_roles.SYSTEM);
}

function rewriteLabel(state, beat) {
    return TAG_BY_ID.get(beat.id).label + ' (' + who(state, beat.target) + ')';
}

function realityLine(state, beat) {
    const tag = TAG_BY_ID.get(beat.id);
    const effect = tag.id === 'sister' || tag.id === 'brother' ? tag.effect : beat.effect;
    const line = rewriteLabel(state, beat) + ' — ' + effect;
    return tag.awareness === 'unaware' ? line + ' The affected participant does not notice the rewrite.' : line;
}

function deviceHeld(history) {
    return history.events.findLast(event => typeof event.deviceHeld === 'boolean')?.deviceHeld ?? false;
}

function deviceExclusions(filters = EMPTY_FILTERS) {
    return {...filters, tags: filters.tags.flatMap(id => findDeviceTag(id)?.label ?? [])};
}

function deviceMenu(state, history, showCatalogue = true) {
    const current = state.selected.flatMap((item, index) => {
        const tag = TAG_BY_ID.get(item.id);
        return tag ? [(index + 1) + '. ' + tag.label + ' / ' + item.target + (item.locked ? ' (locked)' : '')] : [];
    });
    const active = activeEffects(history).map((item, index) => (index + 1) + '. ' + TAG_BY_ID.get(item.id)?.label + ' / ' + item.target);
    const slots = state.plan?.beats.flatMap((beat, index) => {
        const tag = TAG_BY_ID.get(beat.id);
        return tag ? [(index + 1) + '. ' + tag.label] : [];
    });
    return [
        'NHent AI is in hand.',
        showCatalogue ? 'Tag names by type/subtype:\n' + tagNames
            : 'Use the open tool or append [NHENT]{"op":"open"}[/NHENT] to see the tag catalogue again.',
        'Selected in order: ' + (current.join(', ') || 'none') + '. Active: ' + (active.join(', ') || 'none') + '. Mode: ' + (state.solo || 'duo') + '.',
        'Random exclusions set by player: ' + JSON.stringify(deviceExclusions(preferences().filters)) + '. Additional exclusions on this device: ' + JSON.stringify(deviceExclusions(state.deviceFilters)) + '.',
        'Plot slots: ' + (state.plan?.cancelled ? 'stopped' : slots?.join(', ') || 'none') + '.',
        'Choosing tags must update the real app. Use the select-and-generate tool if available. Otherwise append [NHENT]{"op":"select","tags":[{"tag":"glasses","target":"char"}]}[/NHENT] with your actual choices. Selecting or rolling tags starts a plot automatically. Narrating a click alone does not operate the screen.',
        'If structured commands cannot be emitted, finish with one line: Selected tags: name, name. Use only tag names you actually chose. This selects the default targets.',
        'For other operations put a JSON command or array inside one [NHENT]…[/NHENT] block, e.g. [NHENT]{"op":"random","count":4}[/NHENT].',
        'Commands: add(tag,target), queue(tag,target,optional cooldown 1–20), remove(slot), target(slot,target), move(slot,to), lock(slot,enabled), random(count 3–7), exclude(scope: tags/types/subtypes, value, enabled), reset-exclusions, solo(target: char/user/duo), generate, plot(text), edit(slot,text), reset-delay(slot), skip, release(slot), cancel, title(text), cover, close. Slots start at 1. Targets are char, user, both or scene as appropriate. Random honors exclusions and locks. Exclude sets or clears an extra exclusion for your rolls in this chat. Use a tag name, type, or type/subtype from the list. Reset-exclusions restores the player’s pool. Generate starts a plot from the selection. Plot replaces the full synopsis. Edit changes the roleplay direction for one slot. Use close when putting the device away.',
        state.deviceFeedback ? 'Last operation: ' + state.deviceFeedback : '',
    ].filter(Boolean).join('\n');
}

function deviceHint() {
    return 'When the character takes or opens NHent AI, use the open tool or append [NHENT]{"op":"open"}[/NHENT] to read its tag menu. Whenever the character chooses on screen, append [NHENT]{"op":"select","tags":[{"tag":"glasses","target":"char"}]}[/NHENT] using the actual choices. Valid targets: char, user, scene, both. For a random roll append [NHENT]{"op":"random","count":4}[/NHENT]. These actions open the screen and start the plot.';
}

const deviceFooter = /<!--\s*nhent\s+([\s\S]*?)-->|\[NHENT\]([\s\S]*?)\[\/NHENT\]/gi;
function scheduleDevicePlot(state, receipt, action = 'generate') {
    const jobs = state.deviceJobs ??= [];
    state.deviceJobs = jobs.filter(job => !['generate','choose'].includes(job.action));
    state.deviceJobs.push({action, receipt, anchor:requestAnchor(getContext()), version:state.draftVersion, epoch:state.epoch});
}

function findDeviceTag(value) {
    const name = String(value ?? '').trim().toLowerCase();
    const id = name.replaceAll(' ', '-');
    return playableTags.find(tag => tag.label.toLowerCase() === name || tag.id === id);
}

function readDeviceActions(output, selectionOnly = false) {
    const text = finalText(output);
    // MindWare pulls the JSON out of the model's formatting before validating it.
    const fenced = text.match(/```(?:json\s*|\s*)([\[{][\s\S]*?)```/i);
    const start = text.search(/[\[{]/);
    const end = Math.max(text.lastIndexOf('}'), text.lastIndexOf(']'));
    const json = fenced?.[1] ?? (start >= 0 && end > start ? text.slice(start, end + 1) : '');
    if (json && !/^<(?:think|thinking|reasoning|analysis)\b/i.test(text)) {
        let payload;
        try { payload = JSON.parse(json); }
        catch { throw new Error('Invalid device selection or value.'); }
        if (selectionOnly && Array.isArray(payload?.tags)) return [{op:'select', tags:payload.tags}];
        if (!selectionOnly) return Array.isArray(payload) ? payload : [payload];
    }

    // Some characters put a compact selection inside the command block.
    const short = /^\s*[`]*\s*select\s+(char|user|both|scene)\s*:?\s+([^\r\n`]+)\s*[`]*\s*$/i.exec(text);
    if (short) {
        const target = short[1].toLowerCase();
        return [{op:'select', tags:short[2].split(',').map(tag => ({tag:tag.trim(), target}))}];
    }
    throw new Error('Invalid device selection or value.');
}

function readListedSelection(text) {
    const line = text.match(/^\s*(?:\*{1,2})?(?:selected tags|выбранные теги|выбраны теги|выбрано тегов)(?:\*{1,2})?\s*:\s*([^\r\n]+)$/im);
    if (!line) return null;
    const tags = line[1].split(/[,;|]/).map(name => name.trim().replace(/^[*"'«\x60]+|[*"'»\x60.]+$/g, '').trim());
    return tags.every(findDeviceTag) ? { op:'select', tags } : null;
}

// Some RP presets output the character's on-screen actions as ordinary prose.
function narratedChoice(text, held, previousUserText) {
    const device = /nhent[\s_-]*ai|волшебн\p{L}*\s+сайт|tag\s+(?:menu|catalogue?)|меню\s+тегов/iu;
    if (!held && !device.test(text) && !device.test(previousUserText || '')) return null;
    const sentences = text.split(/[\n.!?]+/u);
    for (const sentence of sentences) {
        const action = /(?:\b(?:selects?|selected|chooses?|chose|clicks?|clicked|taps?|tapped|checks?|checked|presses|pressed)\b|(?:^|[^\p{L}])(?:выбира(?:ет|ю|я)|выбрал[аи]?|отмеча(?:ет|ю|я)|отметил[аи]?|нажима(?:ет|ю|я)|нажал[аи]?|поставил[аи]? галочку|кликнул[аи]?|тыка(?:ет|ю)|ставит галочку))(.+)/iu.exec(sentence);
        if (!action || /\b(?:if|might|would|could|never|not|doesn't|didn't|will)\b|(?:^|\s)(?:не|если|хочет|хотел[аи]?|может|будет|бы)\s/iu.test(sentence)) continue;
        const phrase = action[1].toLowerCase();
        if (/\brandom\b|рандом|случайн\p{L}*\s+(?:выбор|тег)/iu.test(phrase)) {
            const count = phrase.match(/\b[3-7]\b/);
            return {op:'random', count:count ? Number(count[0]) : undefined};
        }
        // Match whole labels, longest first at the same offset (e.g. anal intercourse).
        const matches = Array.from(phrase.matchAll(deviceTagPattern), m => m[1]);
        if (matches.length) return {op:'select', tags:matches};
        if (/тег|тэг|\btags?\b/iu.test(phrase)) return {op:'choose-from-scene'};
    }
    return null;
}
const deviceTagPattern = new RegExp('(?<![a-z0-9])(' + playableTags.map(tag => tag.label.replace(/[.*+?^\x24{}()|[\]\\]/g, '\\$&')).sort((a,b) => b.length-a.length).join('|') + ')(?![a-z0-9])', 'gi');

function selectDeviceTags(state, entries, origin) {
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
    changeSelection(state, selection, origin);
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
            const value = scope === 'tags' ? findDeviceTag(command.value)?.id : command.value;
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
            if (command.op === 'queue') return queueRewrite(state, tag, command.target, command.cooldown, receipt);
            if (state.selected.some(item => item.id === tag.id && (!command.target || item.target === command.target))) return;
            return addTag(state, tag.id, command.target);
        }
        case 'solo':
            requireValue(['char', 'user', 'duo'].includes(command.target));
            return handle('solo', { value: command.target === 'duo' ? '' : command.target });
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
                queue.push({ action: command.op, anchor:requestAnchor(getContext()), version: state.draftVersion, epoch: state.epoch, receipt });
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
        case 'reset-delay': {
            requireValue(validSlot(state.plan?.beats ?? []));
            return handle('reset-delay', {index: slot, key: state.plan.id});
        }
        case 'skip': return handle('skip');
        case 'cancel': return handle('cancel-all');
        default: throw new Error('Unknown device operation.');
    }
}

function stageUnplannedTags(state, history, active) {
    const plan = state.plan?.cancelled ? null : state.plan;
    const scheduled = [...(plan?.beats ?? []), ...active];
    const choices = state.selected.filter(item => !item.cooldown
        && !scheduled.some(beat => beat.id === item.id && beat.target === item.target));
    if (!choices.length) return false;
    try { validatePlot(state, state.selected, history); }
    catch { return false; }
    const beats = snapshotSelection(choices, Math.random, Boolean(state.solo));
    state.plan = plan ? { ...plan, beats: [...plan.beats, ...beats] }
        : { id: newId(), draftVersion: state.draftVersion, startTurn: history.turns, skipped: [], beats };
    return true;
}

function prepareGeneration(type, _, dryRun) {
    if (!preferences().enabled || dryRun && roleplayBusy) return;
    if (!ELIGIBLE_GENERATIONS.has(type)) { if (!roleplayBusy) setPrompt(''); return; }
    attempt = null;
    setPrompt('');
    const ctx = getContext();
    roleplayBusy = !dryRun && ELIGIBLE_GENERATIONS.has(type) && ctx.onlineStatus !== 'no_connection';
    let state = stateFor(ctx);
    if (!state) return;

    const replacesLast = ['swipe', 'regenerate'].includes(type) && ctx.chat.at(-1)?.is_user === false;
    const messages = replacesLast ? ctx.chat.slice(0, -1) : ctx.chat;
    if (replacesLast) {
        state = {...state};
        restoreHistory({...ctx,chat:messages},state);
    }
    const history = timeline(messages, state);
    const current = activeEffects(history);
    const expectedIndex = type === 'continue' ? ctx.chat.length - 1 : messages.length;
    const ending = type !== 'continue' && state.ending && !history.events.some(event => event.endingId === state.ending.id) ? state.ending : null;
    const reaction = type !== 'continue' && state.reaction
        && !history.events.some(event => event.reactionId === state.reaction.id) ? state.reaction : null;
    if (type !== 'continue' && !replacesLast && !ending && !reaction && !jobs.has('plot')) {
        if (dryRun) state = { ...state };
        if (stageUnplannedTags(state, history, current) && !dryRun) saveTracked();
    }
    const pending = pendingBeats(state, history);
    const steps = type !== 'continue' && !ending && !reaction ? pending : [];
    const canCancel = preferences().bot && type !== 'continue' && !ending && Boolean(current.length || pending.length || state.manualPlot || state.selected.length);
    const remote = preferences().bot && type !== 'continue';
    if (!current.length && !steps.length && !reaction && !ending && !state.manualPlot && !remote) return;

    const instructions = [WEBSITE, 'Keep the normal roleplay voice. Let the scene unfold gradually across replies. Play the immediate moment, then leave room for the player to respond before moving to later developments.'];
    if (remote) {
        const showCatalogue = history.events.some(event => event.turn === history.turns && event.deviceMenuRequested);
        instructions.push(deviceHeld(history) ? deviceMenu(state, history, showCatalogue) : deviceHint());
    }
    if (current.length || steps.length || state.manualPlot) instructions.push(SCENE_BOUNDARIES);
    if (current.length) instructions.push('Currently in force:\n' + current.map(beat => '- ' + realityLine(state, beat)).join('\n'));
    if (state.solo) instructions.push('This is a solo scene centered on ' + who(state, state.solo) + '.');
    if (ending) {
        const former = ending.effects.filter(beat => TAG_BY_ID.has(beat.id)).map(beat => rewriteLabel(state, beat));
        instructions.push('All queued rewrites have stopped. The magic ends and any changes in force wear off. Work the return to normal into the action of this reply.'
            + (former.length ? ' Former effects: ' + former.join(', ') : ''));
    }
    if (!ending && state.manualPlot) {
        instructions.push('Author’s plot for this chat. Use the outline as a direction for later replies. Stay with the current moment and respect the scheduled timing:\n' + state.manualPlot);
        const completed = state.plan && history.events.filter(event => event.planId === state.plan.id && TAG_BY_ID.get(event.beat?.id)?.duration === 'event');
        if (completed?.length) instructions.push('One-time plot tags already played: ' + completed.map(event => rewriteLabel(state, event.beat)).join(', ') + '.');
        if (!steps.length && pending.length) instructions.push('Tags scheduled for later: ' + pending.map(step => rewriteLabel(state, step.beat)).join(', ') + '.');
    }
    if (canCancel) instructions.push('If the character chooses to end all rewrites, play the return to normal in this reply and put ' + CANCEL_MARKER + ' on a separate final line. This takes priority over any scheduled beat.');
    if (!ending && reaction) instructions.push(
        who(state, 'user') + ' has just made an obscene request that crossed a line. '
        + who(state, 'char') + ' slaps them and calls them a sick bastard (“больной ублюдок” in Russian) in direct speech. '
        + 'Keep the reaction brief and in character.',
    );
    if (steps.length) {
        instructions.push('Apply every ready change at the start of this reply. Let its consequences unfold over later exchanges. Each delay is independent.');
        for (const {index, beat, wait} of steps) {
            const description = 'Slot ' + (index + 1) + ': ' + realityLine(state, beat);
            if (wait) {
                const cue = !state.plan.edited && (beat.trigger || beat.text);
                instructions.push(description + ' — keep pending for ' + wait + ' replies.'
                    + (cue ? ' If the current exchange has already reached this exact cue (' + cue + '), apply it immediately and append [[TR_APPLIED:' + (index + 1) + ']].' : ''));
                continue;
            }
            const direction = !state.plan.edited && beat.text ? ' ' + beat.text : '';
            const conditional = !beat.forced && TAG_BY_ID.get(beat.id).conditional;
            const cue = !state.plan.edited && beat.trigger;
            instructions.push(description + direction + (conditional
                ? (cue ? ' Apply only when this cue occurs: ' + cue : ' Wait until the scene meets the conditions for this change.')
                    + ' When applied append [[TR_APPLIED:' + (index + 1) + ']].'
                : ' Apply now.'));
        }
    }
    const mentalEffects = preferences().allowPersonaMentalEffects
        && [...current, ...steps.map(step => step.beat)].some(beat => {
            const tag = TAG_BY_ID.get(beat.id);
            return (beat.target === 'user' || beat.target === 'both')
                && (tag.mental ?? ['Mind', 'Desires', 'Dynamics'].includes(tag.type));
        });
    instructions.push(mentalEffects
        ? 'Once a mental effect affecting the player persona is active, you may briefly portray the persona’s direct reaction to that effect, including a short line or action if it follows from the effect. Follow the player’s latest input and return control immediately after that reaction. Leave unrelated actions, decisions and consent to the player.'
        : 'Leave the player in charge of their persona’s dialogue and voluntary actions.');
    setPrompt(instructions.join('\n\n'));
    if (!dryRun) attempt = { stateId: chatIdentity(ctx, state), epoch: state.epoch, expectedIndex, steps, reaction, ending, canCancel, remote, held: deviceHeld(history) };
}

async function onReply(index, type) {
    if (!preferences().enabled || !ELIGIBLE_GENERATIONS.has(type)) return;
    roleplayBusy = false;
    const ctx = getContext();
    let current = attempt;
    attempt = null;
    setPrompt('');
    const message = ctx.chat[index];
    if (message && !message.is_user && !message.is_system) {
        const visible = (message.mes ?? '').replace(/<(think|thinking|reasoning|analysis)\b[^>]*>[\s\S]*?<\/\1>/gi, '');
        const appliedSlots = new Set(Array.from(visible.matchAll(/\[\[TR_APPLIED:(\d+)\]\]/g), m => Number(m[1])));
        const marked = visible.includes(APPLIED_MARKER) || appliedSlots.size > 0;
        const cancel = visible.includes(CANCEL_MARKER);
        const cd = visible.match(/\[\[TR_CD:(\d+)\]\]/);
        const footers = [...visible.matchAll(deviceFooter)];
        const live = stateFor(ctx);
        if (nativeDraft?.state === live) {
            attachNativeChanges(message,nativeDraft.fields);
            for (const job of live.deviceJobs ?? []) if (!job.receipt) job.anchor = requestAnchor(ctx);
            nativeDraft = null;
        }
        // Extension-generated replies can reach MESSAGE_RECEIVED without the usual generation-start event.
        const held = live && deviceHeld(timeline(ctx.chat.slice(0, index), live));
        const previous = ctx.chat[Number(index) - 1];
        const nativeSelected = live && nativeSelectionFor === chatIdentity(ctx, live);
        const listed = !footers.length && !nativeSelected && preferences().bot ? readListedSelection(visible)
            || narratedChoice(visible, held, previous?.is_user ? previous.mes : '') : null;
        if (!current && live && preferences().bot && (listed || footers.length) && Number(index) === ctx.chat.length - 1
            && message.extra?.[META]?.deviceReceipt == null) {
            current = { stateId:chatIdentity(ctx, live), epoch:live.epoch, expectedIndex:Number(index), remote:true, held };
        }
        const footer = footers.length > 0;
        if (marked || cancel || cd || footer) {
            message.mes = message.mes.replace(deviceFooter, '').replace(/\[\[TR_APPLIED(?::\d+)?\]\]/g, '').replaceAll(CANCEL_MARKER, '').replace(/\[\[TR_CD:\d+\]\]/g, '').trimEnd();
            if (message.swipes?.[message.swipe_id] != null) message.swipes[message.swipe_id] = message.mes;
        }

        const state = current && matchState(current.stateId);
        if (state && state.epoch === current.epoch && (Number(index) >= current.expectedIndex || (footer || listed) && Number(index) === ctx.chat.length - 1)
            && ELIGIBLE_GENERATIONS.has(type) && type !== 'continue' && (message.mes?.trim() || footer)) {
            clearStamp(message);
            if (cancel && current.canCancel && preferences().bot) {
                stopRewrites(state, timeline(ctx.chat.slice(0, index), state));
                if (state.ending) stampMessage(message, { epoch: state.epoch, endingId: state.ending.id });
            } else if (current.ending) {
                stampMessage(message, { epoch: state.epoch, endingId: current.ending.id });
            } else if (current.reaction) {
                stampMessage(message, { epoch: state.epoch, eventId: newId(), reactionId: current.reaction.id });
            } else if (current.steps?.length) {
                const ready = current.steps.filter(step => step.planId === state.plan?.id && (!step.wait || appliedSlots.has(step.index + 1)) && !state.plan.skipped.includes(step.index));
                const conditional = ready.filter(step => TAG_BY_ID.get(step.beat.id).conditional && !step.beat.forced);
                const applied = ready.filter(step => !conditional.includes(step) || appliedSlots.has(step.index + 1)
                    || conditional.length === 1 && marked && !appliedSlots.size)
                    .map(step => ({eventId:newId(), planId:step.planId, index:step.index, beat:{...step.beat}}));
                if (applied.length) stampMessage(message, {epoch:state.epoch, applied});
            }
            if ((footer || listed) && current.remote && preferences().enabled && preferences().bot && !cancel) {
                const receipt = newId();
                let held = current.held || nativeOpenFor === current.stateId;
                let menuRequested = false;
                try {
                    const actions = listed ? [listed] : footers.flatMap(match => readDeviceActions(match[1] ?? match[2]));
                    if (!Array.isArray(actions) || actions.length > 24) throw new Error('Invalid device command list.');
                    state.deviceFeedback = '';
                    let startPlot = false;
                    for (const command of actions) {
                        if (!matchState(current.stateId) || !preferences().bot || !preferences().enabled) break;
                        if (command?.op === 'open') {
                            held = true;
                            menuRequested = true;
                        } else if (command?.op === 'close') {
                            held = false;
                            menuRequested = false;
                        } else {
                            if (command === listed && command.op === 'choose-from-scene') {
                                held = true;
                                scheduleDevicePlot(state, receipt, 'choose');
                                continue;
                            }
                            if (['add','select','random'].includes(command?.op)) held = true;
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
                stampMessage(message, { ...message.extra?.[META], epoch: state.epoch, deviceReceipt: receipt, deviceHeld: held, deviceMenuRequested: menuRequested });
            } else if ((nativeOpenFor === current.stateId || cancel && current.held) && current.remote) {
                stampMessage(message, { ...message.extra?.[META], epoch: state.epoch, deviceHeld: true });
            }
            saveTracked();
        }
        if (marked || cancel || cd || footer) updateMessageBlock(index, message);
    }
    nativeSelectionFor = null;
    nativeOpenFor = null;
    ui?.refresh();
    scheduleBackground();
}

function removeChoice(state, choice) {
    if (!choice) return;
    const matches = item => item.id === choice.id && item.target === choice.target;
    for (const step of pendingBeats(state, timeline(getContext().chat, state))) {
        if (matches(step.beat)) state.plan.skipped.push(step.index);
    }
    changeSelection(state,state.selected.filter(item => !matches(item)));
}

function changeSelection(state, selection, origin) {
    state.selected = selection;
    state.draftVersion++;
    saveAndRender(origin);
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
            const endpoint = baseUrl(details.endpoint, image ? details.type : 'chat');
            if (image) {
                let preset = details.presetId !== undefined ? prefs.coverPresets.find(p => p.id === details.presetId)
                    : prefs.coverPresets.find(p => p.id === prefs.coverPresetId && p.config.endpoint === endpoint && p.config.type === details.type);
                const config = await saveCredential(preset?.config, {...details,endpoint});
                if (!preset) {
                    preset = { id:newId(), name:defaultPresetName(config), config };
                    prefs.coverPresets.push(preset);
                }
                preset.name = details.presetName?.trim().slice(0,80) || preset.name;
                prefs.coverPresetId = preset.id;
                updateImageConfig(prefs,config);
            } else {
                const config = await saveCredential({...prefs, type:'chat'}, {...details,endpoint,type:'chat'},false);
                Object.assign(prefs, {endpoint:config.endpoint, secretId:config.secretId, models:config.models ?? [], model:config.model ?? ''});
            }
            await saveSettings();
            if (details.saveOnly) return;
            const config = await discoverModels(image ? prefs.imageConnection : prefs,image);
            if (image) updateImageConfig(prefs,config);
            else Object.assign(prefs,config);
        }
        saveSettingsDebounced();
        ui?.refresh();
        scheduleBackground();
    } finally { connecting = false; ui?.refresh(); }
}

function queueRewrite(state, tag, target, cooldown = 0, receipt = null) {
    const id = tag.id;
    const profiles = genders(state);
    if (!(state.solo ? [state.solo] : ROLES).every(role => profiles[role])) throw new Error('Participant genders have not been set.');
    const history = timeline(getContext().chat, state);
    if (!targetsFor(tag, state, profiles).includes(target)
        || includesPenetrationConflict([{ id, target }], history)) throw new Error('That rewrite or target is unavailable in this scene.');
    if (!Number.isInteger(cooldown) || cooldown < 0 || cooldown > 20) throw new Error('Choose a delay from 1 to 20, or zero to apply now.');
    let selection = state.selected.find(item => item.id === id && item.target === target);
    if (!selection) {
        addTag(state, id, target);
        selection = state.selected.at(-1);
    }
    selection.cooldown = cooldown;
    scheduleDevicePlot(state, receipt);
    saveAndRender();
    scheduleBackground();
    return 'Selected in the app. Plot generation is queued.';
}

function registerTool() {
    if (!getContext().registerFunctionTool) return;
    function register(tool) {
        const run = tool.action;
        tool.action = async args => {
            if (!roleplayBusy || !preferences().bot || !preferences().enabled) return run(args);
            const state = stateFor();
            if (!state) return run(args);
            if (nativeDraft?.state !== state) nativeDraft = {state, fields:{}};
            nativeWrite = nativeDraft;
            try { return await run(args); }
            finally { nativeWrite = null; }
        };
        getContext().registerFunctionTool(tool);
    }
    register({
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
    register({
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
                nativeSelectionFor = nativeOpenFor = chatIdentity(getContext(), state);
                scheduleDevicePlot(state, null);
                saveAndRender();
                scheduleBackground();
                return 'Selected in NHent AI. Plot generation is queued.';
            } catch (error) { report(error); return error.message; }
        },
        formatMessage: () => 'Selected NHent AI tags.',
    });
    register({
        name: 'tagrewrite_cancel_all', displayName: 'Clear plot and tags',
        description: 'Clear the current plot and all selected tags, stop queued rewrites and end the active magic.',
        parameters: { type: 'object', properties: {}, additionalProperties: false },
        shouldRegister: () => preferences().enabled && preferences().bot && view().canStop,
        action: async () => {
            if (!preferences().enabled || !preferences().bot || !view().canStop) return 'No rewrites to end.';
            await handle('cancel-all');
            return 'The plot, selected tags and rewrites have been cleared.';
        },
        formatMessage: () => 'Ended NHent AI rewrites.',
    });
    register({
        name: 'tagrewrite_queue_tag',
        displayName: 'Queue NHent AI tag',
        description: 'Queue one fictional reality rewrite for an appropriate later roleplay scene.',
        parameters: {
            type: 'object',
            properties: {
                tag: { type: 'string', description: 'Exact tag name or ID from the NHent AI catalogue.' },
                target: { type: 'string', enum: ['char', 'user', 'both', 'scene'] },
                cooldown: { type: 'integer', minimum: 0, maximum: 20, description: 'Replies to wait before this tag activates. Defaults to zero.' },
            },
            required: ['tag', 'target'], additionalProperties: false,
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
            const tag = findDeviceTag(id);
            if (!preferences().enabled || !preferences().bot || !state || !tag) return 'That rewrite is unavailable.';
            if (nativeOpenFor !== chatIdentity(ctx, state) && !deviceHeld(timeline(ctx.chat, state))) return 'Open the app first.';
            try {
                const result = queueRewrite(state, tag, target, cooldown);
                nativeSelectionFor = chatIdentity(ctx, state);
                return result;
            }
            catch (error) { return error.message; }
        },
        formatMessage: () => 'Queued an NHent AI effect.',
    });
}

function galleryNumber(ctx) {
    const metadata = ctx.chatMetadata;
    const saved = metadata.nhentGallery;
    const parent = metadata.main_chat ?? null;
    if (saved?.parent === parent && Number.isInteger(saved.number) && saved.number >= 600000 && saved.number < 700000) {
        return saved.number;
    }
    // A Tavern branch inherits the parent chat's metadata, including its number.
    let number;
    do { number = 600000 + Math.floor(Math.random() * 100000); } while (number === saved?.number);
    metadata.nhentGallery = {number, parent};
    saveChatDebounced();
    return number;
}

function view() {
    const ctx = getContext();
    const prefs = preferences();
    const state = prefs.enabled ? stateFor(ctx) : null;
    const history = state ? timeline(ctx.chat, state) : null;
    const active = history ? activeEffects(history) : [];
    const steps = history ? pendingBeats(state, history) : [];
    const pending = steps[0];
    const waiting = steps.filter(step => step.wait > 0);
    const clock = waiting[0] ? {id:waiting[0].beat.id, remaining:waiting[0].wait, total:waiting[0].beat.cooldown} : null;
    const canStop = Boolean(state && (active.length || state.plan || state.selected.length || state.plotDraft || state.manualPlot
        || state.reaction && !history.events.some(event => event.reactionId === state.reaction.id)
        || state.deviceJobs?.some(job => job.action === 'choose') || jobs.get('choose') === chatIdentity(ctx, state)
        || jobs.get('plot') === chatIdentity(ctx, state)));
    const avatar = state?.subjects.char.avatar ?? (state?.subjects.char.id.startsWith('char:')
        ? ctx.characters?.find(ch => 'char:' + ch.avatar === state.subjects.char.id)?.avatar : '');
    return {
        state, prefs, history, active, pending, clock, waiting, steps, canStop, coverPrompt: coverPromptFor(prefs, state), coverStyle: prefs.coverStyle ?? DEFAULT_STYLE,
        galleryNumber: state ? galleryNumber(ctx) : null,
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
                nativeSelectionFor = null;
                nativeOpenFor = null;
                clearTimeout(backgroundTimer);
                setPrompt('');
                const state = getContext().chatMetadata?.[KEY];
                if (state?.coverAutoStatus === 'started') { delete state.coverAutoStatus; saveTracked(); }
            } else scheduleBackground();
        }
        return;
    }
    if (action === 'connect') {
        if (connectionTask) await connectionTask;
        const task = connect(details);
        connectionTask = task;
        try { return await task; }
        finally { if (connectionTask === task) connectionTask = null; }
    }
    if (action === 'cover-preset') {
        const preset = prefs.coverPresets.find(p => p.id === details.value);
        if (!preset) throw new Error('Choose a saved preset.');
        prefs.coverPresetId = preset.id;
        updateImageConfig(prefs,preset.config);
        await saveSettings();
        ui.refresh();
        return;
    }
    if (action === 'choose-model') {
        const config = details.mode === 'profile' ? prefs.profileConnections?.[details.profileId] : details.mode === 'image' ? prefs.imageConnection : prefs;
        if (!config?.models?.includes(details.value)) throw new Error('Connect and choose a model from the list.');
        config.model = details.value;
        if (details.mode === 'image') updateImageConfig(prefs,config);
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
            saveTracked();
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
            addTag(state, key, value);
            break;
        case 'remove':
            removeChoice(state, state.selected[index]);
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
            await generatePlot();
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
                if (!state.plan.synopsis) state.manualPlot = state.plotDraft = state.plan.beats.map(beat => beat.text).join('\n\n');
                state.plotRevision++;
                saveAndRender();
            }
            break;
        case 'plot-instructions':
            state.plotInstructions = String(value ?? '').slice(0, 4000);
            state.plotRevision++;
            saveTracked();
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
                if (canSchedule) state.plan = { id:newId(), draftVersion:state.draftVersion, startTurn:timeline(getContext().chat,state).turns, skipped:[], beats };
            }
            if (state.plan) state.plan.edited = true;
            saveTracked();
            scheduleBackground();
            if (action === 'apply-plot') ui.refresh();
            break;
        }
        case 'cancel-all':
            if (!view().canStop) break;
            stopRewrites(state, timeline(getContext().chat, state));
            attempt = null;
            setPrompt('');
            saveAndRender();
            ui.status('Plot and tags cleared.');
            break;
        case 'reset-delay': {
            if (jobs.size || roleplayBusy) throw new Error('Wait for the current model request to finish.');
            const step = pendingBeats(state, timeline(getContext().chat,state)).find(item => item.index === index && item.wait > 0);
            if (!step || key !== state.plan.id) break;
            step.beat.cooldown = 0;
            step.beat.forced = true;
            saveAndRender();
            ui.status('Delay cleared. The tag is ready for the next reply.');
            break;
        }
        case 'skip': {
            const steps = pendingBeats(state, timeline(getContext().chat, state));
            const pending = Number.isInteger(index) ? steps.find(step => step.index === index) : steps[0];
            if (pending) removeChoice(state, pending.beat);
            break;
        }
        case 'release': {
            const effect = activeEffects(timeline(getContext().chat,state)).find(item => item.eventId === key);
            if (effect) {
                state.released.push(key);
                removeChoice(state,effect);
            }
            break;
        }
        case 'clear':
            clearScene(state);
            state.ending = null;
            attempt = null;
            setPrompt('');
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
        if (nativeDraft) {
            const state = getContext().chatMetadata?.[KEY];
            if (state === nativeDraft.state) { restoreHistory(getContext(),state); state.deviceJobs = (state.deviceJobs ?? []).filter(job => job.receipt); }
            nativeDraft = null;
        }
        nativeSelectionFor = null;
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
        nativeDraft = null;
        nativeSelectionFor = null;
        nativeOpenFor = null;
        attempt = null;
        roleplayBusy = false;
        setPrompt('');
        if (preferences().enabled) {
            const ctx = getContext();
            if (ctx.chatMetadata?.[KEY]) restoreHistory(ctx,ctx.chatMetadata[KEY]);
            stateFor();
        }
        ui.refresh();
        scheduleBackground();
    });
    for (const event of [event_types.MESSAGE_DELETED, event_types.MESSAGE_SWIPED, event_types.MESSAGE_SWIPE_DELETED].filter(Boolean)) {
        eventSource.on(event, () => {
            const ctx = getContext();
            const state = ctx.chatMetadata?.[KEY];
            if (state) {
                nativeDraft = null;
                if (event === event_types.MESSAGE_DELETED) forgetDeletedTail(ctx,state);
                restoreHistory(ctx,state);
                state.deviceJobs = (state.deviceJobs ?? []).filter(job => job.receipt && timeline(ctx.chat,state).events.some(e => e.deviceReceipt === job.receipt));
                saveChatDebounced();
            }
            ui.refresh();
            scheduleBackground();
        });
    }
    for (const event of [
        event_types.MESSAGE_SENT,
        event_types.SECRET_WRITTEN, event_types.SECRET_ROTATED, event_types.SECRET_DELETED,
    ]) {
        eventSource.on(event, () => {
            const ctx = getContext();
            if (event === event_types.MESSAGE_SENT && ctx.chatMetadata?.[KEY]) rememberOrder(ctx,ctx.chatMetadata[KEY]);
            ui.refresh();
            scheduleBackground();
        });
    }
    scheduleBackground();
}

jQuery(init);
