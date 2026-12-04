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
    const fixture = {
        ctx, listeners, secrets: {}, events: new Proxy({}, { get: (_, property) => property }),
        async generate(request) {
            requests.push(request);
            return '{"beats":[{"slot":1,"text":"The light catches the new frames.","trigger":"","cooldown":5},{"slot":2,"text":"The next effect occurs when the clue is discovered.","trigger":"the clue is discovered","cooldown":30}]}';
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
            'export const generateRaw = request => f.generate(request);',
            'export const getRequestHeaders = () => ({}), saveChatDebounced = () => {}, saveSettingsDebounced = () => {}, updateMessageBlock = () => {};',
        ].join('\n'),
        '/scripts/personas.js': 'export const user_avatar = "ari.png";',
        '/scripts/custom-request.js': 'export const ChatCompletionService = { sendRequest: (...args) => globalThis.tagRewriteFixture.imageRequest(...args) };',
        '/scripts/secrets.js': 'export const SECRET_KEYS = {OPENAI:"openai"}, secret_state = globalThis.tagRewriteFixture.secrets, readSecretState = () => {};',
        '/scripts/utils.js': 'export const timestampToMoment = value => ({isValid: () => true, toISOString: () => value}); export const saveBase64AsFile = () => "/user/images/test-cover.png";',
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
        await handle('add', { key: 'glasses' });
        await handle('add', { key: 'filming' });
        await handle('add', { key: 'slap-reaction' });
        assert.equal(view().state.selected.length, 2);
        assert.ok(!ctx.tools.tagrewrite_queue_tag.parameters.properties.tag.enum.includes('slap-reaction'));
        prepare();
        assert.match(ctx.injection, /Ты совсем ебнутый\?/);
        assert.doesNotMatch(ctx.injection, /\brape\b/i);
        reply('Rin reacts.');
        prepare();
        assert.equal(ctx.injection, '');
        listeners.get('GENERATION_STOPPED')();

        await assert.rejects(() => handle('generate'), /Set gender/);
        await handle('gender', { key: 'char', value: 'female' });
        await handle('gender', { key: 'user', value: 'male' });
        await handle('generate');
        assert.equal(requests.length, 1);
        assert.equal(requests[0].responseLength, 500);
        assert.doesNotMatch(JSON.stringify(requests), /slap-reaction|\brape\b/i);
        assert.equal(view().state.plan.beats.length, 2);
        prepare();
        assert.match(ctx.injection, /the new frames/);
        assert.doesNotMatch(ctx.injection, /the clue is discovered/);
        reply('Glasses appear.');
        assert.equal(view().active.length, 1);
        for (let remaining = 5; remaining > 0; remaining--) {
            assert.equal(view().clock.remaining, remaining);
            prepare();
            assert.doesNotMatch(ctx.injection, /the clue is discovered/);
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
        assert.equal(view().clock.remaining, 30);
        const cancel = ctx.tools.tagrewrite_cancel_all;
        assert.equal(cancel.shouldRegister(), false);
        await handle('preference', { key: 'bot', value: true });
        assert.equal(cancel.shouldRegister(), true);
        await cancel.action({});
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
        await handle('remove', { index: 1 });
        await handle('remove', { index: 0 });
        await handle('plot-draft', { value: 'Rin follows a lost letter.' });
        prepare(); assert.match(ctx.injection, /takes or opens/);
        listeners.get('GENERATION_STOPPED')();
        await handle('apply-plot');
        prepare(); assert.match(ctx.injection, /lost letter/);
        reply('Rin ends the spell. [[TR_CANCEL_ALL]]');
        assert.equal(ctx.chat.at(-1).mes, 'Rin ends the spell.');
        assert.equal(view().state.manualPlot, '');
        assert.match(view().state.plotDraft, /lost letter/);
        prepare(); assert.match(ctx.injection, /takes or opens/);
        listeners.get('GENERATION_STOPPED')();

        await handle('add', { key: 'glasses' });
        await handle('apply-plot');
        prepare(); assert.match(ctx.injection, /TR_CD/);
        reply('The frames appear. [[TR_CD:17]]');
        assert.equal(ctx.chat.at(-1).mes, 'The frames appear.');
        assert.equal(view().clock.remaining, 17);
        await handle('cancel-all');
        prepare(); assert.match(ctx.injection, /return to normal/);
        reply('The glasses fade.');

        const deviceReply = actions => reply('Rin taps the screen.\n<!--nhent ' + JSON.stringify(actions) + '-->');
        prepare();
        assert.doesNotMatch(ctx.injection, /Tag names by/);
        await deviceReply([{ op: 'open' }]);
        assert.equal(ctx.chat.at(-1).mes, 'Rin taps the screen.');
        prepare();
        const { TAGS } = await import('../catalog.js');
        for (const tag of TAGS.filter(tag => !tag.local)) assert.ok(ctx.injection.includes(tag.label));
        assert.doesNotMatch(ctx.injection, /\brape\b|An adult target magically appears/i);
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

        const readScreen = ctx.tools.tagrewrite_open;
        assert.ok(readScreen.shouldRegister());
        prepare();
        assert.match(await readScreen.action(), /Tag names by type/);
        await reply('Rin reads the app.');
        prepare();
        assert.match(ctx.injection, /Tag names by type/);
        await deviceReply([{ op: 'close' }]);
        await handle('preference', { key: 'bot', value: false });
        assert.equal(readScreen.shouldRegister(), false);
        assert.equal(await readScreen.action(), 'Unavailable.');
        prepare();
        await deviceReply([{ op: 'open' }, { op: 'title', text: 'Disabled access' }]);
        assert.notEqual(view().state.title, 'Disabled access');

        const coverPrompt = 'A midnight shop in the rain';
        let finishCover;
        let notifyStarted;
        const coverStarted = new Promise(resolve => { notifyStarted = resolve; });
        ctx.extensionSettings.sd = { source: 'auto', auto_url: 'http://127.0.0.1:7860' };
        ctx.SlashCommandParser = { commands: { imagine: {
            source: 'stable-diffusion',
            callback(args, prompt) {
                assert.equal(args.quiet, 'true');
                assert.equal(args.gallery, 'false');
                assert.match(prompt, /A midnight shop in the rain$/);
                return new Promise(resolve => { finishCover = resolve; notifyStarted(); });
            },
        } } };
        const openingMetadata = ctx.chatMetadata;
        ctx.chatMetadata.tagRewrite.coverPrompt = coverPrompt;
        assert.equal(view().coverPrompt, coverPrompt);
        const coverRequest = handle('generate-cover');
        await coverStarted;
        ctx.chatId = 'different-chat';
        ctx.chatMetadata = {};
        listeners.get('CHAT_CHANGED')();
        assert.equal(view().coverPrompt, '');
        finishCover('/user/images/cover.png');
        await coverRequest;
        assert.equal(view().state.cover, undefined);
        ctx.chatId = 'test-chat';
        ctx.chatMetadata = openingMetadata;
        listeners.get('CHAT_CHANGED')();
        assert.equal(view().coverUrl, '/user/images/cover.png');
        assert.equal(view().state.cover.prompt, coverPrompt);
        await handle('reset-cover');
        assert.equal(view().state.cover, undefined);

        const waitForBackground = () => new Promise(resolve => setTimeout(resolve, 220));
        ctx.chatId = 'auto-cover-chat';
        ctx.chatMetadata = {};
        ctx.chat = Array.from({ length: 29 }, () => ({ name: 'Rin', mes: 'A rainy evening.' }));
        ctx.extensionSettings.sd = { source: 'openai' };
        let autoCovers = 0;
        ctx.SlashCommandParser.commands.imagine.callback = (_, prompt) => {
            assert.match(prompt, /A glass door$/);
            autoCovers++;
            return '/user/images/auto-cover.png';
        };
        listeners.get('CHAT_CHANGED')();
        await handle('title', { value: 'Already titled' });
        await handle('cover-prompt', { value: 'A glass door' });
        await waitForBackground();
        assert.equal(autoCovers, 0);
        ctx.chat.push({ name: 'Ari', is_user: true, mes: 'I open the glass door.' });
        listeners.get('MESSAGE_SENT')();
        await waitForBackground();
        assert.equal(autoCovers, 0);
        assert.equal(view().state.coverAutoStatus, undefined);
        fixture.secrets.openai = [{ active: true }];
        listeners.get('SECRET_WRITTEN')();
        await waitForBackground();
        assert.equal(view().coverUrl, '/user/images/auto-cover.png');
        listeners.get('MESSAGE_SENT')();
        await waitForBackground();
        assert.equal(autoCovers, 1);
        assert.equal(view().prefs.coverPrompt, 'A glass door');
        const prefs = view().prefs;
        prefs.imageConnection = { endpoint: 'https://image.example/v1', model: 'image-model', secretId: 'image-id' };
        await handle('custom-image', { ...prefs.imageConnection, apiKey: '' });
        assert.equal(prefs.connection, 'current');
        await handle('preference', { key: 'coverProvider', value: 'custom' });
        fixture.imageRequest = (args, extract) => {
            assert.equal(args.secret_id, 'image-id');
            assert.equal(args.custom_url, 'https://image.example/v1');
            assert.equal(args.model, 'image-model');
            assert.equal(extract, false);
            return { choices: [{ message: { images: [{ image_url: { url: 'data:image/png;base64,AAAA' } }] } }] };
        };
        await handle('generate-cover');
        assert.equal(view().coverUrl, '/user/images/test-cover.png');
        ctx.chatId = 'test-chat';
        ctx.chatMetadata = openingMetadata;
        listeners.get('CHAT_CHANGED')();
        assert.equal(view().coverPrompt, 'A glass door');
        ctx.chatId = null;
        await handle('cover-prompt', { value: '' });
        ctx.chatId = 'test-chat';
        assert.equal(view().coverPrompt, '');
    } finally {
        hook.deregister();
        delete globalThis.tagRewriteFixture;
        delete globalThis.jQuery;
    }
});
