import test from 'node:test';
import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

test('the extension routes a local reaction and applies a generated plot through Tavern events', async () => {
    const listeners = new Map();
    const requests = [];
    const ctx = {
        chatId: 'test-chat', chatMetadata: {}, extensionSettings: {},
        characterId: 0, characters: [{ name: 'Rin', avatar: 'rin.png' }],
        chat: [{ name: 'Rin', mes: 'The door opens.', send_date: '2026-12-04T00:00:00Z' }],
        name1: 'Ari', name2: 'Rin',
        setExtensionPrompt(_, text) { this.injection = text; },
        registerFunctionTool(tool) { this.tool = tool; },
    };
    const fixture = {
        ctx, listeners, events: new Proxy({}, { get: (_, property) => property }),
        async generate(request) {
            requests.push(request);
            return '{"beats":[{"slot":1,"text":"The light catches the new frames.","trigger":""},{"slot":2,"text":"The next effect occurs when the clue is discovered.","trigger":"the clue is discovered"}]}';
        },
        mount(api) { this.panel = api; return { refresh() {}, status() {} }; },
    };
    globalThis.tagRewriteFixture = fixture;
    globalThis.jQuery = init => init();
    const sources = {
        '/scripts/extensions.js': 'const ctx = globalThis.tagRewriteFixture.ctx; export const getContext = () => ctx;',
        '/script.js': [
            'const f = globalThis.tagRewriteFixture;',
            'export const eventSource = { on: (event, fn) => f.listeners.set(event, fn) };',
            'export const event_types = f.events;',
            'export const extension_prompt_types = { IN_CHAT: 1 }, extension_prompt_roles = { SYSTEM: 0 };',
            'export const generateRaw = request => f.generate(request);',
            'export const getRequestHeaders = () => ({}), saveChatDebounced = () => {}, saveSettingsDebounced = () => {}, updateMessageBlock = () => {};',
        ].join('\n'),
        '/scripts/personas.js': 'export const user_avatar = "ari.png";',
        '/scripts/custom-request.js': 'export const ChatCompletionService = {};',
        '/scripts/secrets.js': 'export const SECRET_KEYS = {}, readSecretState = () => {};',
        '/scripts/utils.js': 'export const timestampToMoment = value => ({isValid: () => true, toISOString: () => value});',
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
            listeners.get('MESSAGE_RECEIVED')(ctx.chat.length - 1, 'normal');
        };
        assert.equal(view().state.title, '');
        await handle('add', { key: 'glasses' });
        await handle('add', { key: 'filming' });
        await handle('add', { key: 'slap-reaction' });
        assert.equal(view().state.selected.length, 2);
        assert.ok(!ctx.tool.parameters.properties.tag.enum.includes('slap-reaction'));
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
        prepare();
        assert.match(ctx.injection, /the clue is discovered/);
        reply('Rin looks for the clue.');
        assert.equal(view().active.length, 1);
        prepare();
        reply('A camera starts recording.\n[[TR_APPLIED]]');
        assert.doesNotMatch(ctx.chat.at(-1).mes, /TR_APPLIED/);
        assert.equal(view().active.length, 2);
    } finally {
        hook.deregister();
        delete globalThis.tagRewriteFixture;
        delete globalThis.jQuery;
    }
});
