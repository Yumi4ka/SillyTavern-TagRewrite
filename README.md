# NHent AI

NHent AI is a SillyTavern extension for turning tags into literal changes to a roleplay scene. It keeps generated plans, participants, queued steps, and effects tied to the chat.

## Install

In SillyTavern, open **Extensions → Install Extension** and enter this repository URL. A private GitHub repository needs an authenticated Git installation on the machine running SillyTavern. Alternatively, place the extension folder in the third-party extensions directory and reload SillyTavern.

## Use

1. Open a chat and select the **N** widget. Set the participants' gender in **Settings**, where you can also resize the window and widget independently. Drag the N to move the widget, or drag the title bar to move the window. Positions are remembered on this device. The native extension drawer also has a widget size slider and a position reset.
2. Select tags in **Tags**, choose their targets in the order you want them to take effect. For personal tags, tap a participant’s name above the tag to apply it. **Random** rolls 3–7 distinct types and supports exclusions and locks. Tags eligible for either participant have a 70% chance to target the character and a 30% chance to target the persona. **Solo** focuses on either the character or the persona.
3. Use **Generate Plot**, or write directly in **Title → Plot**. Both share one editor that saves changes as you type. The 500-token limit applies to the visible synopsis. Model reasoning and timing metadata are excluded. Incomplete replies, invalid plots and oversized synopses leave the current outline intact. The model reads the current outline and the chat when writing a single English paragraph in the style of a short video listing. It gives the setup, the action and the outcome. Timing data is stored separately from the editable synopsis. A manual outline works with zero tags. The roleplay model receives the selected effects together and plays their consequences gradually across replies, leaving room for the player to respond.
4. Tags apply together by default. When the plot needs a delay, the model can defer individual tags by 1–20 character replies from the start of the plan. **Title → Reset cooldown** applies a delayed tag in a new character reply. The composer preserves unsent text. When the connection is offline, the tag is ready for the next reply. The model can apply an individual delayed tag early when its cue already fits the current reply. **Skip** skips a beat. **End effect** releases one active change. **Clear plot and tags** clears the plot editor, deselects every tag (including locked tags), and stops active and queued effects in one click. When a scene is underway the characters play the return to normal in their next reply. You can also clear a draft before generation.

Sort the catalogue by **Popular** or **A–Z**. In Random mode use **− / +** for 3–7 tags. **Reset roll** clears unlocked rolled tags. The title card groups selected tags by participant. The character can choose a set or roll from the device and automatically start its plot.

The display title appears as **New Chat** until you rename it or the title request completes after 30 messages. It is stored as extension metadata. For background requests, select the current Tavern model, an existing connection profile, or a custom OpenAI-compatible endpoint. Custom keys are stored by SillyTavern.

In **Extensions → NHent AI**, the **Enabled** switch controls the widget and roleplay integration. Under **Plot API**, select the current Tavern model, or select a connection profile or custom endpoint and press **Connect**. Pick a model from the returned list. A profile override applies only to NHent AI.

**Cover API** has its own endpoint, key and model list. Choose OpenAI Chat Completions, OpenAI Images or Gemini, then **Connect**. Create a **New preset**, enter a name, endpoint and key, then choose **Save preset**. Saved presets show a masked key. Several presets can use the same endpoint with different credentials. At request time, NHent AI discovers models if needed and uses the selected model or picks an available one. **Connect** lets you inspect the list beforehand. A failed model lookup retains the saved key. Chat Completions uses Tavern’s secret store. OpenAI Images and Gemini use the browser on this device and need an endpoint that accepts browser requests. The editable illustration instructions and style are shared across chats. The plot model reads the last eight scene messages, current outline, illustration instructions and style to compose a standalone visual prompt. The cover API receives the generated prompt verbatim, the output dimensions and any available avatar references (only the selected participant in solo mode). If the plot model fails to supply a prompt, image generation stops. Native image APIs use their supported output sizes. After 30 messages, a configured chat can generate its first cover. **Settings → Cover** also lets you generate a cover manually and the download button beside the title saves the generated image.

Enable **Settings → Story → Character can use the app** to let a character open the device in the story. While open, its screen lists the playable tag names. Characters can choose and arrange tags, roll 3–7, use solo mode, operate the plot and cover, and end effects. Connections with Function Calling can read the screen immediately. Opening the site reveals the catalogue to the character. Player-only tags are excluded from the character’s menu, tools and random choices. Replies can select tags directly through the NHENT command or an explicit on-screen choice in prose. If the character selects unnamed tags in the scene, the plot connection is used to resolve their choice. Character exclusions apply to their rolls in this chat alongside the player’s exclusions. **Tags → Random → Exclusions → Reset exclusions** restores the player’s full pool in one tap.

Chat actions follow their message and swipe. Deleting a message restores the preceding selection, plot, title, cover and effect state. An outstanding request loses its result if its originating message is deleted. Existing chats start tracking from their state at the update. Connection presets and other global settings persist independently.

**Clear effect history** clears the plan, selected tags, manual outline and recorded effects for the current chat.

The popularity counts are a snapshot. Extension-specific tags and tags with an unverified count have no count displayed.

## Development

Run `npm test` with Node.js. The first release targets local SillyTavern 1.18.
