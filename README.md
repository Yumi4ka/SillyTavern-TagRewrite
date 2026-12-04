# TagRewrite

TagRewrite is a SillyTavern extension for turning tags into literal changes to a roleplay scene. It keeps generated plans, participants, queued steps, and effects tied to the chat.

## Install

In SillyTavern, open **Extensions → Install Extension** and enter this repository URL. A private GitHub repository needs an authenticated Git installation on the machine running SillyTavern. Alternatively, place the extension folder in the third-party extensions directory and reload SillyTavern.

## Use

1. Open a chat and select **TR**. Set the participants' gender in **Settings**. The settings are remembered by character or persona.
2. Select tags in **Tags**, choose their targets, and arrange them in order. **Random** rolls 3–7 distinct types and supports exclusions and locks. **Solo** focuses on either the character or the persona.
3. Use **Generate Plot**. The collapsed **Plot** on **Title** contains the editable beats. **Regenerate Plot** makes a different plan from the same selection when it has not changed.
4. Continue the chat. Each new beat waits its turn, and context-sensitive beats wait for the applicable moment. Use **Skip** to move past a waiting beat or **End effect** to stop carrying an active rewrite into later prompts.

The display title appears as **New Chat** until you rename it or the title request completes after 30 messages. It is stored as extension metadata. For background requests, select the current Tavern model, an existing connection profile, or a custom OpenAI-compatible endpoint. Custom keys are stored by SillyTavern.

**Character can use tags** exposes a queue tool when the chat connection supports Function Calling. **Clear effect history** clears the plan and the recorded active effects for the current chat.

The popularity counts are a snapshot. Extension-specific tags and tags with an unverified count have no count displayed.

## Development

Run `npm test` with Node.js. The first release targets local SillyTavern 1.18.
