import { getRequestHeaders } from '/script.js';
import { proxies } from '/scripts/openai.js';
import { ChatCompletionService } from '/scripts/custom-request.js';
import { readSecretState, SECRET_KEYS } from '/scripts/secrets.js';
import { localforage } from '/lib.js';
import { convertImageFile, getBase64Async } from '/scripts/utils.js';

async function post(route, body) {
    const res = await fetch('/api/' + route, { method: 'POST', headers: getRequestHeaders(), body: JSON.stringify(body) });
    if (!res.ok) throw new Error('Connection failed (HTTP ' + res.status + ').');
    return res;
}

function modelIds(data) {
    const ids = [...new Set((Array.isArray(data.data) ? data.data : []).map(m => typeof m === 'string' ? m : m?.id).filter(id => typeof id === 'string' && id.trim()))].sort();
    if (data.error || !ids.length) throw new Error('No models returned. Check the endpoint, API type and key.');
    return ids;
}

async function statusModels(backend, payload) {
    return modelIds(await (await post('backends/' + backend + '/status', payload)).json());
}

export async function profileModels(service, id) {
    const profile = service.getProfile(id);
    const api = service.validateProfile(profile);
    const url = profile['api-url'];
    const secret_id = profile['secret-id'];
    if (api.selected === 'textgenerationwebui') {
        return statusModels('text-completions', { api_type: api.type, api_server: url, secret_id });
    }
    const proxy = proxies.find(p => p.name === profile.proxy);
    return statusModels('chat-completions', { chat_completion_source: api.source, secret_id, custom_url: url,
        reverse_proxy: proxy?.url, proxy_password: proxy?.password, vertexai_region: url, zai_endpoint: url,
        siliconflow_endpoint: url, minimax_endpoint: url, workers_ai_account_id: url });
}

export function baseUrl(input, type) {
    const url = new URL(input.trim());
    if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password || url.search || url.hash) throw new Error('Enter an HTTP(S) API base URL.');
    url.pathname = url.pathname.replace(/\/+$/, '').replace(/\/(?:models|images\/generations|chat\/completions)$/, '');
    if (url.pathname === '/' || !url.pathname) url.pathname = type === 'gemini' ? '/v1beta' : '/v1';
    return url.href.replace(/\/+$/, '');
}

const deviceKeys = localforage.createInstance({ name: 'nhent-ai', storeName: 'image_connections' });
async function deviceKey(config) {
    const entry = config.deviceKeyId && await deviceKeys.getItem(config.deviceKeyId);
    if (!entry || entry.endpoint !== config.endpoint || entry.type !== config.type) throw new Error('Reconnect the image API with its key on this device.');
    return entry.key;
}

async function direct(url, key, type, body) {
    const headers = type === 'gemini' ? { 'x-goog-api-key': key } : { Authorization: 'Bearer ' + key };
    if (body && !(body instanceof FormData)) headers['Content-Type'] = 'application/json';
    const response = await fetch(url, { method: body ? 'POST' : 'GET', headers, redirect: 'error', credentials: 'omit',
        referrerPolicy: 'no-referrer', body: body instanceof FormData ? body : body && JSON.stringify(body) });
    if (!response.ok) throw new Error('Image API returned HTTP ' + response.status + '.');
    return response.json();
}

async function writeChatKey(value, image) {
    const key = SECRET_KEYS.CUSTOM;
    const previous = (await (await post('secrets/read', {})).json())[key]?.find(item => item.active);
    const { id } = await (await post('secrets/write', {key, value, label:'NHent AI · ' + (image ? 'Cover' : 'Plot')})).json();
    if (!id) throw new Error('Could not save the API key.');
    if (previous && previous.id !== id) await post('secrets/rotate', {key, id:previous.id});
    await readSecretState();
    return id;
}

export async function saveCoverCredential(old, input) {
    const type = input.type;
    if (!['chat','gemini','images'].includes(type)) throw new Error('Unknown API type.');
    const endpoint = baseUrl(input.endpoint, type);
    const config = old?.endpoint === endpoint && old.type === type ? {...old} : {type, endpoint, models:[], model:''};
    const key = input.apiKey.trim();
    if (type === 'chat') {
        if (key) config.secretId = await writeChatKey(key, true);
        if (!config.secretId) throw new Error('Enter the API key for this endpoint.');
    } else if (key) {
        config.deviceKeyId ||= 'image-' + Date.now().toString(36) + Math.random().toString(36).slice(2);
        await deviceKeys.setItem(config.deviceKeyId, {type, endpoint, key});
    } else {
        await deviceKey(config);
    }
    return config;
}

// Tavern's custom chat backend accepts a secret reference on both status and generation requests.
export async function connectEndpoint(old, input, image) {
    const type = image ? input.type : 'chat';
    if (!['chat','gemini','images'].includes(type)) throw new Error('Unknown API type.');
    const endpoint = baseUrl(input.endpoint, type);
    const same = old.endpoint === endpoint && (old.type ?? 'chat') === type;
    const key = input.apiKey.trim();
    const config = { type, endpoint };
    if (type !== 'chat') {
        const value = key || (same && await deviceKey(old));
        if (!value) throw new Error('Enter the key for this image endpoint.');
        const models = [];
        let page = '';
        const pages = new Set();
        do {
            pages.add(page);
            const data = await direct(endpoint + '/models' + (page ? '?pageToken=' + encodeURIComponent(page) : ''), value, type);
            if (type === 'gemini') {
                for (const m of data.models ?? []) {
                    if (m.name && (!m.supportedGenerationMethods || m.supportedGenerationMethods.includes('generateContent'))) models.push(m.name.replace(/^models\//, ''));
                }
            } else models.push(...modelIds(data));
            page = type === 'gemini' ? data.nextPageToken : '';
        } while (page && !pages.has(page));
        config.models = modelIds({ data: models });
        config.deviceKeyId = old.deviceKeyId;
    } else {
        let id = same && old.secretId;
        if (!key && !id) throw new Error('Enter the API key for this endpoint.');
        if (key) {
            id = await writeChatKey(key, image);
            try {
                config.models = await statusModels('chat-completions', { chat_completion_source:'custom', custom_url:endpoint, secret_id:id });
            } catch (error) {
                await post('secrets/delete', { key: SECRET_KEYS.CUSTOM, id });
                throw error;
            }
        } else {
            config.models = await statusModels('chat-completions', { chat_completion_source:'custom', custom_url:endpoint, secret_id:id });
        }
        config.secretId = id;
    }
    config.model = same && config.models.includes(old.model) ? old.model : config.models.length === 1 ? config.models[0] : '';
    return config;
}

// Avatars belong to the subjects pinned to this chat, even if the active persona changes later.
export async function coverReferences(state) {
    const roles = state.solo ? [state.solo] : ['char', 'user'];
    const refs = await Promise.all(roles.map(async role => {
        const subject = state.subjects[role];
        const file = subject?.avatar || subject?.id?.split(':').slice(1).join(':');
        if (!file || file === 'none' || !/\.(?:png|jpe?g|webp|gif|avif)$/i.test(file) || /[/\\]/.test(file)) return null;
        const folder = role === 'char' ? '/characters/' : '/User%20Avatars/';
        const response = await fetch(folder + encodeURIComponent(file), { credentials: 'same-origin' });
        if (response.status === 404) return null;
        if (!response.ok) throw new Error('Could not load the avatar for ' + subject.name + '.');
        const blob = await response.blob();
        if (!blob.type.startsWith('image/')) return null;
        // Tavern character PNGs may contain the entire character card in their metadata.
        const image = await convertImageFile(new File([blob], file.replace(/\.[^.]+$/, '.png'), { type:blob.type }), 'image/png');
        return { name: subject.name, file:image.name, blob:image, dataUrl:await getBase64Async(image) };
    }));
    return refs.filter(Boolean);
}

export async function renderCover(config, spec, style, refs = []) {
    const legend = refs.map((r, i) => 'Reference ' + (i + 1) + ': ' + r.name).join('. ');
    const prompt = [style, spec.prompt, legend && legend + '. Preserve their appearance if depicted.'];
    const description = prompt.filter(Boolean).join('\n\n');
    if (config.type === 'gemini') {
        const result = await direct(config.endpoint + '/models/' + encodeURIComponent(config.model) + ':generateContent', await deviceKey(config), 'gemini',
            { contents: [{ parts: [{ text: description }, ...refs.map(r => ({ inlineData: { mimeType:r.blob.type, data:r.dataUrl.split(',')[1] } }))] }], generationConfig: { responseModalities: ['TEXT','IMAGE'],
                imageConfig: { aspectRatio: spec.ratio, ...(/^gemini-2\.5-flash-image/.test(config.model) ? {} : { imageSize: spec.size }) } } });
        const part = result.candidates?.[0]?.content?.parts?.find(p => p.inlineData)?.inlineData;
        if (part) return 'data:' + part.mimeType + ';base64,' + part.data;
    } else if (config.type === 'images') {
        const [w,h] = spec.ratio.split(':').map(Number);
        const size = w === h ? '1024x1024' : w < h ? '1024x1536' : '1536x1024';
        const payload = { model: config.model, prompt: description, size, n: 1 };
        if (/^dall-e-/.test(config.model)) {
            payload.response_format = 'b64_json';
            payload.size = /^dall-e-2/.test(config.model) || w === h ? '1024x1024' : w < h ? '1024x1792' : '1792x1024';
        }
        let body = payload;
        if (refs.length) {
            if (/^dall-e-3/.test(config.model) || /^dall-e-2/.test(config.model) && refs.length > 1) throw new Error('Choose an image model that supports avatar references.');
            body = new FormData();
            for (const [key, value] of Object.entries(payload)) body.append(key, String(value));
            for (const ref of refs) body.append(refs.length > 1 ? 'image[]' : 'image', ref.blob, ref.file);
        }
        const result = await direct(config.endpoint + (refs.length ? '/images/edits' : '/images/generations'), await deviceKey(config), 'images', body);
        const item = result.data?.[0];
        if (item?.b64_json) return 'data:image/png;base64,' + item.b64_json;
        if (item?.url) {
            const url = new URL(item.url, config.endpoint + '/');
            if (!['https:', 'http:'].includes(url.protocol) || url.username || url.password) throw new Error('Invalid image download URL.');
            const file = await fetch(url.href, { credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error' });
            if (!file.ok) throw new Error('Could not download the generated image (HTTP ' + file.status + ').');
            return getBase64Async(await file.blob());
        }
    } else {
        const result = await ChatCompletionService.sendRequest({ chat_completion_source: 'custom', custom_url: config.endpoint, secret_id: config.secretId,
            model: config.model, stream: false, messages: [{ role:'user', content:refs.length ? [{type:'text', text:description}, ...refs.map(r => ({type:'image_url', image_url:{url:r.dataUrl}}))] : description }],
            custom_include_body: JSON.stringify({ modalities:['text','image'], image_config:{aspect_ratio:spec.ratio,image_size:spec.size} }) }, false);
        const message = result.choices?.[0]?.message;
        const parts = [...(message?.images ?? []), ...(Array.isArray(message?.content) ? message.content : [])];
        const url = parts.map(p => p.image_url?.url ?? p.image_url).find(u => typeof u === 'string' && u.startsWith('data:image/'));
        if (url) return url;
    }
    throw new Error('The image API did not return an inline image.');
}
