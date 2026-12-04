import { TAGS, TAG_BY_ID, TYPES, countLabel } from './catalog.js';
import { targetsFor } from './engine.js';

const RU = {
    'Title': 'Титул', 'Tags': 'Теги', 'Settings': 'Настройки', 'Close': 'Закрыть',
    'New Chat': 'Новый чат', 'Open a chat to start.': 'Открой чат, чтобы начать.',
    'Characters': 'Персонажи', 'Pages': 'Страницы', 'Uploaded': 'Загружено',
    'Add tags': 'Добавить теги', 'Plot': 'Сюжет', 'Active rewrites': 'Активные изменения',
    'Next': 'Далее', 'Skip': 'Пропустить', 'End effect': 'Снять эффект',
    'Character': 'Персонаж', 'User': 'Персона', 'Both': 'Оба', 'Scene': 'Сцена',
    'Manual': 'Вручную', 'Random': 'Случайно', 'Solo': 'Соло', 'Duo': 'Вдвоём',
    'Search tags': 'Найти тег', 'Popular': 'Популярные', 'Types': 'Типы', 'Subtypes': 'Подвиды',
    'Reroll Tags': 'Перебросить теги', 'Random tags': 'Количество тегов', 'Individual tags': 'Отдельные теги',
    'No tags match.': 'Теги не найдены.', 'No plot yet.': 'Сюжет ещё не создан.',
    'Generate Plot': 'Создать сюжет', 'Regenerate Plot': 'Пересоздать сюжет',
    'Writing plot…': 'Пишу сюжет…', 'Naming chat…': 'Придумываю название…', 'Retry title': 'Повторить запрос названия',
    'Move earlier': 'Передвинуть выше', 'Move later': 'Передвинуть ниже',
    'Lock tag': 'Закрепить тег', 'Unlock tag': 'Открепить тег', 'Remove tag': 'Убрать тег',
    'Enabled': 'Включено', 'Language': 'Язык', 'Window size': 'Размер окна',
    'Select gender': 'Выбрать пол', 'Female': 'Женский', 'Male': 'Мужской',
    'Nonbinary': 'Небинарный', 'Other': 'Другой',
    'Cooldown in replies': 'Кулдаун в ответах', 'Characters notice the rewrite': 'Персонажи замечают перемены',
    'Model connection': 'Подключение модели', 'Current Tavern model': 'Текущая модель Tavern',
    'Connection profile': 'Профиль подключения', 'Custom endpoint': 'Свой эндпоинт',
    'Choose a profile': 'Выбрать профиль', 'API base URL': 'Базовый URL API', 'Model ID': 'ID модели',
    'API key': 'Ключ API', 'Save connection': 'Сохранить подключение', 'Key saved': 'Ключ сохранён',
    'Character can use tags': 'Персонаж может применять теги',
    'This connection needs Function Calling for character access.': 'Для доступа персонажа включи Function Calling на совместимом подключении.',
    'Clear effect history': 'Очистить историю эффектов',
    'Clear the plot and effect history for this chat?': 'Удалить сюжет и историю эффектов этого чата?',
    'Clothing': 'Одежда', 'Appearance': 'Внешность', 'Body': 'Тело', 'Mind': 'Менталка',
    'Desires': 'Желания', 'Dynamics': 'Динамика', 'Entities': 'Существа',
    'Uniforms': 'Униформа', 'Wardrobe': 'Наряды', 'Accessories': 'Аксессуары', 'Style': 'Стиль',
    'Hair': 'Волосы', 'Perception': 'Восприятие', 'Anatomy': 'Анатомия', 'Transformations': 'Превращения',
    'Physical reactions': 'Реакции тела', 'Reproduction': 'Размножение',
    'Emotion and attitude': 'Эмоции и установки', 'Perception and compulsion': 'Восприятие и внушение',
    'Identity and roles': 'Идентичность и роли', 'Acts': 'Действия', 'Attraction': 'Влечение',
    'Observation': 'Наблюдение', 'Power': 'Власть', 'Relationships': 'Отношения',
    'Visitors': 'Гости', 'Creatures': 'Существа', 'Props and constraints': 'Предметы и ограничения', 'Events': 'События',
    'Plot ready.': 'Сюжет готов.', 'Reaction queued for the next reply.': 'Реакция добавлена в ближайший ответ.',
    'Custom connection saved.': 'Подключение сохранено.',
};

const ROLES = { char: 'Character', user: 'User', both: 'Both', scene: 'Scene' };
const GENDERS = { '': 'Select gender', female: 'Female', male: 'Male', nonbinary: 'Nonbinary', other: 'Other' };
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

function option(value, text, selected) {
    return '<option value="' + escape(value) + '"' + (selected === value ? ' selected' : '') + '>' + escape(text) + '</option>';
}

function button(text, action, attrs = '', classes = '') {
    return '<button type="button" class="' + classes + '" data-action="' + action + '" ' + attrs + '>' + text + '</button>';
}

function check(text, action, value, attrs = '') {
    return '<label class="tr-check"><input type="checkbox" data-action="' + action + '" '
        + attrs + (value ? ' checked' : '') + '> ' + escape(text) + '</label>';
}

function row(label, value) {
    return '<div class="tr-row"><dt>' + escape(label) + '</dt><dd>' + value + '</dd></div>';
}

function field(label, value) {
    return '<label class="tr-field"><span>' + escape(label) + '</span>' + value + '</label>';
}

function pill(tag, action, attrs = '') {
    const count = countLabel(tag.count);
    return button('<span>' + escape(tag.label) + '</span>' + (count ? '<small>' + count + '</small>' : ''),
        action, 'data-key="' + escape(tag.id) + '" ' + attrs, 'tr-pill');
}

export function mountPanel({ view, handle, report }) {
    const launch = document.createElement('button');
    launch.className = 'tr-launch';
    launch.type = 'button';
    launch.title = 'TagRewrite';
    launch.setAttribute('aria-label', 'Open TagRewrite');
    launch.textContent = 'TR';
    document.body.append(launch);

    const panel = document.createElement('dialog');
    panel.className = 'tr-panel';
    panel.setAttribute('aria-label', 'TagRewrite');
    document.body.append(panel);
    let activeTab = 'Title';
    let mode = 'Manual';
    let sort = 'Popular';
    let search = '';
    let plotOpen = false;
    let filtersOpen = false;
    let feedback = '';
    let failed = false;
    let locale = 'en';
    const t = key => locale === 'ru' ? RU[key] ?? key : key;

    function titleContent(data) {
        const { state, messageCount, active, pending, titleBusy, plotBusy, history } = data;
        const localeTag = locale === 'ru' ? 'ru-RU' : 'en-GB';
        const date = new Date(state.createdAt);
        const timestamp = Number.isFinite(date.valueOf()) ? new Intl.DateTimeFormat(localeTag, {
            dateStyle: 'medium', timeStyle: 'short',
        }).format(date) : '—';
        const title = '<input class="tr-title-input" type="text" data-action="title" maxlength="120" value="'
            + escape(state.title) + '" placeholder="' + t('New Chat') + '" aria-label="' + t('Title') + '">';
        const titleStatus = titleBusy ? '<small>' + t('Naming chat…') + '</small>'
            : state.titleStatus === 'failed' ? button(t('Retry title'), 'retry-title') : '';
        const tags = state.selected.map(item => TAG_BY_ID.get(item.id)).filter(Boolean);
        const selected = tags.map(tag => pill(tag, 'tab', 'data-value="Tags"')).join('');
        const plan = state.plan;
        const applied = new Set(history.events.filter(event => event.planId === plan?.id).map(event => event.index));
        const plot = plan ? plan.beats.map((beat, index) => {
            const label = TAG_BY_ID.get(beat.id)?.label ?? '';
            const stateSymbol = applied.has(index) ? '✓ ' : plan.skipped.includes(index) ? '⊘ ' : '';
            return field(stateSymbol + (index + 1) + '. ' + label + ' · ' + t(ROLES[beat.target]),
                '<textarea data-action="edit-beat" data-index="' + index + '" maxlength="1600" rows="3">'
                + escape(beat.text) + '</textarea>' + (beat.trigger ? '<small>' + escape(beat.trigger) + '</small>' : ''));
        }).join('') : '<p class="tr-muted">' + t('No plot yet.') + '</p>';
        return [
            '<div class="tr-titleline">' + title + titleStatus + '</div>',
            '<dl class="tr-metadata">',
            row(t('Characters'), Object.values(state.subjects).map(subject => '<span class="tr-person">' + escape(subject.name) + '</span>').join('')),
            row(t('Tags'), '<span class="tr-num">' + tags.length + '</span> ' + selected
                + button('+', 'tab', 'data-value="Tags" aria-label="' + t('Add tags') + '"', 'tr-plus')),
            row(t('Pages'), '<span class="tr-num">' + messageCount + '</span>'),
            row(t('Uploaded'), '<time datetime="' + escape(state.createdAt) + '">' + escape(timestamp) + '</time>'),
            '</dl>',
            active.length ? '<section class="tr-active"><h3>' + t('Active rewrites') + '</h3>' + active.map(beat => {
                const tag = TAG_BY_ID.get(beat.id);
                return '<div><span>' + escape(tag.label) + ' · ' + t(ROLES[beat.target]) + '</span>'
                    + button('×', 'release', 'data-key="' + escape(beat.eventId) + '" aria-label="' + t('End effect') + '"') + '</div>';
            }).join('') + '</section>' : '',
            pending ? '<div class="tr-next"><span>' + t('Next') + ' · ' + escape(TAG_BY_ID.get(pending.beat.id)?.label)
                + (pending.wait ? ' (' + pending.wait + ')' : '') + '</span>' + button(t('Skip'), 'skip') + '</div>' : '',
            '<details class="tr-plot" data-disclosure="plot"' + (plotOpen ? ' open' : '') + '><summary>' + t('Plot') + '</summary>'
                + plot + (plan && state.selected.length ? button(plotBusy ? t('Writing plot…') : t('Regenerate Plot'), 'generate',
                    'data-value="reuse"' + (plotBusy ? ' disabled' : '')) : '') + '</details>',
        ].join('');
    }

    function filtersContent(data) {
        const { prefs } = data;
        const groups = TYPES.map(type => {
            const tags = TAGS.filter(tag => tag.type === type);
            const subtypes = [...new Set(tags.map(tag => tag.subtype))];
            return '<div class="tr-filter-group">' + check(t(type), 'filter', !prefs.filters.types.includes(type),
                'data-key="types" data-value="' + escape(type) + '"') + '<div>'
                + subtypes.map(subtype => check(t(subtype), 'filter', !prefs.filters.subtypes.includes(type + '/' + subtype),
                    'data-key="subtypes" data-value="' + escape(type + '/' + subtype) + '"')).join('') + '</div></div>';
        }).join('');
        const individual = TAGS.filter(tag => !tag.local && (!search || tag.label.includes(search.toLowerCase())));
        return '<details class="tr-filters" data-disclosure="filters"' + (filtersOpen ? ' open' : '') + '>'
            + '<summary>' + t('Types') + ' / ' + t('Subtypes') + '</summary><div class="tr-filter-grid">' + groups + '</div>'
            + '<details><summary>' + t('Individual tags') + '</summary><div class="tr-filter-grid">'
            + individual.map(tag => check(tag.label, 'filter', !prefs.filters.tags.includes(tag.id),
                'data-key="tags" data-value="' + escape(tag.id) + '"')).join('') + '</div></details></details>';
    }

    function tagsContent(data) {
        const { state, prefs, genders, plotBusy } = data;
        const solo = ['','char','user'].map(role => option(role, role ? t('Solo') + ' · ' + t(ROLES[role]) : t('Duo'), state.solo)).join('');
        const random = mode === 'Random' ? '<div class="tr-toolbar">'
            + field(t('Random tags'), '<select data-action="preference" data-key="count">'
                + [3, 4, 5, 6, 7].map(count => option(String(count), count, String(prefs.count))).join('') + '</select>')
            + button(t('Reroll Tags'), 'random', '', 'tr-accent') + '</div>' + filtersContent(data) : '';
        const list = state.selected.map((item, index) => {
            const tag = TAG_BY_ID.get(item.id);
            if (!tag) return '';
            const targets = targetsFor(tag, state, genders, false)
                .map(target => option(target, t(ROLES[target]), item.target)).join('');
            const attrs = 'data-index="' + index + '" ';
            return '<li><span>' + escape(tag.label) + '</span><select data-action="target" aria-label="'
                + t('Characters') + '" ' + attrs + '>' + targets + '</select>'
                + button('↑', 'move', attrs + 'data-value="-1" aria-label="' + t('Move earlier') + '"' + (index ? '' : ' disabled'))
                + button('↓', 'move', attrs + 'data-value="1" aria-label="' + t('Move later') + '"' + (index < state.selected.length - 1 ? '' : ' disabled'))
                + button(item.locked ? '🔒' : '◇', 'lock', attrs + 'aria-label="' + t(item.locked ? 'Unlock tag' : 'Lock tag')
                    + '" aria-pressed="' + Boolean(item.locked) + '"')
                + button('×', 'remove', attrs + 'aria-label="' + t('Remove tag') + '"') + '</li>';
        }).join('');
        const matched = TAGS.filter(tag => tag.label.includes(search.trim().toLowerCase())).sort(sort === 'Popular'
            ? (a, b) => (b.count ?? -1) - (a.count ?? -1) || a.label.localeCompare(b.label)
            : (a, b) => a.label.localeCompare(b.label));
        const catalogue = matched.map(tag => pill(tag, 'add',
            (targetsFor(tag, state, genders, false).length ? '' : 'disabled ') + 'aria-pressed="'
            + state.selected.some(item => item.id === tag.id) + '"')).join('');
        return '<div class="tr-toolbar"><div class="tr-segment">'
            + ['Manual', 'Random'].map(item => button(t(item), 'mode', 'data-value="' + item + '" aria-pressed="' + (mode === item) + '"')).join('')
            + '</div><select data-action="solo" aria-label="' + t('Solo') + '">' + solo + '</select></div>'
            + random + (list ? '<ol class="tr-selected">' + list + '</ol>' : '')
            + '<div class="tr-toolbar tr-catalog-tools"><input type="search" data-action="search" value="' + escape(search)
            + '" aria-label="' + t('Search tags') + '" placeholder="' + t('Search tags') + '">'
            + '<div class="tr-segment">' + ['Popular', 'A–Z'].map(item => button(t(item), 'sort',
                'data-value="' + item + '" aria-pressed="' + (sort === item) + '"')).join('') + '</div></div>'
            + (catalogue ? '<div class="tr-catalog">' + catalogue + '</div>' : '<p class="tr-muted tr-catalog-empty">' + t('No tags match.') + '</p>')
            + '<div class="tr-actions">' + button(plotBusy ? t('Writing plot…') : t('Generate Plot'), 'generate',
                !state.selected.length || plotBusy || data.titleBusy ? 'disabled' : '', 'tr-accent') + '</div>';
    }

    function settingsContent(data) {
        const { state, prefs, genders, profiles, toolSupported } = data;
        const settingsCheck = (label, key) => check(t(label), 'preference', prefs[key], 'data-key="' + key + '"');
        const settingsSelect = (label, key, values, current) => field(t(label),
            '<select data-action="preference" data-key="' + key + '">' + Object.entries(values)
                .map(([value, name]) => option(value, t(name), String(current))).join('') + '</select>');
        const connection = prefs.connection === 'profile'
            ? settingsSelect('Connection profile', 'profileId', Object.fromEntries([
                ['', 'Choose a profile'], ...profiles.map(profile => [profile.id, profile.name]),
            ]), prefs.profileId)
            : prefs.connection === 'custom' ? '<form data-custom class="tr-form">'
                + field(t('API base URL'), '<input type="url" name="endpoint" placeholder="https://example.com/v1" value="' + escape(prefs.endpoint) + '" required>')
                + field(t('Model ID'), '<input name="model" value="' + escape(prefs.model) + '" required>')
                + field(t('API key'), '<input type="password" name="apiKey" autocomplete="off" placeholder="' + (prefs.secretId ? t('Key saved') : '') + '">')
                + '<button type="submit" class="tr-accent">' + t('Save connection') + '</button></form>'
                : '';
        return '<div class="tr-settings">'
            + settingsCheck('Enabled', 'enabled')
            + settingsSelect('Language', 'language', { en: 'English', ru: 'Русский' }, prefs.language)
            + settingsSelect('Window size', 'scale', { 80: '80%', 90: '90%', 100: '100%', 110: '110%', 125: '125%' }, prefs.scale)
            + (state ? Object.entries(state.subjects).map(([role, subject]) => field(subject.name + ' · ' + t(ROLES[role]),
                '<select data-action="gender" data-key="' + role + '">' + Object.entries(GENDERS)
                    .map(([value, label]) => option(value, t(label), genders[role])).join('') + '</select>')).join('') : '')
            + (state ? field(t('Cooldown in replies'), '<input data-action="cooldown" type="number" min="0" max="30" value="' + state.cooldown + '">')
                + check(t('Characters notice the rewrite'), 'aware', state.aware) : '')
            + settingsSelect('Model connection', 'connection', {
                current: 'Current Tavern model', profile: 'Connection profile', custom: 'Custom endpoint',
            }, prefs.connection)
            + connection + settingsCheck('Character can use tags', 'bot')
            + (prefs.bot && !toolSupported ? '<p class="tr-muted">' + t('This connection needs Function Calling for character access.') + '</p>' : '')
            + (state ? button(t('Clear effect history'), 'clear', '', 'tr-danger') : '') + '</div>';
    }

    function rememberDetails() {
        const plot = panel.querySelector('[data-disclosure="plot"]');
        const filters = panel.querySelector('[data-disclosure="filters"]');
        if (plot) plotOpen = plot.open;
        if (filters) filtersOpen = filters.open;
    }

    function refresh({ focusSearch = false } = {}) {
        if (!panel.open) return;
        rememberDetails();
        const previousScroll = panel.querySelector('.tr-content')?.scrollTop ?? 0;
        const data = view();
        locale = data.prefs.language;
        panel.style.setProperty('--tr-scale', Number(data.prefs.scale) / 100);
        const tabs = ['Title', 'Tags', 'Settings'].map(tab => button(t(tab), 'tab',
            'data-value="' + tab + '" role="tab" aria-selected="' + (activeTab === tab) + '"')).join('');
        const content = activeTab === 'Settings' ? settingsContent(data)
            : !data.state ? '<p class="tr-muted">' + t('Open a chat to start.') + '</p>'
                : activeTab === 'Title' ? titleContent(data) : tagsContent(data);
        panel.innerHTML = '<header class="tr-header"><nav role="tablist">' + tabs + '</nav>'
            + button('×', 'close', 'aria-label="' + t('Close') + '"', 'tr-close') + '</header>'
            + '<div class="tr-content" role="tabpanel">' + content + '</div><div class="tr-status" aria-live="polite"></div>';
        panel.querySelector('.tr-content').scrollTop = previousScroll;
        setStatusText();
        if (focusSearch) {
            const input = panel.querySelector('[data-action="search"]');
            input?.focus({ preventScroll: true });
        }
    }

    function setStatusText() {
        const status = panel.querySelector('.tr-status');
        if (status) {
            status.textContent = t(feedback);
            status.classList.toggle('tr-error', failed);
        }
    }

    function status(message, error = false) {
        feedback = message;
        failed = error;
        setStatusText();
    }

    launch.addEventListener('click', () => {
        if (panel.open) return;
        panel.showModal();
        refresh();
    });
    panel.addEventListener('close', () => { rememberDetails(); status(''); launch.focus(); });
    panel.addEventListener('click', async event => {
        const control = event.target.closest('button[data-action]');
        if (!control || control.disabled) return;
        const { action, value, key, index } = control.dataset;
        if (action === 'close') { panel.close(); return; }
        status('');
        if (action === 'tab' || action === 'mode' || action === 'sort') {
            if (action === 'tab') activeTab = value;
            if (action === 'mode') mode = value;
            if (action === 'sort') sort = value;
            refresh();
            panel.querySelector('.tr-content').scrollTop = 0;
            return;
        }
        if (action === 'clear' && !globalThis.confirm(t('Clear the plot and effect history for this chat?'))) return;
        try {
            await handle(action, { key, index: Number(index), value: action === 'move' ? Number(value) : value });
            if (action === 'generate') { activeTab = 'Title'; refresh(); }
        } catch (error) { report(error); }
    });
    panel.addEventListener('input', event => {
        if (event.target.dataset.action !== 'search') return;
        search = event.target.value;
        // Update the catalogue in place so typing and native clear keep keyboard focus.
        const current = panel.querySelector('.tr-catalog, .tr-catalog-empty');
        if (!current) { refresh({ focusSearch: true }); return; }
        const holder = document.createElement('div');
        holder.innerHTML = tagsContent(view());
        const next = holder.querySelector('.tr-catalog, .tr-catalog-empty');
        if (next) current.replaceWith(next);
        else refresh({ focusSearch: true });
    });
    panel.addEventListener('change', async event => {
        const control = event.target;
        const { action, key, value, index } = control.dataset;
        if (!action || action === 'search') return;
        let next = control.type === 'checkbox' ? control.checked : control.value;
        if (action === 'filter') next = value;
        if (action === 'cooldown') next = Math.max(0, Math.min(30, Math.round(Number(next)) || 0));
        if (key === 'scale' || key === 'count') next = Number(next);
        try { await handle(action, { key, value: next, index: Number(index) }); }
        catch (error) { report(error); }
    });
    panel.addEventListener('submit', async event => {
        if (!event.target.matches('[data-custom]')) return;
        event.preventDefault();
        const data = Object.fromEntries(new FormData(event.target));
        event.target.querySelector('button').disabled = true;
        try { await handle('custom', data); }
        catch (error) { report(error); }
        finally {
            const submit = panel.querySelector('[data-custom] button');
            if (submit) submit.disabled = false;
        }
    });
    return { refresh, status };
}
