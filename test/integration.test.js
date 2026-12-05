import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

test('Tavern events and image generation keep reactions, plots, and covers in their chats', async () => {
    const listeners = new Map();
    const requests = [];
    const ctx = {
        chatId: 'test-chat', chatMetadata: {}, extensionSettings: {},
        characterId: 0, characters: [{ name: 'Rin', avatar: 'rin.png' }],
        chat: [{ name: 'Rin', mes: 'The door opens.', send_date: '2026-12-04T00:00:00Z' }],
        name1: 'Ari', name2: 'Rin',
        setExtensionPrompt(_, text) { this.injection = text; },
        tools: {},
        registerFunctionTool(tool) { this.tools[tool.name] = tool; },
    };
    const originalFetch = globalThis.fetch;
    const fixture = {
        ctx, listeners, secrets: {}, events: new Proxy({}, { get: (_, property) => property }),
        async generate(request) {
            requests.push(request);
            return '{"synopsis":"The light catches the new frames. Rin takes the case back to its owner to collect the reward.","beats":[{"slot":2,"trigger":"the clue is discovered","cooldown":6},{"slot":1,"cooldown":0}]}';
        },
        mount(api) { this.panel = api; return { refresh() {}, status() {} }; },
    };
    globalThis.tagRewriteFixture = fixture;
    globalThis.jQuery = init => init();
    const sources = {
        '/scripts/extensions.js': 'const ctx = globalThis.tagRewriteFixture.ctx; export const modules = [], getContext = () => ctx;',
        '/script.js': [
            'const f = globalThis.tagRewriteFixture;',
            'export const eventSource = { on: (event, fn) => f.listeners.set(event, fn) };',
            'export const event_types = f.events;',
            'export const extension_prompt_types = { IN_CHAT: 1 }, extension_prompt_roles = { SYSTEM: 0 };',
            'export const generateRaw = request => f.generate(request), generateRawData = request => f.generate(request), extractMessageFromData = data => typeof data === "string" ? data : data.choices?.[0]?.message?.content;',
            'export const getRequestHeaders = () => ({}), saveChatDebounced = () => {}, saveSettings = async () => {}, saveSettingsDebounced = () => {}, updateMessageBlock = () => {};',
        ].join('\n'),
        '/scripts/tokenizers.js': 'export const getTokenCountAsync = text => Math.ceil(text.length / 4);',
        '/scripts/reasoning.js': 'export const parseReasoningFromString = text => { const m = /^\\[notes\\]([\\s\\S]*?)\\[\\/notes\\]/.exec(text); return m ? {reasoning:m[1], content:text.slice(m[0].length)} : null; };',
        '/lib.js': 'export const localforage = { createInstance: () => { const m = new Map(); return {setItem:(k,v)=>m.set(k,v),getItem:k=>m.get(k)}; } };',
        '/scripts/openai.js': 'export const proxies = [];',
        '/scripts/personas.js': 'export const user_avatar = "ari.png";',
        '/scripts/custom-request.js': 'export const ChatCompletionService = { sendRequest: (...args) => globalThis.tagRewriteFixture.imageRequest(...args) };',
        '/scripts/secrets.js': 'export const SECRET_KEYS = {CUSTOM:"custom"}, secret_state = globalThis.tagRewriteFixture.secrets, readSecretState = () => {};',
        '/scripts/utils.js': 'export const convertImageFile = async file => file; export const getBase64Async = async file => "data:image/png;base64," + Buffer.from(await file.arrayBuffer()).toString("base64"); export const timestampToMoment = value => ({isValid: () => true, toISOString: () => value}); export const saveBase64AsFile = () => "/user/images/test-cover.png";',
        './panel.js': 'export const mountPanel = hooks => globalThis.tagRewriteFixture.mount(hooks);',
    };
    const hook = registerHooks({
        resolve(specifier, options, next) {
            if (Object.hasOwn(sources, specifier)) return { url: 'tag-rewrite-test:' + specifier, shortCircuit: true };
            return next(specifier, options);
        },
        load(url, options, next) {
            if (url.startsWith('tag-rewrite-test:')) {
                return { format: 'module', source: sources[url.slice('tag-rewrite-test:'.length)], shortCircuit: true };
            }
            return next(url, options);
        },
    });
    try {
        await import('../index.js');
        const { handle, view } = fixture.panel;
        const prepare = () => listeners.get('GENERATION_AFTER_COMMANDS')('normal', {}, false);
        const reply = text => {
            ctx.chat.push({ mes: text, name: 'Rin', is_user: false, extra: {} });
            return listeners.get('MESSAGE_RECEIVED')(ctx.chat.length - 1, 'normal');
        };
        await handle('preference', { key: 'bot', value: false });
        assert.equal(view().state.title, '');
        const galleryNumber = view().galleryNumber;
        assert.match('#' + galleryNumber, /^#6\d{5}$/);
        await handle('add', { key: 'glasses' });
        assert.equal(view().canStop, true);
        await handle('lock', {index:0});
        await handle('cancel-all');
        assert.equal(view().galleryNumber, galleryNumber);
        assert.deepEqual(view().state.selected, []);
        assert.equal(view().state.ending, undefined);
        assert.equal(view().canStop, false);
        await handle('add', { key: 'glasses' });
        await handle('add', { key: 'filming' });
        await handle('add', { key: 'slap-reaction' });
        assert.equal(view().state.selected.length, 2);
        assert.equal(ctx.tools.tagrewrite_queue_tag.parameters.properties.tag.enum, undefined);
        prepare();
        assert.match(ctx.injection, /Ты совсем ебнутый\?/);
        assert.doesNotMatch(ctx.injection, /\brape\b/i);
        reply('Rin reacts.');
        prepare();
        assert.equal(ctx.injection, '');
        listeners.get('GENERATION_STOPPED')();

        await handle('plot-draft', {value:'Start with the letter.'});
        assert.equal(view().state.plotInstructions, undefined);
        await handle('plot-instructions', {value:'Use the old station.'});
        assert.equal(view().state.manualPlot, 'Start with the letter.');
        await assert.rejects(() => handle('generate'), /Set gender/);
        await handle('gender', { key: 'char', value: 'female' });
        await handle('gender', { key: 'user', value: 'male' });
        await handle('generate');
        assert.equal(requests.length, 1);
        assert.equal(requests[0].responseLength, 2048);
        assert.equal(JSON.parse(requests[0].prompt[0].content).authorOutline, undefined);
        assert.equal(JSON.parse(requests[0].prompt[0].content).customInstructions, 'Use the old station.');
        assert.match(requests[0].systemPrompt, /Why does the first change happen here and now/);
        assert.match(requests[0].systemPrompt, /gradual progression across replies/);
        assert.doesNotMatch(requests[0].systemPrompt, /pornographic|nhentai|adult video/i);
        const firstPlot = view().state.manualPlot;
        const firstPlan = view().state.plan;
        assert.equal(firstPlot, 'The light catches the new frames. Rin takes the case back to its owner to collect the reward.');
        assert.equal(view().state.plotDraft, firstPlot);
        const plotSlots = JSON.parse(requests[0].prompt[0].content).slots;
        assert.deepEqual(plotSlots.map(slot => slot.slot), [1,2]);
        assert.match(plotSlots[0].effect, /glasses/);
        assert.match(plotSlots[1].effect, /record/);
        assert.ok(plotSlots.every(slot => !Object.hasOwn(slot, 'tag')));
        const generate = fixture.generate;
        const output = await generate.call(fixture, {});
        for (const [response, error] of [
            ['<think>Making a plan ' + output, /invalid plot format/],
            ['<think>' + output + '</think>', /invalid plot format/],
            [JSON.stringify({beats:JSON.parse(output).beats}), /invalid plot format/],
            [JSON.stringify({...JSON.parse(output), synopsis:'I cannot write this plot.'}), /invalid plot format/],
            ['I cannot help with this request.', /invalid plot format/],
            [{choices:[{message:{content:output.slice(0,-1)},finish_reason:'length'}]}, /before the model finished/],
            [{choices:[{message:{content:output,refusal:'Refused'},finish_reason:'content_filter'}]}, /provider blocked plot generation/],
            [{promptFeedback:{blockReason:'SAFETY'}}, /provider blocked plot generation/],
            [output.replace('The light', 'Long '.repeat(450)), /500 tokens/],
        ]) {
            fixture.generate = async () => response;
            await assert.rejects(() => handle('generate'), error);
            assert.equal(view().state.manualPlot, firstPlot);
            assert.equal(view().state.plan, firstPlan);
        }
        const partial = {synopsis:'The light catches the new frames.', beats:[{slot:1,cooldown:0}]};
        const partialResponse = {choices:[{finish_reason:'stop',message:{content:JSON.stringify(partial)}}]};
        let plotAttempts = 0;
        fixture.generate = async () => { plotAttempts++; return partialResponse; };
        await assert.rejects(() => handle('generate'), /left out these tags: filming/);
        assert.equal(plotAttempts, 2);
        assert.equal(view().state.plan, firstPlan);
        assert.equal(view().state.plotDraft, firstPlot);

        plotAttempts = 0;
        fixture.generate = async request => {
            if (++plotAttempts === 1) return partialResponse;
            assert.deepEqual(JSON.parse(request.prompt[0].content).missingFromPreviousReply, [2]);
            assert.match(request.systemPrompt, /complete replacement synopsis/);
            return output;
        };
        await handle('generate');
        assert.equal(plotAttempts, 2);
        assert.equal(view().state.plotDraft, firstPlot);
        assert.deepEqual(view().state.plan.beats.map(beat => beat.cooldown), [0,6]);

        const reasoning = 'Deliberating. '.repeat(650);
        for (const response of [
            '<think>' + reasoning + '</think>\n' + output,
            '[notes]' + reasoning + '[/notes]\n' + output,
            reasoning + '</think>\n' + output,
            {choices:[{message:{content:output,reasoning_content:reasoning},finish_reason:'length'}],usage:{completion_tokens:4000}},
            {choices:[{message:{content:[{type:'reasoning',text:reasoning},{type:'text',text:output}]}}]},
            {candidates:[{content:{parts:[{thought:true,text:reasoning},{text:output}]}}]},
            {content:[{type:'thinking',thinking:reasoning},{type:'text',text:output}]},
            {output:[{type:'reasoning',summary:[{text:reasoning}]},{type:'message',content:[{type:'output_text',text:output}]}]},
        ]) {
            fixture.generate = async () => response;
            await handle('generate');
            assert.equal(view().state.plotDraft, firstPlot);
            assert.doesNotMatch(JSON.stringify(view().state.plan), /Deliberating/);
        }
        const boundarySynopsis = 'The door opens. '.repeat(125).trim(); // 500 tokens with the fixture tokenizer.
        fixture.generate = async () => JSON.stringify({...JSON.parse(output), synopsis:boundarySynopsis});
        await handle('generate');
        assert.equal(view().state.plotDraft, boundarySynopsis);
        fixture.generate = async () => JSON.stringify({...JSON.parse(output), synopsis:boundarySynopsis + ' Go.'});
        await assert.rejects(() => handle('generate'), /500 tokens/);
        fixture.generate = generate;
        await handle('generate', {value:'reuse'});
        const regenerated = JSON.parse(requests.at(-1).prompt[0].content);
        assert.equal(regenerated.authorOutline, undefined);
        assert.equal(regenerated.customInstructions, 'Use the old station.');
        assert.doesNotMatch(JSON.stringify(requests), /slap-reaction|\brape\b/i);
        assert.equal(view().state.plan.beats.length, 2);
        assert.match(requests[0].systemPrompt, /in English/);
        fixture.generate = async request => request.responseLength === 8 ? 'OTHER'
            : output.replace('The light catches the new frames.', 'Персонаж находит старые очки.');
        await assert.rejects(() => handle('generate'), /English/);
        fixture.generate = generate;
        ctx.chat.push({is_user:true, mes:'Temporary queue edit.'});
        listeners.get('MESSAGE_SENT')();
        await handle('skip',{index:1});
        assert.ok(!view().state.selected.some(item => item.id === 'filming'));
        assert.ok(!view().steps.some(step => step.index === 1));
        ctx.chat.pop(); listeners.get('MESSAGE_DELETED')(ctx.chat.length);
        assert.ok(view().state.selected.some(item => item.id === 'filming'));
        prepare();
        assert.match(ctx.injection, /apply it immediately/);
        assert.doesNotMatch(ctx.injection, /is aware of the rewrite|does not notice the rewrite/);
        await reply('The clue appears early. [[TR_APPLIED:2]]');
        assert.equal(view().active.length,2);
        await handle('release',{key:view().active.find(beat => beat.id === 'filming').eventId});
        assert.ok(!view().state.selected.some(item => item.id === 'filming'));
        await handle('plot-draft',{value:'This edit belongs to the deleted reply.'});
        ctx.chat.pop(); listeners.get('MESSAGE_DELETED')(ctx.chat.length);
        assert.equal(view().state.manualPlot,firstPlot);
        assert.deepEqual(view().state.selected.map(item => item.id),['glasses','filming']);
        assert.equal(view().active.length,0);
        ctx.chat.push({is_user:true, mes:'A temporary message.'});
        listeners.get('MESSAGE_SENT')();
        let finishPlot;
        fixture.generate = () => new Promise(resolve => {finishPlot = resolve;});
        const inFlight = handle('generate');
        ctx.chat.pop(); listeners.get('MESSAGE_DELETED')(ctx.chat.length);
        const planAfterUndo = view().state.plan.id;
        finishPlot(output); await inFlight;
        assert.equal(view().state.plan.id,planAfterUndo);
        fixture.generate = generate;
        prepare();
        assert.match(ctx.injection, /the new frames/);
        assert.doesNotMatch(ctx.injection, /Wait unless/);
        reply('Glasses appear.');
        assert.equal(view().active.length, 1);
        for (let remaining = 5; remaining > 0; remaining--) {
            assert.equal(view().clock.remaining, remaining);
            prepare();
            assert.doesNotMatch(ctx.injection, /Wait unless/);
            reply('The conversation continues.');
        }
        prepare();
        assert.match(ctx.injection, /the clue is discovered/);
        reply('Rin looks for the clue.');
        assert.equal(view().active.length, 1);
        prepare();
        reply('A camera starts recording.\n[[TR_APPLIED]]');
        assert.doesNotMatch(ctx.chat.at(-1).mes, /TR_APPLIED/);
        assert.equal(view().active.length, 2);
        assert.equal(view().clock, null);
        const cancel = ctx.tools.tagrewrite_cancel_all;
        assert.equal(cancel.shouldRegister(), false);
        await handle('preference', { key: 'bot', value: true });
        assert.equal(cancel.shouldRegister(), true);
        await cancel.action({});
        assert.deepEqual(view().state.selected, []);
        assert.equal(view().state.plotDraft, '');
        assert.equal(view().state.manualPlot, '');
        assert.equal(view().state.plan, null);
        assert.equal(view().clock, null);
        assert.equal(view().canStop, false);
        assert.equal(view().active.length, 0);
        prepare();
        assert.match(ctx.injection, /return to normal/);
        reply('Rin looks at the empty case.');
        prepare();
        assert.match(ctx.injection, /takes or opens/);
        listeners.get('GENERATION_STOPPED')();

        await handle('clear');
        assert.deepEqual(view().state.selected, []);
        await handle('plot-draft', { value: 'Rin follows a lost letter.' });
        prepare(); assert.match(ctx.injection, /takes or opens/);
        listeners.get('GENERATION_STOPPED')();
        await handle('apply-plot');
        prepare(); assert.match(ctx.injection, /lost letter/);
        reply('Rin ends the spell. [[TR_CANCEL_ALL]]');
        assert.equal(ctx.chat.at(-1).mes, 'Rin ends the spell.');
        assert.equal(view().state.manualPlot, '');
        assert.equal(view().state.plotDraft, '');
        prepare(); assert.match(ctx.injection, /takes or opens/);
        listeners.get('GENERATION_STOPPED')();

        await handle('add', { key: 'glasses' });
        await handle('plot-draft', {value:'Rin tries on the glasses.'});
        prepare(); assert.match(ctx.injection, /Apply now/);
        reply('The frames appear.');
        assert.equal(view().clock, null);
        await handle('cancel-all');
        prepare(); assert.match(ctx.injection, /return to normal/);
        reply('The glasses fade.');

        // Independent delays start together. Reset one while another tag is already ready.
        await handle('add', { key:'glasses' });
        await handle('add', { key:'stockings', value:'user' });
        await handle('generate');
        assert.equal(JSON.parse(requests.at(-1).prompt[0].content).authorOutline, undefined);
        assert.equal(view().waiting[0].wait, 6);
        ctx.generate = async (type, options) => {
            assert.equal(type, 'normal'); assert.equal(options.automatic_trigger, true);
            prepare(); assert.match(ctx.injection, /Slot 1:/); assert.match(ctx.injection, /Slot 2:/);
            assert.doesNotMatch(ctx.injection, /delayed for/);
            await reply('Both changes appear.');
        };
        const draft = new EventTarget();
        draft.value = 'My unsent message.';
        globalThis.document = {querySelector:() => draft};
        const trigger = ctx.generate;
        ctx.generate = (...args) => { assert.equal(draft.value,''); draft.dispatchEvent(new Event('input')); return trigger(...args); };
        try { await handle('reset-delay', {index:1, key:view().state.plan.id}); }
        finally { delete globalThis.document; }
        assert.equal(draft.value, 'My unsent message.');
        assert.equal(view().active.length, 2);
        assert.equal(view().waiting.length, 0);
        await handle('cancel-all');
        prepare(); await reply('The changes fade.');

        const deviceReply = actions => reply('Rin taps the screen.\n<!--nhent ' + JSON.stringify(actions) + '-->');
        await handle('filter', {key:'tags', value:'slap-reaction'});
        await handle('filter', {key:'tags', value:'rape'});
        prepare();
        assert.match(ctx.injection, /NHent AI is a website that changes reality/);
        assert.match(ctx.injection, /unfold gradually across replies/);
        assert.doesNotMatch(ctx.injection, /Tag names by|Available tags:|pornographic|nhentai|slap-reaction|\brape\b/i);
        await deviceReply([{ op: 'open' }]);
        assert.equal(ctx.chat.at(-1).mes, 'Rin taps the screen.');
        prepare();
        const { TAGS } = await import('../catalog.js');
        for (const tag of TAGS.filter(tag => !tag.local)) assert.ok(ctx.injection.includes(tag.label));
        assert.doesNotMatch(ctx.injection, /\brape\b|slap-reaction|pornographic|nhentai|An adult target magically appears/i);
        assert.equal(await ctx.tools.tagrewrite_select_and_generate.action({tags:['rape']}), 'Unknown tag.');
        assert.equal(await ctx.tools.tagrewrite_queue_tag.action({tag:'slap-reaction',target:'char'}), 'That rewrite is unavailable.');
        await handle('filter', { key: 'types', value: 'Body' });
        await handle('filter', { key: 'subtypes', value: 'Clothing/Uniforms' });
        await handle('filter', { key: 'tags', value: 'glasses' });
        await deviceReply([{ op: 'solo', target: 'char' }, { op: 'exclude', scope: 'types', value: 'Mind', enabled: true }, { op: 'random', count: 3 }]);
        assert.equal(view().state.selected.length, 3);
        assert.equal(view().prefs.count, 4);
        for (const item of view().state.selected) {
            const tag = TAGS.find(t => t.id === item.id);
            assert.ok(!['Body', 'Mind'].includes(tag.type) && tag.id !== 'glasses' && tag.subtype !== 'Uniforms');
        }
        assert.equal(view().state.solo, 'char');
        prepare();
        assert.match(ctx.injection, /NHent AI is in hand/);
        assert.doesNotMatch(ctx.injection, /Tag names by type/);
        await deviceReply([{ op: 'reset-exclusions' }, { op: 'lock', slot: 1, enabled: true }, { op: 'move', slot: 1, to: 2 }]);
        assert.equal(view().state.selected[1].locked, true);
        assert.deepEqual(view().prefs.filters.types, ['Body']);
        await handle('reset-filters');
        assert.deepEqual(view().prefs.filters, { types: [], subtypes: [], tags: [] });
        prepare();
        await deviceReply([{ op: 'remove', slot: 3 }, { op: 'generate' }]);
        await new Promise(resolve => setTimeout(resolve, 270));
        assert.equal(view().state.plan.beats.length, 2);
        prepare();
        await deviceReply([{ op: 'close' }]);
        prepare();
        assert.doesNotMatch(ctx.injection, /Tag names by/);
        await deviceReply([{ op: 'title', text: 'Not in hand' }]);
        assert.notEqual(view().state.title, 'Not in hand');
        listeners.get('GENERATION_STOPPED')();

        // No open handshake, native tools, or generation-start event.
        await reply('Rin opens NHent AI and selects glasses and stockings.');
        assert.deepEqual(view().state.selected.map(item => item.id), ['glasses','stockings']);
        await new Promise(resolve => setTimeout(resolve, 270));
        assert.deepEqual(view().state.plan.beats.map(item => item.id), ['glasses','stockings']);
        fixture.generate = async request => {
            if (request.responseLength !== 240) return generate.call(fixture,request);
            const {dialogue} = JSON.parse(request.prompt[0].content);
            assert.deepEqual(dialogue.map(item => item.text),ctx.chat.filter(message => !message.is_system).slice(-5).map(message => message.mes));
            return '```json\n{"tags":[{"tag":"maid","target":"char"},{"tag":"glasses","target":"char"}]}\n```';
        };
        prepare();
        await reply('Рин открывает NHent AI и выбирает несколько тегов.');
        await new Promise(resolve => setTimeout(resolve, 550));
        assert.deepEqual(view().state.plan.beats.map(item => item.id), ['maid','glasses']);
        fixture.generate = generate;
        const readScreen = ctx.tools.tagrewrite_open;
        assert.ok(readScreen.shouldRegister());
        prepare();
        assert.match(await readScreen.action(), /Tag names by type/);
        await reply('Rin reads the app.');
        prepare();
        assert.match(ctx.injection, /NHent AI is in hand/);
        assert.doesNotMatch(ctx.injection, /Tag names by type/);
        await deviceReply([{ op: 'close' }]);
        prepare();
        const selections = [{ tag:'Glasses',target:'Rin' }, { tag:'maid',target:'char' }];
        listeners.get('GENERATION_AFTER_COMMANDS')('quiet', {}, false);
        await reply('Rin chooses. [NHENT]```json\n' + JSON.stringify([{op:'open'},{op:'select', tags:selections}]) + '\n```[/NHENT]\\nMood: happy.');
        assert.deepEqual(view().state.selected.map(item => item.id), ['glasses','maid']);
        assert.doesNotMatch(ctx.chat.at(-1).mes, /NHENT/);
        await new Promise(resolve => setTimeout(resolve, 270));
        assert.deepEqual(view().state.plan.beats.map(item => item.id), ['glasses','maid']);
        prepare();
        await reply('Rin confirms the selection. [NHENT]` select char: glasses, stockings`[/NHENT]');
        assert.deepEqual(view().state.selected.map(item => item.id), ['glasses','stockings']);
        const native = ctx.tools.tagrewrite_select_and_generate;
        await native.action({ tags: [{tag:'stockings'}, {tag:'glasses'}] });
        assert.deepEqual(view().state.selected.map(item => item.id), ['stockings','glasses']);
        await new Promise(resolve => setTimeout(resolve, 270));
        assert.deepEqual(view().state.plan.beats.map(item => item.id), ['stockings','glasses']);
        await native.action({ count:3 });
        assert.equal(view().state.selected.filter(item => item.rolled).length, 3);
        await handle('lock', {index:0});
        const retained = view().state.selected[0];
        await handle('clear-roll');
        assert.deepEqual(view().state.selected, [retained]);
        await handle('preference', { key: 'bot', value: false });
        assert.equal(readScreen.shouldRegister(), false);
        assert.equal(await readScreen.action(), 'Unavailable.');
        prepare();
        await deviceReply([{ op: 'open' }, { op: 'title', text: 'Disabled access' }]);
        assert.notEqual(view().state.title, 'Disabled access');

        const { COVER_SCENE_GUIDANCE, DEFAULT_PROMPT, DEFAULT_STYLE } = await import('../illustration.js');
        assert.equal(view().coverPrompt, DEFAULT_PROMPT);
        assert.equal(view().coverStyle, DEFAULT_STYLE);
        await assert.rejects(() => handle('generate-cover'), /Connect the cover API/);
        const prefs = view().prefs;
        const draftedPrompt = 'Reference 1 stands at the arcade entrance, drawn in blue ink with crisp shadows.';
        const sceneLine = 'Rin waits for the last tram outside the arcade.';
        const calls = [];
        const json = data => new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } });
        globalThis.fetch = async (url, opts) => {
            if (url === '/characters/rin.png' || url === '/User%20Avatars/ari.png') return new Response(new Blob([url], {type:'image/png'}));
            const body = opts.body instanceof FormData ? opts.body : opts.body && JSON.parse(opts.body);
            calls.push([url, body]);
            if (url === '/api/secrets/read') return json({ custom: [{ id:'original', active:true }] });
            if (url === '/api/secrets/write') return json({ id:'new-secret' });
            if (url === '/api/secrets/rotate') return json({});
            if (url.endsWith('chat-completions/status')) return json({ data: [{ id:'model-A' }, { id:'model-B' }] });
            if (url === 'https://images.example/v1/models') return json({data:[{id:'gpt-image-1'}]});
            if (url === 'https://images.example/v1/images/edits') {
                assert.equal(opts.headers.Authorization, 'Bearer image-key');
                assert.deepEqual(body.getAll('image[]').map(b => b.name), ['rin.png', 'ari.png']);
                assert.deepEqual(await Promise.all(body.getAll('image[]').map(b => b.text())), ['/characters/rin.png','/User%20Avatars/ari.png']);
                assert.equal(body.get('size'), '1536x1024');
                assert.equal(body.get('prompt'), draftedPrompt);
                return json({data:[{b64_json:'AAAA'}]});
            }
            if (url === 'https://gemini.example/v1beta/models') {
                assert.equal(opts.headers['x-goog-api-key'], 'example-key');
                return json({models:[{name:'models/img', supportedGenerationMethods:['generateContent']}]});
            }
            if (url.endsWith('img:generateContent')) {
                assert.equal(body.generationConfig.imageConfig.imageSize, '4K');
                assert.equal(body.generationConfig.imageConfig.aspectRatio, '3:2');
                assert.equal(body.contents[0].parts[0].text, draftedPrompt);
                assert.equal(body.contents[0].parts.length, 2);
                assert.equal(Buffer.from(body.contents[0].parts[1].inlineData.data,'base64').toString(), '/characters/rin.png');
                return json({candidates:[{content:{parts:[{inlineData:{mimeType:'image/png',data:'AAAA'}}]}}]});
            }
            throw new Error('Unexpected request ' + url);
        };
        await handle('preference', { key: 'connection', value: 'custom' });
        await handle('connect', { mode:'custom', endpoint:'https://plot.example', apiKey:'example-key' });
        assert.equal(prefs.endpoint, 'https://plot.example/v1');
        assert.deepEqual(prefs.models, ['model-A','model-B']);
        assert.equal(prefs.model, '');
        fixture.imageRequest = async request => {
            assert.equal(request.model,'model-A');
            const {slots, dialogue} = JSON.parse(request.messages[1].content);
            assert.deepEqual(dialogue.map(item => item.text),ctx.chat.filter(message => !message.is_system).slice(-5).map(message => message.mes));
            return {choices:[{message:{content:JSON.stringify({synopsis:'The door opens.',beats:slots.map(({slot}) => ({slot,cooldown:0}))})}}]};
        };
        await handle('generate');
        assert.equal(prefs.model,'model-A');
        await handle('choose-model', { mode:'custom', value:'model-B' });
        assert.equal(prefs.model, 'model-B');
        await assert.rejects(() => handle('connect', {mode:'custom',endpoint:'https://other.example',apiKey:''}), /API key/);
        await assert.rejects(() => handle('choose-model', {mode:'custom',value:'unknown'}));
        assert.equal(calls.find(([url]) => url.endsWith('rotate'))[1].id, 'original');
        const profile = { id:'p', model:'model-A', 'secret-id':'profile-secret', 'api-url':'https://profile.example/v1' };
        const screen = () => `[ILST: <img data-iig-instruction='{"style":"ink","prompt":"${draftedPrompt}","aspect_ratio":"3:2","image_size":"4K"}' src="[IMG:GEN]"> | Arcade]`;
        let draftReady = false;
        ctx.ConnectionManagerRequestService = {
            getProfile: () => profile, validateProfile: () => ({selected:'openai',source:'custom'}),
            sendRequest: async (id, messages, tokens, options, override) => {
                assert.equal(id,'p'); assert.equal(override.model,'model-B');
                const brief = JSON.parse(messages[1].content);
                const expected = ctx.chat.filter(message => !message.is_system).slice(-5).map(message => message.mes);
                if (tokens === 64) {
                    assert.deepEqual(brief.dialogue.map(item => item.text), expected);
                    return {content:'Sunset at the arcade'};
                }
                assert.match(messages[0].content, /Ink style/);
                assert.match(messages[0].content, /Wide shot/);
                assert.ok(messages[0].content.includes(COVER_SCENE_GUIDANCE));
                assert.doesNotMatch(messages[0].content, /getvar/);
                assert.equal(brief.style, 'Ink style');
                assert.deepEqual(brief.scene.map(item => item.text), expected);
                assert.equal(brief.scene.at(-1).text, ctx.chatId === 'auto' ? 'Dusk.' : sceneLine);
                assert.ok(brief.references.every((ref, i) => ref.number === i + 1 && brief.participants.includes(ref.name)));
                return {content:draftReady ? '<think>Preparation</think>' + screen() : 'No cover prompt.'};
            },
        };
        await handle('preference', { key:'connection', value:'profile' });
        await handle('preference', { key:'profileId', value:'p' });
        await handle('connect', {mode:'profile', profileId:'p'});
        assert.deepEqual(calls.at(-1)[1].secret_id, 'profile-secret');
        await handle('choose-model', {mode:'profile',profileId:'p',value:'model-B'});
        assert.equal(profile.model,'model-A');
        await handle('cover-style', {value:'Ink style'});
        await handle('cover-prompt', {value:'Wide shot in {{getvar::styl}}.'});
        await handle('connect',{mode:'image',type:'gemini',endpoint:'https://unavailable.example',apiKey:'saved-during-outage',saveOnly:true});
        await assert.rejects(() => handle('connect',{mode:'image',type:'gemini',endpoint:'https://unavailable.example',apiKey:''}), /Unexpected request/);
        assert.ok(view().prefs.imageConnection.deviceKeyId);
        assert.ok(!JSON.stringify(view().prefs).includes('saved-during-outage'));
        await handle('connect',{mode:'image',type:'gemini',endpoint:'https://gemini.example',presetId:'',presetName:'Studio',apiKey:'example-key',saveOnly:true});
        const studioId = prefs.coverPresetId;
        await handle('connect',{mode:'image',type:'gemini',endpoint:'https://gemini.example',presetId:'',presetName:'Backup',apiKey:'backup-secret',saveOnly:true});
        assert.notEqual(prefs.coverPresetId,studioId);
        assert.notEqual(prefs.imageConnection.deviceKeyId,prefs.coverPresets.find(p => p.id === studioId).config.deviceKeyId);
        await handle('cover-preset',{value:studioId});
        assert.equal(prefs.imageConnection.model,'');
        ctx.chat.push({mes:sceneLine, name:'Rin'});
        const callsBeforeDraft = calls.length;
        await assert.rejects(() => handle('generate-cover'), /Expected one illustration block/);
        assert.equal(calls.length, callsBeforeDraft);
        draftReady = true;
        await handle('generate-cover');
        assert.equal(view().state.cover.prompt, draftedPrompt);
        assert.equal(prefs.imageConnection.model,'img');
        assert.ok(!JSON.stringify(prefs).includes('backup-secret'));
        assert.equal(view().coverUrl, '/user/images/test-cover.png');
        await handle('reset-cover');
        await handle('solo', {value:''});
        await handle('connect',{mode:'image',type:'images',endpoint:'https://images.example',apiKey:'image-key'});
        await handle('generate-cover');
        assert.equal(view().coverUrl, '/user/images/test-cover.png');
        await handle('reset-cover');
        await handle('connect',{mode:'image',type:'chat',endpoint:'https://image.example/v1',apiKey:'example-key'});
        await handle('choose-model', {mode:'image',value:'model-A'});
        let finishImage, started;
        const generating = new Promise(resolve => { started = resolve; });
        const imageResult = {choices:[{message:{images:[{image_url:{url:'data:image/png;base64,AAAA'}}]}}]};
        fixture.imageRequest = (args, extract) => {
            assert.equal(args.model,'model-A'); assert.equal(extract,false);
            assert.equal(args.custom_url,'https://image.example/v1');
            assert.equal(args.secret_id,'new-secret');
            assert.equal(args.messages[0].content[0].text, draftedPrompt);
            assert.deepEqual(args.messages[0].content.slice(1).map(part => Buffer.from(part.image_url.url.split(',')[1],'base64').toString()), ['/characters/rin.png','/User%20Avatars/ari.png']);
            started(); return new Promise(resolve => { finishImage = resolve; });
        };
        const metadata = ctx.chatMetadata;
        const pending = handle('generate-cover');
        await generating;
        ctx.chatId = 'other'; ctx.chatMetadata = {}; listeners.get('CHAT_CHANGED')();
        finishImage(imageResult); await pending;
        assert.equal(view().state.cover,undefined);
        ctx.chatId = 'test-chat'; ctx.chatMetadata = metadata; listeners.get('CHAT_CHANGED')();
        assert.equal(view().coverUrl,'/user/images/test-cover.png');
        assert.equal(view().galleryNumber, galleryNumber);
        ctx.chatMetadata = structuredClone(metadata);
        listeners.get('CHAT_CHANGED')();
        assert.equal(view().galleryNumber, galleryNumber);
        ctx.chatId = 'branch';
        ctx.chatMetadata.main_chat = 'test-chat';
        listeners.get('CHAT_CHANGED')();
        const branchNumber = view().galleryNumber;
        assert.notEqual(branchNumber, galleryNumber);
        listeners.get('MESSAGE_SWIPED')();
        assert.equal(view().galleryNumber, branchNumber);
        delete ctx.chatMetadata.nhentGallery; // An existing chat saved before this version.
        assert.match('#' + view().galleryNumber, /^#6\d{5}$/);
        ctx.chatId = 'auto'; ctx.chatMetadata = {}; ctx.chat = Array.from({length:29}, () => ({mes:'Sunset.'}));
        listeners.get('CHAT_CHANGED')();
        await handle('title',{value:'Existing title'});
        let images = 0;
        fixture.imageRequest = () => { images++; return imageResult; };
        const pause = () => new Promise(resolve => setTimeout(resolve,250));
        await pause(); assert.equal(images,0);
        await handle('preference',{key:'enabled',value:false});
        ctx.chat.push({mes:'Dusk.'}); listeners.get('MESSAGE_SENT')();
        await pause(); assert.equal(images,0); assert.equal(view().state,null);
        await handle('preference',{key:'enabled',value:true});
        await pause(); assert.equal(images,1);
        assert.equal(view().coverUrl,'/user/images/test-cover.png');
        await handle('title',{value:''});
        await handle('retry-title');
        assert.equal(view().state.title,'Sunset at the arcade');

        assert.equal(view().prefs.allowPersonaMentalEffects, false);
        await handle('add', {key:'mind-control', value:'char'});
        await handle('plot-draft', {value:'The door opens.'});
        prepare();
        assert.match(ctx.injection, /Leave the player in charge/);
        listeners.get('GENERATION_STOPPED')();
        await handle('preference', {key:'allowPersonaMentalEffects', value:true});
        prepare();
        assert.doesNotMatch(ctx.injection, /briefly portray the persona/);
        listeners.get('GENERATION_STOPPED')();
        await handle('add', {key:'mind-control', value:'user'});
        await handle('apply-plot');
        prepare();
        assert.match(ctx.injection, /briefly portray the persona/);
        assert.match(ctx.injection, /decisions and consent to the player/);
        listeners.get('GENERATION_STOPPED')();

        await handle('clear');
        await handle('add', {key:'big-penis', value:'char'});
        await handle('add', {key:'orgasm-denial', value:'char'});
        await handle('plot-draft', {value:'Rin tries on a new outfit.'});
        view().state.plan.beats[0].effect = 'The target’s penis becomes larger.';
        view().state.plan.beats[1].effect = 'The target wants to deny orgasm.';
        prepare();
        assert.match(ctx.injection, /fit of their clothing/);
        assert.match(ctx.injection, /draw out the anticipation/);
        assert.doesNotMatch(ctx.injection, /penis|orgasm/i);
        listeners.get('GENERATION_STOPPED')();
    } finally {
        globalThis.fetch = originalFetch;
        hook.deregister();
        delete globalThis.tagRewriteFixture;
        delete globalThis.jQuery;
    }
});
