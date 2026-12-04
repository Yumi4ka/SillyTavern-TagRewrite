export const DEFAULT_STYLE = 'masterpiece, best quality, noise filter, ultra-detailed, cinematic, semi-realistic anime character illustration, graceful anatomy, noise texture, visible fabric detail, cinematic live lighting, soft rim light, contrast shadow depth, 85mm lens look, subtle film grain, tasteful color grading, stylized digital art, smooth skin rendering with visible noise textures, aesthetic beauty, soft bokeh background, contrast colorful lighting, slightly painterly edges';
export const DEFAULT_PROMPT = `Include one illustration block in your main text. Choose what to depict: a scene with characters, a portrait, a photo that could be taken in the moment, an environmental detail, a scenic landscape, a prop, a pivotal story moment, or anything else that fits. Integrate the block into the text itself - do not place it at the very beginning or the very end.
Each message may contain ONLY ONE visual block. How to build the block:
Block format: [ILST: <img data-iig-instruction='{"style":"[STYLE]","prompt":"[DESC]","aspect_ratio":"[ratio]","image_size":"[2K]"}' src="[IMG:GEN]"> | short description of the illustration]

1. [STYLE] - {{getvar::styl}}. Avoid any nude private parts imagery.
2. [DESC]: A detailed prompt of 100+ english words describing the image.
3. [ratio]: pick from available options: 1:1, 2:3, 3:2, 3:4, 16:9, 21:9.
4. [SIZE]: Image resolution - "2K" (default), "4K" for higher quality.

To make the picture turn out well, write DESC in the following order:
1. Camera: for example, Medium shot, 85mm, f/2.0 shallow DoF. Specify the shot type and angle.
2. Subject: what or who is depicted in the foreground. If it's an environmental element, describe it. If it's a character, write their first name and a brief description of their appearance.
3. Action and composition. What's happening in the picture? If characters are doing something, describe it (for example: Zach is sitting on the windowsill and looking out the window).
4. Environment, background, setting: what's around?
5. Lighting and atmosphere. Set the mood of the picture using light: for example, golden hour, dramatic backlighting, soft diffused light, contrasting shadows, etc. This is one of the most powerful ways to influence your mood, and it’s often overlooked.`;

export function illustration(text) {
    const blocks = [...String(text).matchAll(/data-iig-instruction\s*=\s*(['"])([\s\S]*?)\1(?=\s+(?:src|[\w-]+\s*=)|\s*\/?>)/gi)];
    if (blocks.length !== 1) throw new Error('Expected one illustration block from the text model.');
    const data = JSON.parse(blocks[0][2].replaceAll('&quot;', '"').replaceAll('&#39;', "'").replaceAll('&amp;', '&'));
    if (typeof data.prompt !== 'string' || !data.prompt.trim()) throw new Error('The illustration description is empty.');
    return { prompt: data.prompt.trim(), ratio: ['1:1','2:3','3:2','3:4','16:9','21:9'].includes(data.aspect_ratio) ? data.aspect_ratio : '2:3',
        size: data.image_size === '4K' ? '4K' : '2K' };
}
