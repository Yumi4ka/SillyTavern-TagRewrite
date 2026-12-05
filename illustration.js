export const DEFAULT_STYLE = 'masterpiece, best quality, noise filter, ultra-detailed, cinematic, semi-realistic anime character illustration, graceful anatomy, noise texture, visible fabric detail, cinematic live lighting, soft rim light, contrast shadow depth, 85mm lens look, subtle film grain, tasteful color grading, stylized digital art, smooth skin rendering with visible noise textures, aesthetic beauty, soft bokeh background, contrast colorful lighting, slightly painterly edges';
export const COVER_SCENE_GUIDANCE = 'Use the recent scene and active effects to choose one recognizable frame. Include visible changes that fit the frame, such as clothing, hair, lighting or a prop. Use the other effects to guide the mood. If the scene is intimate, choose a fully clothed portrait, a moment before or after it with everyone dressed, or an environmental shot from the same setting. Describe only what can be seen in that frame. Omit intimate acts, nudity, explicit anatomy, adult tag labels and references to anything left off camera. Keep those words out of the final prompt even as negative instructions.';

export const DEFAULT_PROMPT = `Include one illustration block in your main text. Choose a shot from the current scene: a character in action, a portrait at that moment, or a detail of the surroundings that tells us what is happening. Integrate the block into the text itself - do not place it at the very beginning or the very end.
Each message may contain ONLY ONE visual block. How to build the block:
Block format: [ILST: <img data-iig-instruction='{"style":"[STYLE]","prompt":"[DESC]","aspect_ratio":"[ratio]","image_size":"[2K]"}' src="[IMG:GEN]"> | short description of the illustration]

1. [STYLE] - {{getvar::styl}}.
2. [DESC]: The finished image-generation prompt. Write 100+ English words describing the chosen frame and its requested visual style. This field goes directly to the image generator.
3. [ratio]: pick from available options: 1:1, 2:3, 3:2, 3:4, 16:9, 21:9.
4. [SIZE]: Image resolution - "2K" (default), "4K" for higher quality.

To make the picture turn out well, write DESC in the following order:
1. Camera: for example, Medium shot, 85mm, f/2.0 shallow DoF. Specify the shot type and angle.
2. Subject: what or who is depicted in the foreground. If it's an environmental element, describe it. If it's a character, write their first name and a brief description of their appearance.
3. Action and composition. What's happening in the picture? If characters are doing something, describe it (for example: Zach is sitting on the windowsill and looking out the window).
4. Environment, background, setting: what's around?
5. Lighting and atmosphere. Set the mood of the picture using light: for example, golden hour, dramatic backlighting, soft diffused light, contrasting shadows, etc. This is one of the most powerful ways to influence your mood, and it’s often overlooked.`;

export class ExplicitCoverPromptError extends Error {
    constructor() {
        super('The text model included explicit terms in the cover prompt.');
    }
}

const explicitCoverTerms = [
    /\b(?:nudes?|nudity|naked(?:ness)?|sex(?:ual(?:ly)?)?|porn(?:o|ographic)?|genitals?|penis(?:es)?|vaginas?|vaginal|nipples?|semen|cum(?:shot|flation)?|orgasms?)\b/i,
    /\b(?:masturbat(?:e|es|ing|ion)|blowjobs?|cunnilingus|deepthroat(?:ing)?|fisting|fellatio|pegging|anilingus|anal(?:ly)?|gangbang|cervical penetration|strap[- ]on|squirting)\b/i,
    /\b(?:glory[- ]hole|ahegao|futanari|cuntboy|bdsm|gokkun|netorare|enema)\b/i,
];

export function illustration(text) {
    if (/<(?:think|thinking|reasoning|analysis)\b/i.test(text)) throw new Error('Expected one illustration block from the text model.');
    const blocks = [...String(text).matchAll(/data-iig-instruction\s*=\s*(['"])([\s\S]*?)\1(?=\s+(?:src|[\w-]+\s*=)|\s*\/?>)/gi)];
    if (blocks.length !== 1) throw new Error('Expected one illustration block from the text model.');
    const data = JSON.parse(blocks[0][2].replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&'));
    if (typeof data?.prompt !== 'string' || !data.prompt.trim()) throw new Error('The illustration description is empty.');
    if (/\[(?:DESC|STYLE)\]/i.test(data.prompt)) throw new Error('Expected one illustration block from the text model.');
    if (explicitCoverTerms.some(pattern => pattern.test(data.prompt))) throw new ExplicitCoverPromptError();
    return { prompt: data.prompt.trim(), ratio: ['1:1','2:3','3:2','3:4','16:9','21:9'].includes(data.aspect_ratio) ? data.aspect_ratio : '2:3',
        size: data.image_size === '4K' ? '4K' : '2K' };
}
