[← Quick start](../README.md) · [日本語](guide-ja.md)

# Flash Dial guide

## Compare and finish a track

Open the [ACE Music Finish workflow](../example_workflows/ACE%20Music%20Finish.json) or connect **audio → ACE Music → ACE Music Finish** between the Dial and an audio saver. Finish uses CPU processing and needs SciPy and pyloudnorm. If missing, run `python -m pip install scipy pyloudnorm` in the ComfyUI Python environment.

**Finish ON/OFF** toggles processing. Off keeps your settings and passes the original audio through on the next run. Choose **Finish only** to apply the switch without recomposing.

1. Run normally once. Auto maps the rendered style to one of 16 profiles. External audio and unknown styles start with Natural. You can override the profile. Supply one mono or stereo track per run.
2. Standard analyzes spectral balance and adjusts dynamics. Light uses fixed EQ. Both adjust gain with a −1.2 dBTP estimated peak ceiling before file encoding. Strength 0% bypasses all processing.
3. Switch between **A Original** and **B Finished** during playback. **Match volume** attenuates the louder preview only.
4. **Finish only** uses the previous original with the current settings and keeps the seed. Normal runs can recompose. **Also save** runs directly connected native audio savers with local widget settings. The checkbox clears on completion.
5. Use **History / A-B → Open in Finish** to revisit a take. Temporary originals and previews take about 46 MB per unique two-minute 48 kHz stereo signal. Reload the original after restarting or clearing temporary storage. Connect a second saver directly to the Dial for permanent originals.

## Write on the left and arrange on the right

Open the [two-node workflow with lyrics](../example_workflows/ACE%20Music%20Lyrics%20and%20Flash%20Dial.json). To build it manually, add **ACE Music Lyrics** and **ACE Music Flash Dial** from **audio → ACE Music**. Connect the left `lyrics` output directly to the right `lyrics` input. Keep the audio output on the Dial.

- Type directly to update the output. Use **+ Tag** for section labels. Resize the node or choose **Fit** to adjust the type down to 12 px. Make the node taller for longer songs.
- Expand the connection summary to check the caption. The editor reads style, duration, tempo, meter, key and vocal language from the Dial. If several Dials share one editor, select one as the writing reference. All receive the same text.
- **Write lyrics** and **Add section tags** use the Dial’s text AI settings. The current output stays unchanged until you choose **Use these lyrics**. Undo with ↶. Workflows save the output text. Unapplied drafts disappear on reload. Typing and manual tags work without AI.
- On the right, select **Lyrics #** to use the connected text. **Go to lyrics** focuses the editor. **This node** selects the Dial’s own text. Instrumental and music-only styles omit both sources.

## First track

Drop the [example workflow](../example_workflows/ACE%20Music%20Flash%20Dial.json) onto the canvas. It saves MP3 at V0 quality. Or add **audio → ACE Music → ACE Music Flash Dial** and connect AUDIO to an audio preview or save node.

1. Check the model. Reselect it if the saved filename differs. The Auto menu beside the checkpoint follows your ComfyUI interface language.
2. Choose a category and style, for example Internet J-Pop → Character Talk Pop. Use the search button to find a style and the star to save a favorite.
3. Choose Japanese for Vocals and paste the example below. Empty or tag-only lyrics trigger an instrumental auto-caption. Instrumental preserves your local text while sending empty lyrics.

```text
[Spoken]
ねえ、いま何時？
[Chorus]
ひと駅ぶんだけ　歌おうよ
```

4. Set the maximum duration and seed, then queue a run. Defaults are 120 seconds and Randomize. Fixed reuses the current seed. The track may end early.

## Choose lyrics and inspect results

1. **Lyrics** shows the input source and hides the duplicate text field when using connected lyrics. With a wire connected, select **External** or **This node**. Older workflows default to external lyrics. Directly connected ACE Music Lyrics and PrimitiveStringMultiline nodes can be read before queuing. Other dynamic inputs are marked as available at run time.
2. For standalone and standard string workflows, **AI lyrics & edit** lets you write from an idea or add tags to existing lyrics. Compare Before with the drafts. Copying a draft leaves the input unchanged. **Use these lyrics** selects this node's text without editing or disconnecting the source. Switch back to External to restore it. Instrumental and music-only styles omit the words.
3. **Results → Next inputs** shows the caption with Guided hints and the selected lyrics. After a successful audio run, **Last result** shows the submitted caption and lyrics, any different caption from the plan used for synthesis, the plan, score and run information. Lyrics show submitted text. The sung performance can differ.
4. Inspect current-session AI candidates, compare texts, copy a field or edit it and choose **Use next time**. Original records are preserved. To inspect a previous take, select it in History and open Results. Recording off still allows an in-session result and does not disable ComfyUI's own history.

## Composition LoRA

Place a Flash composition LM LoRA (.safetensors) in ComfyUI's models/loras folder. Open **LoRA OFF** beside the checkpoint. Select one adapter and set its strength from **0 to 2**, with **1.0** as the default. A Caption prefix is optional. Results and History show the adapter and strength. You can include these settings in a preset.

Changing the adapter or strength produces a new composition. Re-rendering a take uses its saved music tokens and can run without the original adapter file. Flash Dial supports standard linear adapters for the Flash composition LM.

## Finish a draft with the same performance

1. At the bottom left of Flash Dial, change **Standard 15** to **Draft 8** and queue normally. This reduces only the synthesis steps.
2. Audition takes in **History / A-B**. With recording on (default), this browser saves the complete music tokens for each successful take.
3. Select **Re-render this take**. **Re-render 15** restores the original seed, plan, score, lyrics and tokens. Queue normally to record another take alongside the draft.

Adjust Steps in Music & AI settings. Selecting Standard or Draft, or changing the lyrics, style or seed, clears replay. Restored lyrics use This node and preserve external wiring. A changed external Caption stops replay. For older entries without verification data, restore settings and generate once first.

Re-render synthesizes the same performance again. For EQ and level changes alone, use **Open in Finish**.

## Timeline

Click the colored strip below BPM. Click **□** next to **×** to maximize the timeline. Click the same button again to restore its size without losing edits or zoom.

Drop tags onto sections to replace them or onto boundaries to insert. Drag the ruler to select a bar range, or Shift-click to select consecutive sections. Right-click to split or merge. Drag a boundary to redistribute bars between neighbors. Ctrl-drag copies a section and Ctrl-wheel zooms. Solo and Interlude hold lyrics until you switch back to a vocal tag. Apply to save your arrangement.

### Styles and instrumental leads

The 25 categories include 386 music styles and 8 podcast presets. Use the magnifier beside Style to search for instruments, genres or aliases such as JRPG, K-pop and OST. Separate terms with spaces to narrow the results. Try “African mbira”, “gagaku” or “Bach”. The Japanese search terms “伝統音楽” and “民族音楽” each match 31 traditional styles. Try “民族音楽 ムビラ” to narrow the list.

With automatic Caption, blank or tag-only Lyrics switch the arrangement to an instrumental lead such as tenor sax for Showa Detective Drama or shakuhachi for Japanese Ambient. Restore lyrics to bring back vocal directions, or toggle **Instrumental** without deleting your words. Held, external and independently edited captions keep their own instrumentation. These are musical directions and the resulting sound can vary.

### Surprise me

Click **⚄ Surprise me** beside **Timeline** to preview a new arrangement with your lyrics intact. The first draw picks a related style and borrows one detail from a compatible genre, such as a jazz piano response in a salsa track. Explore all also allows accents from distant genres. Hover over the draw summary to read the prompt.

With lyrics, automatic style draws skip 47 instrumental presets. To keep one, select it manually and choose **Current style**. If the selected range has no eligible styles, the draw tries related genres first, then all eligible styles. Locking the caption also keeps the current style.

Choose Current style, Same genre, Related genres or Explore all and draw again. The proposal can vary tempo, breaks, vocals and guitar by section. Locked lengths and explicit playing directions take precedence. Apply to keep the settings and a fixed seed. Queuing a track does not draw again. No LLM is required. External Caption and podcast modes disable the draw.

### ABC bars

**Follow timeline** is selected by Surprise me. It moves vocal and accompaniment bars together to match section order and lengths. It first tries to fit sung passages by changing note lengths while keeping the pitches in order. If needed, it may repeat or shorten passages. Check Results for details. **Preserve melody** only makes conservative cuts such as rests and exact instrumental repeats, so lengths may still differ.

Both options use ABC. Fixed scores stay intact unless you enable **Include fixed ABC**, which allows conservative edits. History retains the original score when changed. Rendered audio may differ from the score.

### Vocal and guitar directions

Open **Timeline → Performance · Vocal / Guitar** below the arrangement. Choose **Whole song → Auto** for each track or click a V or G cell to edit one section. Auto uses the style and section without an LLM. Try Death Growl on a verse and Melancholic Fuzz Solo on the guitar break. Effects and techniques support multiple selections. Custom accepts English phrases.

**Inherit** clears a section override. **None** suppresses the extra direction without muting audio. Merging keeps the first section’s settings. Review the preview and apply the arrangement. Presets store Auto as a choice and resolve it again when applied.

Directions follow the caption and automatic Plan settings. External captions and disabled linking bypass them. Optional generated lyric tags leave source lyrics intact. Vocal directions apply to sung sections. Tags inserted manually from either lyric editor become part of the source. Check generation results for actual inputs and length warnings. Timing and tone are model-dependent.

### Arrangement presets

Open Timeline, select one of 15 built-ins or a saved arrangement, then click Load. Fit target scales unlocked sections to the target (90 seconds for Anime opening). Keep bars preserves lengths and derives duration from the current tempo and meter. Loading changes the draft. Review line assignments and apply or undo.

**Rap Metal A and C** use a one-bar Pre-Chorus for the growl. The arrangement sets the vocal cues. Choose the singer separately under **Vocal**.

- Mark the hook with `[Chorus]`. A moves the last line before the hook into Pre-Chorus. C moves only the first word of the hook into that slot. The rest of the hook stays in Chorus.
- Check the split before applying, especially for Japanese lyrics or a one-word line. Without a hook marker the preset estimates where the chorus begins. The model may vary the timing.
- The two included Rap Metal examples hold their Caption and Plan. To change styles in one of them, click **Use preset** beside Caption, set **Plan / ABC → Plan → Auto**, then **Apply**. The examples keep ABC off until you change it.

Save & manage writes named presets to `ace-music-flash-forms.json` in ComfyUI user data. By default section order, bars, locks, lyric positions and performance settings are stored. Include lyrics also saves text, held lines and tags. Restore lyrics requires confirmation. Overwrite and delete affect the library immediately.

## Audition a section

Use History / A-B → Audition timeline or open a recording in Timeline / Arrangement. The top row shows the arrangement. Click a lower label to play a section, enable Loop to repeat, or click the waveform to play through. Drag a marker or use the arrow keys (0.1 s, Shift for 0.01 s). Manual marks are stored locally in the browser. They do not change lyrics, ABC or audio. Initial marks follow the form and matching ABC sections. Suggested marks use nearby loudness changes and can be saved or reset. Dragging a suggested mark saves the adjusted set.

## Song plan and history

In the arrangement editor, **ABC bars** defaults to Auto. Long instrumental breaks keep their final bars in both voices. Short breaks are never padded. Strict allows up to two retries on generated scores. Off disables direct trimming only. Select Auto in the separate form control to disable form retries as well.

Fixed scores stay intact unless you select **Include fixed ABC**. Inspect the changes under Results → Score. With history recording on, choose **Restore original ABC** and apply to lock the untrimmed score and clear the fixed-score correction option.

To try an existing guitar track as city pop, first select City Pop and check the current Caption. A held Caption survives style changes. Open **History / A-B**, select the original take and choose **Arrange in current style → Apply**. This reuses the lyrics, score, tempo, key, meter and duration, with the current Caption in the fixed Plan. Queue the result normally. Melody retention varies.

- **Plan / ABC** opens separate Plan (YAML) and ABC (score) tabs. Use **Last result**, import files or edit the text. Editing locks that tab. Fix both to try new lyrics, or keep only ABC and generate a fresh Plan. Fixed Plan duration follows Max seconds. Check tempo, key and meter in the texts. Choose whether to keep the Plan's own Caption or use the current one.
- **Preview score** queues the unfixed stages using internal Caption and Lyrics. It loads model weights. Closing the dialog leaves the job in the queue. **Apply** commits the draft. The pitch sketch shows up to 128 notes and ignores key signature, timing and voices. Export one tab as YAML or ABC, or both texts together as JSON.
- **History / A-B** records successful runs received by this browser in IndexedDB. Stored data includes settings, text, actual seed, Plan, ABC, music codes and waveform peaks. Toggle **Record ON** to stop recording subsequent takes for this node. ComfyUI's own history and file saving are independent. Search, star, audition, restore individual fields or all settings, or choose a fresh seed. Restoring lyrics selects This node. A wired caption still takes precedence.
- For playback, connect AUDIO directly to a save or preview node. History references the original file. Moved files and temporary previews may become unavailable. Deleting a take preserves audio files. History is local to the browser and origin. Clearing site data removes it. Save important settings as workflows.
- **Retake** is experimental. Pick a cut on the waveform or use the playhead, choose **Set cut**, then queue. Opening music codes are retained at 25 frames per second, and a new seed drives continuation. The entire waveform is synthesized again. Use **Song plan → Clear → Apply** to remove the cut.
- Search supports terms such as KFB, VTuber, EDM and Japanese instrument names. The 386 music styles draw on official example categories and original arrangements. BPM suggestions are editable starting points.

## Podcasts

Six music-only styles cover openers, conversation beds, news, documentaries, segment stings and closing credits. Local lyrics are retained. Both local and connected lyrics are omitted at generation. Remove vocal requests from held or external captions, which take priority.

For Late Night Monologue or Comedy Interview, turn off Instrumental, enter a script in Lyrics and select the speech language. Auto captions request speech when words are present and accompaniment when empty. Speech can turn melodic and speaker separation may vary. Duration stays under your control. Try 3–6 seconds for a sting or 8–15 seconds for an opener.

## Lyrics and presets

- Choose **AI lyrics & edit** beside Lyrics to open a movable, resizable editor alongside the node. Insert section tags at the cursor and check characters, lines, duration and estimated bars. Click **Use these lyrics** before queuing. Instrumental and music-only styles hide the field and keep your local text.
- Select **⋮ → Save as…** to add a style to **My presets**. Auto captions retain separate style and vocal instructions. Edited captions are saved verbatim. BPM, meter and key are saved, with optional language and generation settings. Lyrics, duration, seed and checkpoint stay with the workflow.
- **Save current settings** updates the selected preset. Changes to bundled styles are stored separately and marked with •. **Use preset** recalls saved settings. **Restore factory style** removes the customization.
- **Manage presets…** lets you apply, delete, import or export presets. Import merges by ID after confirmation. ComfyUI stores the library in the current user's `ace-music-flash-dial.json`. Existing workflows retain their saved values.
- Only AUDIO is shown initially. Click **Outputs ＋** to show the remaining ports. Connected extra outputs stay visible.

## Editing and outputs

- Edited captions, BPM and meter are held individually. Use preset relinks them. Use ↶ immediately afterwards to undo. Switching styles preserves lyrics and duration. Expand either editor for long text.
- A connected caption takes precedence. Choose the lyrics source beside Lyrics. Keep manual and external captions consistent with the desired language and vocals.
- Guided adds missing tempo, meter and key hints at generation. Caption text takes priority unless you select the controls in Settings. Detection covers common forms such as 120 BPM, 4/4 and F major. Select Auto for verbatim external input. Tempo and vocal delivery are suggestions.
- Settings includes Plan, ABC, Music and KSampler. Defaults include ABC, 15 steps, CFG 1, ab3 and simple. The planning model reads the first 4,096 characters including headings. Check the console for warnings about long external inputs.
- Outputs are AUDIO, seconds from music tokens, the submitted caption and lyrics, plan, abc and the seed as a decimal string. Disabling ABC keeps the Plan output and leaves abc empty.
- Workflows include text and settings. Review them before sharing. Favorites and language preference stay in browser storage. An optional [prompt skill](https://github.com/ukr8b3g-cmyk/ace-music-flash-prompter) helps with lyrics and section tags. No external LLM is required.

<a id="text-ai"></a>

## Music & AI settings

Open **Music & AI settings** beside Seed. Switch tabs without losing edits, then choose **Apply settings**. Reset the selected tab or just one text task.

- **Text AI (LLM)** shows the detected GGUF and llama-server, their source and alternatives. Rescan checks files without loading weights. Expand Runtime for context, GPU layers, CPU threads and the independent text seed. Settings are shared by this ComfyUI user through `ace-music-flash-dial-ai.json`.
- Tune temperature, Top P, Top K, Min P, presence and repeat penalties, and output length separately for Caption, Revision, Lyrics and Tagging. Thinking stays off, with structured JSON and automatic unload. The last successful run shows the seeds, sampling values and system messages until page reload.
- **Music · Plan / ABC** contains Plan, ABC, Music and KSampler. These settings travel with the workflow. Executable paths do not.

### Set up text generation

Manual editing and music generation remain available without the text assistant. Choose one of these setups.

- **Using LM Studio files** — If you already have a single-file Qwen3.5-4B GGUF in the default LM Studio model folder, open **Text AI (LLM)** and check **Text model (GGUF)** and **Runtime (llama-server)**. Windows can detect the LM Studio CUDA 13 AVX2 runtime. You can leave the LM Studio app closed.
- **Manual setup** — Place [Qwen3.5-4B-Q4_K_S.gguf](https://huggingface.co/unsloth/Qwen3.5-4B-GGUF) in `ComfyUI/models/LLM/` and add the folder containing [llama-server](https://github.com/ggml-org/llama.cpp/releases) to `PATH`. No vision projector is needed. Restart ComfyUI.

Click **Rescan**. Check both selections, then choose **Apply settings**. If a file is missing, open **Setup and discovery**. For a custom location, set `FLASH_DIAL_GGUF` or `FLASH_DIAL_LLAMA_SERVER` to the absolute file path and restart ComfyUI. Each override limits discovery to that file.

## AI Caption

Choose AI Caption and start from the current text, preset or a fresh description. Describe the changes, such as “Keep the vocal quiet and end with music box alone.” Enable Instrumental first for music without vocals. This uses the same local model as the lyrics editor.

The editor prepares musical cues and checks the draft for missing or unwanted terms. It attempts one revision if needed. Compare Before, Draft and any distinct Revision, edit the text and choose Apply. Review timing and negations yourself.

Apply & write lyrics opens the song idea field. Follow caption mood and structure is on by default for writing and tagging. It uses the applied caption to guide phrasing and sections such as drops and guitar solos. Existing lyrics stay intact when tagging. Wired inputs cannot be edited locally. ACE Music Lyrics can read a caption wired directly from a standard multiline string. Captions determined at run time are unavailable. The model unloads after each operation.

## Local AI lyrics

Open **AI lyrics & edit** beside Lyrics and choose Write lyrics. Enter a scene. Style, vocal language and duration come from the node. Standard requests one draft. Quality tries two different seeds and shows distinct drafts. Keep a phrase reserves one line. Auto puts it in the chorus, or at the end for a punchline or explicit ending. Repeated choruses repeat their line.

For existing lyrics, use Add section tags. Blank lines help mark sections. Existing sections take priority and text is preserved. Compare Before and the editable drafts, then Apply. Check meaning and timing before rendering.

Inference runs on loopback. Stop & unload, closing the editor, completion and errors end the private server process. Wait for completion before queueing music. Only applied text is saved to the workflow.
