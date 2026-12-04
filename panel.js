import { TAGS, TAG_BY_ID, TYPES, countLabel } from './catalog.js';
import { targetsFor } from './engine.js';

const RU = {
    'Connect': 'Подключить', 'Connected': 'Подключено', 'Connecting…': 'Подключаю…', 'Select a model': 'Выбрать модель',
    'Model': 'Модель', 'API type': 'Тип API', 'Illustration style': 'Стиль иллюстрации',
    'This image key is saved on this device.': 'Ключ этого API сохраняется на этом устройстве.',
    'In random pool': 'В случайном выборе', 'Excluded by type or subtype': 'Отключено типом или подвидом',
    'Reset exclusions': 'Сбросить исключения', 'Character can use the app': 'Персонаж может пользоваться приложением',
    'Exclusions': 'Исключения', 'Exclude from random rolls': 'Исключить из случайного выбора', 'Done': 'Готово',
    'Roll': 'Подобрать',
    'Plot API': 'API сюжета', 'Cover API': 'API обложки', 'Widget': 'Виджет',
    'Reset positions': 'Сбросить положение',
    'Custom image model (Chat Completions)': 'Своя модель изображений (Chat Completions)',
    'Cover settings': 'Настройки обложки', 'Your plot': 'Свой сюжет',
    'Write a plot for this chat…': 'Напиши сюжет для этого чата…', 'Apply plot': 'Применить сюжет',
    'Plot saved.': 'Сюжет сохранён.', 'Cooldown': 'До следующего тега', 'Replies left': 'Осталось ответов',
    'Stopped': 'Остановлен',
    'Restore reality': 'Вернуть реальность', 'All rewrites stopped.': 'Действие магии прекращено.',
    'Shared across chats. Leave empty to use the current scene.': 'Для всех чатов. Оставь пустым, чтобы взять за основу текущую сцену.',
    'Character can use or cancel tags': 'Персонаж может применять и отменять теги',
    'Interface': 'Интерфейс', 'Story': 'История', 'Connections': 'Подключения',
    'Title': 'Титул', 'Tags': 'Теги', 'Settings': 'Настройки', 'Close': 'Закрыть',
    'New Chat': 'Новый чат', 'Open a chat to start.': 'Открой чат, чтобы начать.',
    'Cover': 'Обложка', 'Generate cover': 'Создать обложку', 'Generating cover…': 'Создаю обложку…',
    'Cover prompt': 'Описание обложки', 'Use the current scene': 'По текущей сцене',
    'Use avatar': 'Вернуть аватар', 'Cover ready.': 'Обложка готова.',
    'Cover generator': 'Генератор обложки', 'Tavern Image Generation': 'Генератор SillyTavern',
    'Characters': 'Персонажи', 'Pages': 'Страницы', 'Uploaded': 'Загружено',
    'Add tags': 'Добавить теги', 'Plot': 'Сюжет', 'Active rewrites': 'Активные изменения',
    'Next': 'Далее', 'Skip': 'Пропустить', 'End effect': 'Снять эффект',
    'Character': 'Персонаж', 'User': 'Персона', 'Both': 'Оба', 'Scene': 'Сцена',
    'Manual': 'Вручную', 'Random': 'Случайно', 'Solo': 'Соло', 'Duo': 'Вдвоём',
    'Search tags': 'Найти тег', 'Sort tags': 'Порядок тегов', 'Popular': 'Популярные', 'Types': 'Типы', 'Subtypes': 'Подвиды',
    'Reroll Tags': 'Перебросить теги', 'Random tags': 'Количество тегов', 'Individual tags': 'Отдельные теги',
    'No tags match.': 'Теги не найдены.', 'No plot yet.': 'Сюжет ещё не создан.',
    'Selected tags': 'Выбранные теги',
    'Generate Plot': 'Создать сюжет', 'Regenerate Plot': 'Пересоздать сюжет',
    'Writing plot…': 'Пишу сюжет…', 'Naming chat…': 'Придумываю название…', 'Retry title': 'Повторить запрос названия',
    'Move earlier': 'Передвинуть выше', 'Move later': 'Передвинуть ниже',
    'Lock tag': 'Закрепить тег', 'Unlock tag': 'Открепить тег', 'Remove tag': 'Убрать тег',
    'Enabled': 'Включено', 'Language': 'Язык', 'Window size': 'Размер окна', 'Widget size': 'Размер виджета',
    'Select gender': 'Выбрать пол', 'Female': 'Женщина', 'Male': 'Мужчина',
    'Nonbinary': 'Небинарный', 'Other': 'Другой',
    'Cooldown in replies': 'Кулдаун в ответах', 'Characters notice the rewrite': 'Персонажи замечают перемены',
    'Model connection': 'Подключение модели', 'Current Tavern model': 'Текущая модель Tavern',
    'Connection profile': 'Профиль подключения', 'Custom endpoint': 'Свой эндпоинт',
    'Choose a profile': 'Выбрать профиль', 'API base URL': 'Базовый URL API', 'Model ID': 'ID модели',
    'API key': 'Ключ API', 'Save connection': 'Сохранить подключение', 'Key saved': 'Ключ сохранён',
    'Character can use tags': 'Персонаж может применять теги',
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
const SIZES = {
    scale: { label: 'Window size', min: 70, max: 125, step: 5, defaultValue: 100, unit: '%' },
    widgetSize: { label: 'Widget size', min: 32, max: 96, step: 2, defaultValue: 46, unit: ' px' },
};
const escape = value => String(value ?? '').replace(/[&<>"']/g, char => ({
    '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
})[char]);

function option(value, text, selected) {
    return '<option value="' + escape(value) + '"' + (selected === value ? ' selected' : '') + '>' + escape(text) + '</option>';
}

function button(text, action, attrs = '', classes = '') {
    return '<button type="button" class="' + classes + '" data-action="' + action + '" ' + attrs + '>' + text + '</button>';
}

function row(label, value, action = '') {
    if (action) return '<div class="tr-row tr-tag-row"><dt>' + escape(label) + '</dt><dd>' + value + action + '</dd></div>';
    return '<div class="tr-row"><dt>' + escape(label) + '</dt><dd><div class="tr-row-values">' + value + '</div></dd></div>';
}

function field(label, value) {
    return '<label class="tr-field"><span>' + escape(label) + '</span>' + value + '</label>';
}

// Monochrome navigation and action icons follow the current theme and text scale.
function icon(name) {
    const paths = {
        Title: 'M3 4h11a2 2 0 0 1 2 2v12H5a2 2 0 0 1-2-2Zm3 0v14M8 8h5',
        Tags: 'M3 3h7l8 8-7 7-8-8Zm4 4h.01',
        Settings: 'M3 6h6m4 0h4M3 14h2m4 0h8M9 4v4m4-4v4M5 12v4m4-4v4M9 4h4m-4 4h4M5 12h4m-4 4h4',
        Cover: 'M3 4h14v12H3Zm0 10 5-5 3 3 2-2 4 4M13 7h.01',
        Plot: 'M4 3h12v14H4Zm3 4h6m-6 3h6m-6 3h4',
        Exclusions: 'M3 5h14M5 10h10m-7 5h4',
        Search: 'M14 9a5 5 0 1 1-10 0 5 5 0 1 1 10 0Zm-1.6 3.6L17 17',
    };
    return '<svg class="tr-icon" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="' + paths[name] + '"/></svg>';
}

function pillContent(tag) {
    const count = countLabel(tag.count);
    return '<span>' + escape(tag.label) + '</span>' + (count ? '<small>' + count + '</small>' : '');
}

function pill(tag, action, attrs = '') {
    return button(pillContent(tag), action, 'data-key="' + escape(tag.id) + '" title="' + escape(tag.label) + '" ' + attrs, 'tr-pill');
}

function sizeValue(key, value) {
    const { min, max, defaultValue } = SIZES[key];
    return Math.max(min, Math.min(max, Number(value) || defaultValue));
}

function mountConnectionDrawer(view, handle, resizeWidget, resetPositions) {
    const root = document.createElement('div');
    root.id = 'nhent-ai-extension-settings';
    root.className = 'inline-drawer';
    const connectionFields = (image = false) => `
        <label data-mode="custom"><span data-label="API base URL"></span><input name="endpoint" type="url" required class="text_pole" placeholder="https://example.com/v1"></label>
        <label data-mode="custom"><span data-label="API key"></span><input name="apiKey" type="password" autocomplete="off" class="text_pole"></label>
        ${image ? '<small data-device-note data-label="This image key is saved on this device."></small>' : ''}
        <button data-mode="profile custom" type="submit" class="menu_button" data-label="Connect"></button>
        <label data-mode="profile custom"><span data-label="Model"></span><select name="model" class="text_pole"></select></label>
        <div role="status" aria-live="polite"></div>`;
    root.innerHTML = `<button type="button" class="inline-drawer-toggle inline-drawer-header" aria-expanded="false" aria-controls="nhent-ai-connections">
        <b>NHent AI</b><span aria-hidden="true" class="inline-drawer-icon fa-solid fa-circle-chevron-down down"></span></button>
        <div class="inline-drawer-content" id="nhent-ai-connections"><label class="tr-native-enable"><input name="enabled" type="checkbox"><span data-label="Enabled"></span></label>
        <form class="tr-native-form"><h4 data-label="Plot API"></h4>
        <label><span data-label="Model connection"></span><select name="connection" class="text_pole">
        <option value="current" data-label="Current Tavern model"></option><option value="profile" data-label="Connection profile"></option>
        <option value="custom" data-label="Custom endpoint"></option></select></label>
        <label data-mode="profile"><span data-label="Connection profile"></span><select name="profileId" class="text_pole"></select></label>
        ${connectionFields()}</form><form class="tr-native-form"><h4 data-label="Cover API"></h4>
        <label><span data-label="API type"></span><select name="apiType" class="text_pole"><option value="chat">OpenAI · Chat Completions</option>
        <option value="images">OpenAI · Images</option><option value="gemini">Gemini · generateContent</option></select></label>
        ${connectionFields(true)}
        <label><span data-label="Cover prompt"></span><textarea name="coverPrompt" class="text_pole" rows="5" maxlength="16000"></textarea></label>
        <label><span data-label="Illustration style"></span><textarea name="coverStyle" class="text_pole" rows="4" maxlength="16000"></textarea></label></form>
        <section class="tr-native-form"><h4 data-label="Widget"></h4><label><span data-label="Widget size"></span>
        <span class="tr-native-size"><input type="range" name="widgetSize" min="${SIZES.widgetSize.min}" max="${SIZES.widgetSize.max}" step="${SIZES.widgetSize.step}"><output></output></span></label>
        <button type="button" class="menu_button" data-label="Reset positions"></button></section></div>`;
    const header = root.querySelector('.inline-drawer-header');
    const [plotForm, coverForm] = root.querySelectorAll('form');
    const controls = plotForm.elements;
    const imageControls = coverForm.elements;
    const sizeSlider = root.querySelector('[name="widgetSize"]');
    const sizeOutput = root.querySelector('output');
    root.querySelector('[data-label="Reset positions"]').addEventListener('click', resetPositions);
    let locale;
    let profileOptions;
    const translate = key => locale === 'ru' ? RU[key] ?? key : key;

    const enabled = root.querySelector('[name="enabled"]');
    let busy = false;
    function sync(data) {
        const { prefs, profiles, coverPrompt, coverStyle } = data;
        locale = prefs.language;
        for (const node of root.querySelectorAll('[data-label]')) node.textContent = translate(node.dataset.label);
        const options = option('', translate('Choose a profile'), '') + profiles.map(profile => option(profile.id, profile.name)).join('');
        if (profileOptions !== options) { controls.profileId.innerHTML = options; profileOptions = options; }
        controls.profileId.value = prefs.profileId ?? '';
        controls.connection.value = prefs.connection;
        enabled.checked = Boolean(prefs.enabled);
        controls.connection.disabled = imageControls.apiType.disabled = busy;
        imageControls.apiType.value = coverForm.dataset.draftType ?? prefs.imageConnection?.type ?? 'chat';
        syncForm(plotForm, prefs.connection, prefs.connection === 'profile' ? prefs.profileConnections?.[prefs.profileId] ?? {} : prefs);
        syncForm(coverForm, 'custom', prefs.imageConnection ?? {});
        sizeSlider.value = sizeValue('widgetSize', prefs.widgetSize);
        sizeOutput.value = sizeSlider.value + ' px';
        for (const [field, value] of [[imageControls.coverPrompt, coverPrompt], [imageControls.coverStyle, coverStyle]]) {
            if (document.activeElement !== field && field.value !== value) field.value = value ?? '';
        }
    }

    function syncForm(form, mode, config) {
        const fields = form.elements;
        for (const node of form.querySelectorAll('[data-mode]')) {
            node.hidden = !node.dataset.mode.split(' ').includes(mode);
            const control = node.matches('button') ? node : node.querySelector('input,select');
            control.disabled = node.hidden || busy;
        }
        if (form.dataset.modeSelected !== mode) {
            fields.apiKey.value = '';
            form.querySelector('[role="status"]').textContent = '';
            form.dataset.modeSelected = mode;
        }
        if (fields.endpoint.value === fields.endpoint.defaultValue) fields.endpoint.value = config.endpoint ?? '';
        fields.endpoint.defaultValue = config.endpoint ?? '';
        const same = mode === 'profile' || (fields.endpoint.value === (config.endpoint ?? '') && !fields.apiKey.value
            && (!fields.apiType || fields.apiType.value === (config.type ?? 'chat')));
        const list = same ? config.models ?? (config.model ? [config.model] : []) : [];
        const html = option('', translate('Select a model'), '') + list.map(id => option(id, id)).join('');
        if (fields.model.dataset.options !== html) {
            fields.model.innerHTML = html;
            fields.model.dataset.options = html;
        }
        fields.model.value = same ? config.model ?? '' : '';
        fields.model.disabled = !list.length || busy || mode === 'current';
        fields.apiKey.placeholder = same && (config.secretId || config.deviceKeyId) ? translate('Key saved') : '';
        if (fields.apiType) form.querySelector('[data-device-note]').hidden = fields.apiType.value === 'chat';
        form.querySelector('[type="submit"]').disabled ||= mode === 'profile' && !fields.profileId.value;
    }

    function attach() {
        const host = document.getElementById('extensions_settings') || document.getElementById('extensions_settings2');
        if (!host) return false;
        host.append(root);
        sync(view());
        return true;
    }
    if (!attach()) {
        const observer = new MutationObserver(() => { if (attach()) observer.disconnect(); });
        observer.observe(document.body, { childList: true, subtree: true });
    }
    header.addEventListener('click', () => {
        header.setAttribute('aria-expanded', String(header.getAttribute('aria-expanded') !== 'true'));
        sync(view());
    });
    root.addEventListener('change', async ({ target }) => {
        const form = target.form;
        if (target.name === 'apiType') {
            coverForm.dataset.draftType = target.value;
            imageControls.apiKey.value = '';
            coverForm.querySelector('[role="status"]').textContent = '';
            sync(view());
            return;
        }
        try {
            if (target.name === 'model') {
                await handle('choose-model', { value: target.value, mode: form === coverForm ? 'image' : controls.connection.value, profileId: controls.profileId.value });
            } else if (['connection', 'profileId', 'widgetSize', 'enabled'].includes(target.name)) {
                const value = target === enabled ? target.checked : target === sizeSlider ? Number(target.value) : target.value;
                await handle('preference', { key: target.name, value });
                if (target.name === 'profileId') plotForm.querySelector('[role="status"]').textContent = '';
            } else return;
            sync(view());
        } catch (error) { (form ?? plotForm).querySelector('[role="status"]').textContent = error.message; }
    });
    root.addEventListener('input', ({ target }) => {
        if (target === sizeSlider) {
            sizeOutput.value = sizeSlider.value + ' px';
            resizeWidget(sizeSlider.value);
        } else if (target.name === 'endpoint' || target.name === 'apiKey') {
            if (target.name === 'endpoint') target.form.elements.apiKey.value = '';
            target.form.querySelector('[role="status"]').textContent = '';
            sync(view());
        } else if (target === imageControls.coverPrompt || target === imageControls.coverStyle) {
            void handle(target === imageControls.coverStyle ? 'cover-style' : 'cover-prompt', { value: target.value });
        }
    });
    root.addEventListener('submit', async event => {
        event.preventDefault();
        if (busy) return;
        const form = event.target;
        const fields = form.elements;
        const mode = form === coverForm ? 'image' : controls.connection.value;
        if (mode === 'current') return;
        const status = form.querySelector('[role="status"]');
        busy = true;
        sync(view());
        for (const node of [controls.connection, controls.profileId, imageControls.apiType]) node.disabled = true;
        status.textContent = translate('Connecting…');
        try {
            await handle('connect', { mode, profileId: controls.profileId.value, type: imageControls.apiType.value,
                endpoint: fields.endpoint.value, apiKey: fields.apiKey.value });
            fields.apiKey.value = '';
            if (mode !== 'profile') fields.endpoint.value = (mode === 'image' ? view().prefs.imageConnection : view().prefs).endpoint;
            status.textContent = translate('Connected');
        } catch (error) { status.textContent = error.message; }
        finally {
            busy = false;
            controls.connection.disabled = imageControls.apiType.disabled = false;
            sync(view());
        }
    });
    return data => { if (root.isConnected && header.getAttribute('aria-expanded') === 'true') sync(data); };
}

function enableDrag(element, storageKey, canStart, initial = null) {
    let position;
    try { position = JSON.parse(localStorage.getItem(storageKey)); } catch { /* Storage may be disabled. */ }
    if (![position?.x, position?.y].every(v => Number.isFinite(v) && v >= 0 && v <= 1)) position = initial;
    let gesture;
    let suppressClick = false;
    function bounds() {
        const viewport = window.visualViewport;
        const rect = element.getBoundingClientRect();
        const style = getComputedStyle(element);
        const inset = side => Math.max(8, parseFloat(style.getPropertyValue('--tr-safe-' + side)) || 0);
        const left = inset('left'), top = inset('top');
        return { left: (viewport?.offsetLeft ?? 0) + left, top: (viewport?.offsetTop ?? 0) + top,
            dx: Math.max(0, (viewport?.width || window.innerWidth) - rect.width - left - inset('right')),
            dy: Math.max(0, (viewport?.height || window.innerHeight) - rect.height - top - inset('bottom')) };
    }
    const clamp = value => Math.max(0, Math.min(1, value));
    function restore() {
        if (!position || !element.getClientRects().length) return;
        element.classList.add('tr-floating');
        const area = bounds();
        element.style.left = area.left + clamp(position.x) * area.dx + 'px';
        element.style.top = area.top + clamp(position.y) * area.dy + 'px';
    }
    element.addEventListener('pointerdown', event => {
        if (!event.isPrimary || event.button !== 0 || !canStart(event.target)) return;
        suppressClick = false;
        const rect = element.getBoundingClientRect();
        gesture = { id: event.pointerId, x: event.clientX, y: event.clientY,
            grabX: (event.clientX - rect.left) / rect.width, grabY: event.clientY - rect.top, moved: false };
        element.setPointerCapture(event.pointerId);
    });
    element.addEventListener('pointermove', event => {
        if (gesture?.id !== event.pointerId) return;
        if (!gesture.moved && Math.hypot(event.clientX - gesture.x, event.clientY - gesture.y) < 6) return;
        gesture.moved = true;
        element.classList.add('tr-floating');
        const area = bounds();
        position = {
            x: area.dx ? clamp((event.clientX - gesture.grabX * element.getBoundingClientRect().width - area.left) / area.dx) : 0.5,
            y: area.dy ? clamp((event.clientY - gesture.grabY - area.top) / area.dy) : 0.5,
        };
        restore();
    });
    function finish(event) {
        if (gesture?.id !== event.pointerId) return;
        suppressClick = gesture.moved;
        if (gesture.moved) {
            try { localStorage.setItem(storageKey, JSON.stringify(position)); } catch { /* Keep the in-memory position. */ }
        }
        gesture = null;
    }
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture']) element.addEventListener(type, finish);
    element.addEventListener('click', event => {
        if (suppressClick && event.detail) {
            suppressClick = false;
            event.preventDefault();
            event.stopImmediatePropagation();
        }
    }, true);
    function reset() {
        position = initial;
        element.classList.remove('tr-floating');
        element.style.removeProperty('left');
        element.style.removeProperty('top');
        try { localStorage.removeItem(storageKey); } catch { /* The in-memory reset still applies. */ }
        restore();
    }
    return { restore, reset };
}

export function mountPanel({ view, handle, report }) {
    const launch = document.createElement('button');
    launch.className = 'tr-launch';
    launch.type = 'button';
    launch.title = 'NHent AI';
    launch.setAttribute('aria-label', 'Open NHent AI');
    launch.innerHTML = '<span class="tr-widget-mark" aria-hidden="true"></span>';
    document.body.append(launch);

    const panel = document.createElement('dialog');
    panel.className = 'tr-panel';
    panel.setAttribute('aria-label', 'NHent AI');
    document.body.append(panel);
    const widgetDrag = enableDrag(launch, 'nhent-ai.widget-position', () => true, { x: 0.96, y: 0.77 });
    const panelDrag = enableDrag(panel, 'nhent-ai.panel-position', target => target.closest('.tr-brandbar') && !target.closest('button'));
    const refreshConnections = mountConnectionDrawer(view, handle, value => adjustSize('widgetSize', value), () => {
        widgetDrag.reset();
        panelDrag.reset();
    });
    let activeTab = 'Title';
    let mode = 'Manual';
    let sort = 'Popular';
    let search = '';
    let plotOpen = false;
    let selectionOpen = false;
    let redrawPending = false;
    let feedback = '';
    let failed = false;
    let locale = 'en';
    const t = key => locale === 'ru' ? RU[key] ?? key : key;

    function adjustSize(key, value) {
        const size = sizeValue(key, value);
        const property = key === 'scale' ? '--tr-scale' : '--tr-widget-size';
        const unit = key === 'scale' ? String(size / 100) : size + 'px';
        const element = key === 'widgetSize' ? launch : panel;
        element.style.setProperty(property, unit);
        if (key === 'widgetSize') widgetDrag.restore();
        else panelDrag.restore();
        const output = panel.querySelector('[data-size-output="' + key + '"]');
        if (output) output.value = size + SIZES[key].unit;
    }

    function titleContent(data) {
        const { state, messageCount, active, pending, clock, titleBusy, plotBusy, history } = data;
        const localeTag = locale === 'ru' ? 'ru-RU' : 'en-GB';
        const date = new Date(state.createdAt);
        const timestamp = Number.isFinite(date.valueOf()) ? new Intl.DateTimeFormat(localeTag, {
            dateStyle: 'medium', timeStyle: 'short',
        }).format(date) : '—';
        const title = '<label class="tr-title-edit"><textarea class="tr-title-input" rows="1" data-action="title" maxlength="120" placeholder="'
            + t('New Chat') + '" aria-label="' + t('Title') + '">' + escape(state.title) + '</textarea>'
            + '<span aria-hidden="true">✎</span></label>';
        const titleStatus = titleBusy ? '<small>' + t('Naming chat…') + '</small>'
            : state.titleStatus === 'failed' ? button(t('Retry title'), 'retry-title') : '';
        const tags = state.selected.map(item => TAG_BY_ID.get(item.id)).filter(Boolean);
        const selected = tags.map(tag => '<span class="tr-pill tr-pill-static">' + pillContent(tag) + '</span>').join('');
        const cover = data.coverUrl ? '<img class="tr-cover" src="' + escape(data.coverUrl) + '" alt="">' : '';
        const plan = state.plan;
        const applied = new Set(history.events.filter(event => event.planId === plan?.id).map(event => event.index));
        const plot = plan ? plan.beats.map((beat, index) => {
            const label = TAG_BY_ID.get(beat.id)?.label ?? '';
            const stateSymbol = applied.has(index) ? '✓ ' : plan.skipped.includes(index) ? '⊘ ' : '';
            return field(stateSymbol + (index + 1) + '. ' + label + ' · ' + t(ROLES[beat.target]),
                '<textarea data-action="edit-beat" data-index="' + index + '" maxlength="1600" rows="3">'
                + escape(beat.text) + '</textarea>' + (beat.trigger ? '<small>' + escape(beat.trigger) + '</small>' : '')
                + (beat.cooldown ? '<small>' + t('Cooldown') + ' · ' + beat.cooldown + '</small>' : ''));
        }).join('') : '';
        const hasEffects = active.length || clock || pending || data.canStop;
        return [
            '<section class="tr-title-card"><div class="tr-title-hero">' + cover + '<div class="tr-titleline">'
                + title + titleStatus + '</div></div>',
            '<dl class="tr-metadata">',
            row(t('Characters'), Object.values(state.subjects).map(subject => '<span class="tr-person">' + escape(subject.name) + '</span>').join('')),
            row(t('Tags'), selected || '<span class="tr-num">0</span>',
                button('+', 'tab', 'data-value="Tags" aria-label="' + t('Add tags') + '"', 'tr-plus')),
            row(t('Pages'), '<span class="tr-num">' + messageCount + '</span>'),
            row(t('Uploaded'), '<time datetime="' + escape(state.createdAt) + '" title="' + escape(timestamp) + '">' + escape(timestamp) + '</time>'),
            '</dl></section>',
            hasEffects ? '<div class="tr-effects-card">' : '',
            active.length ? '<section class="tr-active"><h3>' + t('Active rewrites') + '</h3>' + active.map(beat => {
                const tag = TAG_BY_ID.get(beat.id);
                return '<div><span>' + escape(tag.label) + ' · ' + t(ROLES[beat.target]) + '</span>'
                    + button('×', 'release', 'data-key="' + escape(beat.eventId) + '" aria-label="' + t('End effect') + '"') + '</div>';
            }).join('') + '</section>' : '',
            (clock || pending) ? '<section class="tr-timing">' + (pending ? '<div class="tr-next"><span>' + t('Next') + ' · ' + escape(TAG_BY_ID.get(pending.beat.id)?.label)
                + '</span>' + button(t('Skip'), 'skip') + '</div>' : '')
                + (clock ? '<label class="tr-clock"><span>' + escape(TAG_BY_ID.get(clock.id)?.label) + ' · ' + t('Replies left') + '</span><strong>' + clock.remaining
                    + ' / ' + clock.total + '</strong><progress aria-label="' + t('Cooldown') + '" value="' + clock.remaining
                    + '" max="' + clock.total + '"></progress></label>' : '') + '</section>' : '',
            data.canStop ? button(t('Restore reality'), 'cancel-all', '', 'tr-stop') : '',
            hasEffects ? '</div>' : '',
            '<details class="tr-plot" data-disclosure="plot"' + (plotOpen ? ' open' : '') + '><summary>' + icon('Plot') + t('Plot')
                + (plan?.cancelled ? ' · ' + t('Stopped') : '') + '</summary>'
                + field(t('Your plot'), '<textarea data-action="plot-draft" rows="4" maxlength="8000" placeholder="' + t('Write a plot for this chat…') + '">' + escape(state.plotDraft ?? '') + '</textarea>')
                + button(t('Apply plot'), 'apply-plot', '', 'tr-accent') + plot + (plan && state.selected.length ? button(plotBusy ? t('Writing plot…') : t('Regenerate Plot'), 'generate',
                    'data-value="reuse"' + (plotBusy ? ' disabled' : '')) : '') + '</details>',
        ].join('');
    }

    const exclusions = document.createElement('dialog');
    exclusions.className = 'tr-panel tr-exclusions';
    exclusions.setAttribute('aria-labelledby', 'tr-exclusions-title');
    document.body.append(exclusions);
    const rollTags = TAGS.filter(tag => !tag.local).sort((a, b) => a.label.localeCompare(b.label));
    const scopes = { tags: 'Tags', types: 'Types', subtypes: 'Subtypes' };
    let scope = 'tags';

    function updatePoolCount(filters) {
        const enabled = rollTags.filter(tag => !filters.tags.includes(tag.id) && !filters.types.includes(tag.type)
            && !filters.subtypes.includes(tag.type + '/' + tag.subtype)).length;
        exclusions.querySelector('.tr-reset-filters').disabled = !Object.values(filters).some(values => values.length);
        exclusions.querySelector('output').value = enabled + ' / ' + rollTags.length;
    }

    function renderExclusions() {
        const { filters } = view().prefs;
        const searchField = exclusions.querySelector('input[type="search"]');
        searchField.parentElement.hidden = scope !== 'tags';
        const query = searchField.value.trim().toLowerCase();
        const choice = (value, content, inherited = false) => '<button type="button" class="tr-pill" data-filter="' + escape(value)
            + '" aria-pressed="' + !(inherited || filters[scope].includes(value)) + '"'
            + (inherited ? ' disabled title="' + t('Excluded by type or subtype') + '"' : '') + '>' + content + '</button>';
        let rows;
        if (scope === 'tags') {
            rows = rollTags.filter(tag => tag.label.includes(query)).map(tag =>
                choice(tag.id, pillContent(tag), filters.types.includes(tag.type) || filters.subtypes.includes(tag.type + '/' + tag.subtype))).join('');
        } else if (scope === 'types') {
            rows = TYPES.map(type => choice(type, '<span>' + escape(t(type)) + '</span>')).join('');
        } else {
            rows = TYPES.map(type => {
                const subtypes = new Set(rollTags.filter(tag => tag.type === type).map(tag => tag.subtype));
                return '<h4>' + escape(t(type)) + '</h4>' + [...subtypes].map(subtype =>
                    choice(type + '/' + subtype, '<span>' + escape(t(subtype)) + '</span>', filters.types.includes(type))).join('');
            }).join('');
        }
        exclusions.querySelector('.tr-exclusion-list').innerHTML = rows || '<p>' + t('No tags match.') + '</p>';
        updatePoolCount(filters);
        for (const control of exclusions.querySelectorAll('[data-scope]')) {
            control.setAttribute('aria-pressed', String(control.dataset.scope === scope));
        }
    }

    function openExclusions() {
        scope = 'tags';
        exclusions.style.setProperty('--tr-scale', panel.style.getPropertyValue('--tr-scale'));
        exclusions.innerHTML = '<header>' + icon('Exclusions') + '<h3 id="tr-exclusions-title" tabindex="-1" autofocus>' + t('Exclusions') + '</h3>'
            + '<button type="button" class="tr-done">' + t('Done') + '</button></header>'
            + '<div class="tr-exclusion-scopes">' + Object.entries(scopes).map(([key, label]) =>
                '<button type="button" data-scope="' + key + '">' + t(label) + '</button>').join('') + '</div>'
            + '<label class="tr-search">' + icon('Search') + '<input type="search" placeholder="' + t('Search tags') + '" aria-label="' + t('Search tags') + '"></label>'
            + '<div class="tr-exclusion-list"></div><footer><button type="button" class="tr-reset-filters">' + t('Reset exclusions') + '</button><span>' + t('In random pool') + '</span><output aria-label="' + t('In random pool') + '"></output></footer>';
        renderExclusions();
        exclusions.showModal();
    }
    exclusions.addEventListener('click', async event => {
        if (event.target.closest('.tr-done')) { exclusions.close(); return; }
        if (event.target.closest('.tr-reset-filters')) {
            try { await handle('reset-filters'); renderExclusions(); }
            catch (error) { report(error); }
            return;
        }
        const tag = event.target.closest('[data-filter]');
        if (tag && !tag.disabled) {
            const key = scope;
            const value = tag.dataset.filter;
            try {
                await handle('filter', { key, value });
                const { filters } = view().prefs;
                tag.setAttribute('aria-pressed', String(!filters[key].includes(value)));
                updatePoolCount(filters);
            } catch (error) { renderExclusions(); report(error); }
            return;
        }
        const control = event.target.closest('[data-scope]');
        if (!control) return;
        scope = control.dataset.scope;
        renderExclusions();
        exclusions.querySelector('.tr-exclusion-list').scrollTop = 0;
    });
    exclusions.addEventListener('input', event => {
        if (event.target.type === 'search') renderExclusions();
    });
    exclusions.addEventListener('close', () => panel.querySelector('[data-action="exclusions"]')?.focus({ preventScroll: true }));

    function tagsContent(data) {
        const { state, prefs, genders } = data;
        const solo = ['','char','user'].map(role => option(role, role ? t('Solo') + ' · ' + t(ROLES[role]) : t('Duo'), state.solo)).join('');
        const random = mode === 'Random' ? '<div class="tr-toolbar tr-roll-tools"><select data-action="preference" data-key="count" aria-label="' + t('Random tags') + '">'
            + [3, 4, 5, 6, 7].map(count => option(String(count), count + (locale === 'ru' ? (count < 5 ? ' тега' : ' тегов') : ' tags'), String(prefs.count))).join('')
            + '</select>' + button(t('Roll'), 'random', '', 'tr-accent')
            + button(t('Exclusions'), 'exclusions', 'aria-haspopup="dialog"') + '</div>' : '';
        const list = state.selected.map((item, index) => {
            const tag = TAG_BY_ID.get(item.id);
            if (!tag) return '';
            const targets = targetsFor(tag, state, genders, false)
                .map(target => option(target, t(ROLES[target]), item.target)).join('');
            const attrs = 'data-index="' + index + '" ';
            return '<li><div class="tr-selection-main"><span>' + escape(tag.label) + '</span><select data-action="target" aria-label="'
                + t('Characters') + '" ' + attrs + '>' + targets + '</select>'
                + '</div><div class="tr-selection-controls">'
                + button('↑', 'move', attrs + 'data-value="-1" aria-label="' + t('Move earlier') + '"' + (index ? '' : ' disabled'))
                + button('↓', 'move', attrs + 'data-value="1" aria-label="' + t('Move later') + '"' + (index < state.selected.length - 1 ? '' : ' disabled'))
                + button(item.locked ? '🔒' : '◇', 'lock', attrs + 'aria-label="' + t(item.locked ? 'Unlock tag' : 'Lock tag')
                    + '" aria-pressed="' + Boolean(item.locked) + '"')
                + button('×', 'remove', attrs + 'aria-label="' + t('Remove tag') + '"') + '</div></li>';
        }).join('');
        const matched = TAGS.filter(tag => tag.label.includes(search.trim().toLowerCase())).sort(sort === 'Popular'
            ? (a, b) => (b.count ?? -1) - (a.count ?? -1) || a.label.localeCompare(b.label)
            : (a, b) => a.label.localeCompare(b.label));
        const catalogue = matched.map(tag => pill(tag, 'add',
            (targetsFor(tag, state, genders, false).length ? '' : 'disabled ') + 'aria-pressed="'
            + state.selected.some(item => item.id === tag.id) + '"')).join('');
        return '<div class="tr-toolbar tr-mode-toolbar"><div class="tr-segment">'
            + ['Manual', 'Random'].map(item => button(t(item), 'mode', 'data-value="' + item + '" aria-pressed="' + (mode === item) + '"')).join('')
            + '</div><select data-action="solo" aria-label="' + t('Solo') + '">' + solo + '</select></div>'
            + random + (list ? '<details class="tr-selection" data-disclosure="selection"' + (selectionOpen ? ' open' : '') + '>'
                + '<summary>' + t('Selected tags') + ' <span class="tr-num">' + state.selected.length + '</span></summary>'
                + '<ol class="tr-selected">' + list + '</ol></details>' : '')
            + '<div class="tr-toolbar tr-catalog-tools"><label class="tr-search">' + icon('Search') + '<input type="search" data-action="search" value="' + escape(search)
            + '" aria-label="' + t('Search tags') + '" placeholder="' + t('Search tags') + '"></label>'
            + '<select class="tr-sort" aria-label="' + t('Sort tags') + '" data-action="sort">'
            + ['Popular', 'A–Z'].map(item => option(item, t(item), sort)).join('') + '</select></div>'
            + (catalogue ? '<div class="tr-catalog">' + catalogue + '</div>' : '<p class="tr-muted tr-catalog-empty">' + t('No tags match.') + '</p>');
    }

    function settingsContent(data) {
        const { state, prefs, genders, coverBusy } = data;
        const setting = (label, control) => '<label class="tr-setting-row"><span>' + t(label)
            + '</span><span class="tr-setting-value">' + control + '</span></label>';
        const settingsCheck = (label, action, value, key = '') => setting(label,
            '<input type="checkbox" data-action="' + action + '" data-key="' + key + '"' + (value ? ' checked' : '') + '>');
        const settingsSelect = (label, key, values, current) => setting(label,
            '<select data-action="preference" data-key="' + key + '">' + Object.entries(values)
                .map(([value, name]) => option(value, t(name), String(current))).join('') + '</select>');
        const sizes = Object.entries(SIZES).map(([key, spec]) => {
            const value = sizeValue(key, prefs[key]);
            return setting(spec.label, '<span class="tr-range-control">'
                + '<input type="range" min="' + spec.min + '" max="' + spec.max + '" step="' + spec.step
                + '" value="' + value + '" data-action="preference" data-key="' + key + '" aria-label="' + t(spec.label) + '">'
                + '<output data-size-output="' + key + '">' + value + spec.unit + '</output></span>');
        }).join('');
        const participants = state ? '<div class="tr-gender-grid">' + Object.entries(state.subjects).map(([role, subject]) => {
            const current = Object.hasOwn(GENDERS, genders[role]) ? genders[role] : '';
            const choices = ['male', 'female', 'nonbinary', ...(current === 'other' ? ['other'] : [])];
            return '<div class="tr-gender-profile" role="group" aria-label="' + t(ROLES[role]) + '">'
                + '<div class="tr-gender-label"><span>' + t(ROLES[role]) + '</span><strong>' + escape(subject.name) + '</strong></div>'
                + '<details class="tr-gender-picker"><summary data-gender-summary data-key="' + role
                + '" data-gender="' + current + '">' + t(GENDERS[current]) + '</summary>'
                + '<div class="tr-gender-options">' + choices.map(value => button(t(GENDERS[value]), 'gender',
                    'data-key="' + role + '" data-value="' + value + '" data-gender="' + value
                        + '" aria-pressed="' + (current === value) + '"')).join('')
                + '</div></details></div>';
        }).join('') + '</div>' : '';
        const group = (name, controls) => '<section class="tr-setting-group"><h3>' + t(name)
            + '</h3><div class="tr-setting-list">' + controls + '</div></section>';
        return '<div class="tr-settings">' + participants
            + group('Interface', settingsCheck('Enabled', 'preference', prefs.enabled, 'enabled')
            + settingsSelect('Language', 'language', { en: 'English', ru: 'Русский' }, prefs.language)
            + sizes)
            + group('Story', settingsCheck('Character can use the app', 'preference', prefs.bot, 'bot')
            + (state ? settingsCheck('Characters notice the rewrite', 'aware', state.aware) : ''))
            + (state ? group('Cover', '<div class="tr-cover-actions">'
                + button(t(coverBusy ? 'Generating cover…' : 'Generate cover'), 'generate-cover', coverBusy ? 'disabled' : '', 'tr-accent')
                + (state.cover ? button(t('Use avatar'), 'reset-cover', coverBusy ? 'disabled' : '') : '') + '</div>') : '')
            + (state ? button(t('Clear effect history'), 'clear', '', 'tr-danger') : '') + '</div>';
    }

    function rememberDetails() {
        const plot = panel.querySelector('[data-disclosure="plot"]');
        const selected = panel.querySelector('[data-disclosure="selection"]');
        if (plot) plotOpen = plot.open;
        if (selected) selectionOpen = selected.open;
    }

    function editingText() {
        const field = document.activeElement;
        return panel.contains(field) && field.matches('textarea, input:not([type="checkbox"], [type="range"])');
    }

    function refresh({ force = false } = {}) {
        const data = view();
        refreshConnections(data);
        launch.hidden = !data.prefs.enabled;
        if (launch.hidden && panel.open) panel.close();
        if (!launch.hidden) widgetDrag.restore();
        if (!panel.open) return;
        if (!force && editingText()) {
            redrawPending = true;
            return;
        }
        redrawPending = false;
        rememberDetails();
        const previousScroll = panel.querySelector('.tr-content')?.scrollTop ?? 0;
        locale = data.prefs.language;
        adjustSize('scale', data.prefs.scale);
        adjustSize('widgetSize', data.prefs.widgetSize);
        const tabs = ['Title', 'Tags', 'Settings'].map(tab => button(icon(tab) + t(tab), 'tab',
            'data-value="' + tab + '" role="tab" aria-selected="' + (activeTab === tab) + '"')).join('');
        const content = activeTab === 'Settings' ? settingsContent(data)
            : !data.state ? '<p class="tr-muted">' + t('Open a chat to start.') + '</p>'
                : activeTab === 'Title' ? titleContent(data) : tagsContent(data);
        const action = activeTab === 'Tags' && data.state
            ? '<div class="tr-dock-action">' + button(data.plotBusy ? t('Writing plot…')
                : t('Generate Plot') + '<span class="tr-dock-count" aria-hidden="true">' + data.state.selected.length + '</span>',
                'generate', !data.state.selected.length || data.plotBusy || data.titleBusy ? 'disabled' : '', 'tr-accent') + '</div>'
            : '';
        panel.innerHTML = '<header class="tr-header"><div class="tr-brandbar"><span class="tr-brand"><span class="tr-mark" aria-hidden="true">N</span>NHent <span>AI</span></span>'
            + button('×', 'close', 'aria-label="' + t('Close') + '"', 'tr-close') + '</div><nav role="tablist">' + tabs + '</nav></header>'
            + '<div class="tr-content" role="tabpanel">' + content + '</div>'
            + '<footer class="tr-dock"><div class="tr-status" aria-live="polite"></div>' + action + '</footer>';
        panel.querySelector('.tr-content').scrollTop = previousScroll;
        setStatusText();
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

    function fitViewport() {
        const viewport = window.visualViewport;
        if (viewport) {
            panel.style.setProperty('--tr-viewport-height', viewport.height + 'px');
            panel.style.setProperty('--tr-viewport-bottom', Math.max(0, window.innerHeight - viewport.height - viewport.offsetTop) + 'px');
        }
        widgetDrag.restore();
        panelDrag.restore();
    }

    window.addEventListener('resize', fitViewport);
    window.addEventListener('pageshow', fitViewport);
    window.addEventListener('orientationchange', () => requestAnimationFrame(fitViewport));
    window.visualViewport?.addEventListener('resize', fitViewport);
    window.visualViewport?.addEventListener('scroll', fitViewport);
    launch.addEventListener('click', () => {
        if (panel.open) return;
        panel.showModal();
        fitViewport();
        refresh();
    });
    panel.addEventListener('close', () => { if (exclusions.open) exclusions.close(); rememberDetails(); status(''); launch.focus(); });
    panel.addEventListener('focusout', () => {
        if (redrawPending) setTimeout(() => refresh(), 0);
    });
    panel.addEventListener('click', async event => {
        const control = event.target.closest('button[data-action]');
        if (!control || control.disabled) return;
        const { action, value, key, index } = control.dataset;
        if (action === 'close') { panel.close(); return; }
        if (action === 'exclusions') { openExclusions(); return; }
        status('');
        if (action === 'tab' || action === 'mode') {
            if (action === 'tab') activeTab = value;
            if (action === 'mode') mode = value;
            refresh({ force: true });
            panel.querySelector('.tr-content').scrollTop = 0;
            if (action === 'tab') panel.querySelector('[aria-selected="true"]')?.focus({ preventScroll: true });
            return;
        }
        if (action === 'clear' && !globalThis.confirm(t('Clear the plot and effect history for this chat?'))) return;
        try {
            await handle(action, { key, index: Number(index), value: action === 'move' ? Number(value) : value });
            if (action === 'gender') {
                panel.querySelector('[data-gender-summary][data-key="' + key + '"]')?.focus({ preventScroll: true });
            }
            if (action === 'generate') {
                activeTab = 'Title';
                refresh({ force: true });
                panel.querySelector('.tr-content').scrollTop = 0;
                panel.querySelector('[aria-selected="true"]')?.focus({ preventScroll: true });
            }
        } catch (error) { report(error); }
    });
    panel.addEventListener('input', event => {
        const { target } = event;
        const { action, key, index } = target.dataset;
        if (['title', 'edit-beat', 'plot-draft'].includes(action)) {
            void handle(action, { index: Number(index), value: target.value }).catch(report);
            return;
        }
        if (target.type === 'range' && Object.hasOwn(SIZES, key)) {
            adjustSize(key, target.value);
            return;
        }
        if (action !== 'search') return;
        search = target.value;
        // Update the catalogue in place so typing and native clear keep keyboard focus.
        const current = panel.querySelector('.tr-catalog, .tr-catalog-empty');
        if (!current) return;
        const holder = document.createElement('div');
        holder.innerHTML = tagsContent(view());
        const next = holder.querySelector('.tr-catalog, .tr-catalog-empty');
        if (next) current.replaceWith(next);
    });
    panel.addEventListener('change', async event => {
        const control = event.target;
        const { action, key, value, index } = control.dataset;
        if (!action || ['search', 'title', 'edit-beat', 'plot-draft'].includes(action)) return;
        if (action === 'sort') {
            sort = control.value;
            refresh({ force: true });
            panel.querySelector('[data-action="sort"]')?.focus({ preventScroll: true });
            return;
        }
        let next = control.type === 'checkbox' ? control.checked : control.value;
        if (Object.hasOwn(SIZES, key)) next = sizeValue(key, next);
        if (key === 'count') next = Number(next);
        try { await handle(action, { key, value: next, index: Number(index) }); }
        catch (error) { report(error); }
    });
    const prefs = view().prefs;
    launch.hidden = !prefs.enabled;
    adjustSize('scale', prefs.scale);
    adjustSize('widgetSize', prefs.widgetSize);
    requestAnimationFrame(fitViewport);
    return { refresh, status };
}
