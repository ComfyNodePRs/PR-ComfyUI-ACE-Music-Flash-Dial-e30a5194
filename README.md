[日本語](#japanese) · [▶ 200 samples / 200曲を試聴](https://ukr8b3g-cmyk.github.io/ComfyUI-ACE-Music-Flash-Dial/) · [v1.3.1 ZIP](https://github.com/ukr8b3g-cmyk/ComfyUI-ACE-Music-Flash-Dial/releases/download/v1.3.1/ComfyUI-ACE-Music-Flash-Dial-v1.3.1.zip)

# ACE Music Flash Dial

Make songs and instrumentals in ComfyUI with one [ACE Music V1 Flash](https://github.com/ACE-Music/ACE-Music-V1-Flash) checkpoint. Start with a style, edit the arrangement on a timeline, then compare takes. Choose from **386 music styles and 8 podcast presets** across 25 categories, with extra depth in Japanese music and rock. The timeline offers **15 arrangements** you can edit independently of the style.

![English interface with lyrics, Flash Dial, Finish and an MP3 saver](docs/overview-en.png)

## Install

1. From `ComfyUI/custom_nodes`, run the command below. Or extract the [release ZIP](https://github.com/ukr8b3g-cmyk/ComfyUI-ACE-Music-Flash-Dial/releases/latest) so that `ComfyUI-ACE-Music-Flash-Dial/__init__.py` sits directly under `custom_nodes`.

   ```sh
   git clone https://github.com/ukr8b3g-cmyk/ComfyUI-ACE-Music-Flash-Dial.git
   ```

2. Put the [ComfyUI all-in-one checkpoint](https://huggingface.co/Comfy-Org/ACE-Music-V1-Flash) in `ComfyUI/models/checkpoints/` or a shared checkpoint folder. Tested on Windows with ComfyUI 0.49.0 and `ace_music_v1_flash_int8_convrot.safetensors`. Native Flash support is required. ACE-Step checkpoints are incompatible.
3. Restart ComfyUI and refresh the browser. To update a Git installation, run `git pull --ff-only` in the node folder. For a ZIP install, replace the node folder with the new release while ComfyUI is closed.

### Optional tools

- **Finish** uses SciPy and pyloudnorm. If either is missing, run `python -m pip install scipy pyloudnorm` with ComfyUI’s Python, then restart ComfyUI.
- **AI Caption and AI lyrics** use a local [Qwen3.5-4B GGUF](https://huggingface.co/unsloth/Qwen3.5-4B-GGUF) and [llama-server](https://github.com/ggml-org/llama.cpp/releases). You can generate music, edit text manually and use the timeline without them. Open **Music & AI settings → Text AI (LLM)** to check both files. [Setup and troubleshooting](docs/guide-en.md#text-ai)

## Make your first MP3

Drag a JSON file from the node’s `example_workflows` folder onto the canvas. Check the model selector and choose your installed checkpoint. All five workflows save V0 MP3s. [Listen to 76 vocal tracks and 124 instrumentals](https://ukr8b3g-cmyk.github.io/ComfyUI-ACE-Music-Flash-Dial/?lang=en).

| Workflow | What to do |
| --- | --- |
| [Flash Dial](example_workflows/ACE%20Music%20Flash%20Dial.json) | The empty Lyrics field gives you an instrumental. Choose a style, change **Max duration** from 120 to 36 seconds for a short test, then click **Run**. |
| [Lyrics + Dial](example_workflows/ACE%20Music%20Lyrics%20and%20Flash%20Dial.json) | Edit lyrics in the left node. The Lyrics selector on Dial shows the active source. Check Results after generation. |
| [Lyrics + Dial + Finish](example_workflows/ACE%20Music%20Finish.json) | Run once, then compare **A Original** and **B Finished** with **Match volume**. For another pass, use **Finish only** and select **Also save** to write a new file. |
| [Rap Metal A](example_workflows/Rap%20Metal%20A%20-%20Female%20Pickup.json) | Female vocal with a growl on the line before the chorus. |
| [Rap Metal C](example_workflows/Rap%20Metal%20C%20-%20Male%20Hook.json) | Male vocal with a growl on the first word of the chorus, followed by clean singing. |

To build a graph manually, add **audio → ACE Music → ACE Music Flash Dial** and connect AUDIO to a preview or save node. Lyrics and Finish are optional. Use the language selector next to the checkpoint to change the interface. **Vocals** selects the singing language. **Vocal** controls the singer and delivery.

### Try an instrumental from the listening page

[Listen to the 49 new instrumentals](https://ukr8b3g-cmyk.github.io/ComfyUI-ACE-Music-Flash-Dial/?lang=en&view=new) or start with [classical and chamber music](https://ukr8b3g-cmyk.github.io/ComfyUI-ACE-Music-Flash-Dial/?lang=en&genre=classical) or [African traditional instruments](https://ukr8b3g-cmyk.github.io/ComfyUI-ACE-Music-Flash-Dial/?lang=en&genre=africa). Open **ACE Music Flash Dial.json**, leave **Lyrics** empty and use the magnifier beside **Style**. Search for a title or instrument such as **Bach**, **kora** or **mbira**, then select a style and run the workflow. No text LLM is required.

The 49 examples correspond to 47 added styles and two existing ones, **Highlife** and **Cool Jazz**. Composer names describe the inspiration for original sketches. The examples use a 36-second limit and no LoRA. The presets are starting points, so results can differ from the recordings.

### City pop

[Listen to all three city pop tracks](https://ukr8b3g-cmyk.github.io/ComfyUI-ACE-Music-Flash-Dial/?lang=en&view=all&q=City%20Pop). In **Lyrics + Dial**, open the magnifier beside **Style** and search for `City Pop`. Leave vocals on Auto and enter lyrics to hear the preset’s singing style.

- **City Pop · Male Harmony** (118 BPM) pairs a high male lead with layered harmonies and two interlocking funk guitars.
- **City Pop · Female Twilight** (100 BPM) pairs a conversational female vocal with electric piano, strings and alto sax.

These two city pop samples use a 36-second limit with ABC and LoRA off. The original **City Pop** preset is still available.

### Rap metal

[Compare Rap Metal A and C](https://ukr8b3g-cmyk.github.io/ComfyUI-ACE-Music-Flash-Dial/?lang=en&view=all&q=Take%20the%20Long%20Way%20%C2%B7%20Rap%20Metal). The 36-second clips are excerpts. Both workflows use a 45-second limit, 112 BPM, a fixed seed (`367120`), a fixed Caption and Plan, and ABC off. Voice changes and timing can vary between generations.

For your own lyrics, start with **Lyrics + Dial**. Choose **Punk and Metal → Rap Metal A or C**, mark the hook with `[Chorus]`, then load the matching preset in **Timeline → Arrangement**. Check the line or word in **Pre-Chorus** before applying. [How the split works](docs/guide-en.md#arrangement-presets)

## Arrange and compare

- Search for **Melodic Noise Rock**, **Techno Kayo** or **JRPG**. The Japanese search terms “伝統音楽” and “民族音楽” each match 31 traditional styles. Try “民族音楽 ムビラ” to narrow the list. The automatic caption suggests a lead instrument when Lyrics is empty or contains only section tags. A manually edited or connected caption takes priority.
- **Surprise me** draws a style, a contrasting detail and section directions. Review the proposal, roll again or apply it. With lyrics, automatic style draws skip 47 instrumental presets. To keep one, select it manually and choose **Current style**.
- Open **Timeline**. Click **□** next to **×** to maximize the timeline. Click the same button again to restore its size without losing edits or zoom. Drag section boundaries, select a section to change vocals or guitar, and apply the arrangement. Hover over the small colored blocks on the node to read names and bar counts.
- **History / A-B → Re-render this take** reuses the saved music tokens from a draft. For EQ or level changes on the original audio, use **Finish only**. **Plan / ABC** lets you inspect and reuse the musical plan and score.

![Timeline with editable section lengths and lyrics](docs/timeline-en.png)

Duration is an upper limit. The model may change section lengths, omit lyrics or interpret instruments differently. For short songs, start with a short verse and chorus. [Detailed guide](docs/guide-en.md) · [Listen in the browser](https://ukr8b3g-cmyk.github.io/ComfyUI-ACE-Music-Flash-Dial/?lang=en)

---

<a id="japanese"></a>

## 日本語

ACE Music Flash Dial は、[ACE Music V1 Flash](https://github.com/ACE-Music/ACE-Music-V1-Flash) のチェックポイント1個で歌ものやインストを作れるComfyUIのカスタムノードです。日本の音楽とロックを中心に、電子音楽、ジャズ、劇伴、ゲーム音楽など、25カテゴリーに **音楽386スタイルとポッドキャスト8種類** を収録しています。タイムラインでは **15種類の構成プリセット** から曲の流れを選び、編集できます。

[▶ ブラウザーで作例を聴く](https://ukr8b3g-cmyk.github.io/ComfyUI-ACE-Music-Flash-Dial/?lang=ja) · [詳細ガイド](docs/guide-ja.md) · [English](#ace-music-flash-dial)

![左から歌詞、Flash Dial、仕上げとMP3保存](docs/overview-ja.png)

### 導入

1. `ComfyUI/custom_nodes` で次のコマンドを実行します。[リリースZIP](https://github.com/ukr8b3g-cmyk/ComfyUI-ACE-Music-Flash-Dial/releases/latest) を使う場合は、`custom_nodes/ComfyUI-ACE-Music-Flash-Dial/__init__.py` という配置になるよう展開します。

   ```sh
   git clone https://github.com/ukr8b3g-cmyk/ComfyUI-ACE-Music-Flash-Dial.git
   ```

2. [ComfyUI用一体型モデル](https://huggingface.co/Comfy-Org/ACE-Music-V1-Flash) を `ComfyUI/models/checkpoints/` または共有チェックポイントフォルダーに配置します。Windows、ComfyUI 0.49.0、`ace_music_v1_flash_int8_convrot.safetensors` で動作を確認しました。Flash標準ノードに対応したComfyUIが必要です。ACE-Step用モデルは使えません。
3. ComfyUIを再起動し、ブラウザーを再読み込みします。更新はノードのフォルダーで `git pull --ff-only` を実行します。ZIP版はComfyUIを閉じてからフォルダーを入れ替えます。

#### 必要な機能だけ追加する

- **仕上げ（Finish）** にはSciPyとpyloudnormを使います。足りない場合はComfyUIのPython環境で `python -m pip install scipy pyloudnorm` を実行し、ComfyUIを再起動します。
- **AIで曲調を作る・AI作詞** には [Qwen3.5-4BのGGUF](https://huggingface.co/unsloth/Qwen3.5-4B-GGUF) と [llama-server](https://github.com/ggml-org/llama.cpp/releases) を使います。通常の楽曲生成、手動入力、タイムラインの編集には不要です。「生成・AI設定 → 文章AI（LLM）」で両方の検出状況を確認できます。[導入方法と未検出時の対処](docs/guide-ja.md#text-ai)

### 最初の一曲

インストール先の `example_workflows` からJSONをキャンバスへドラッグし、モデル欄で導入したチェックポイントを選びます。作例5件はすべてMP3のV0で保存します。[歌もの76曲とインスト124曲を試聴する](https://ukr8b3g-cmyk.github.io/ComfyUI-ACE-Music-Flash-Dial/?lang=ja)

| ワークフロー | 操作 |
| --- | --- |
| [Flash Dial](example_workflows/ACE%20Music%20Flash%20Dial.json) | 初期状態は歌詞が空欄でインストになります。スタイルを選び、短く試すなら上限秒数を120秒から36秒に変えて実行します。 |
| [Lyrics ＋ Dial](example_workflows/ACE%20Music%20Lyrics%20and%20Flash%20Dial.json) | 左のノードで歌詞を編集します。中央のLyricsで採用元を確認し、実行後は「生成結果」で使われた内容を確認します。 |
| [Lyrics ＋ Dial ＋ Finish](example_workflows/ACE%20Music%20Finish.json) | 一度実行し、「音量を揃える」で「A 原音」と「B 補正後」を聴き比べます。調整後のファイルも残すには「保存も行う」にチェックを入れ、「仕上げだけ再実行」を押します。 |
| [Rap Metal A](example_workflows/Rap%20Metal%20A%20-%20Female%20Pickup.json) | 女性ボーカル。サビ直前の1行だけをデスボイスに指定します。 |
| [Rap Metal C](example_workflows/Rap%20Metal%20C%20-%20Male%20Hook.json) | 男性ボーカル。サビの最初の一語だけにデスボイスを指定し、続きは伸びやかに歌わせます。 |

手動で組むときは **audio → ACE Music → ACE Music Flash Dial** を追加し、AUDIOを再生または保存ノードにつなぎます。LyricsとFinishは必要に応じて追加してください。画面の言語はモデル右側、歌う言語は「歌唱言語」、歌い手や歌い方は「ボーカル」で変更します。

#### 試聴したインストを自分で作る

[新着インスト49曲](https://ukr8b3g-cmyk.github.io/ComfyUI-ACE-Music-Flash-Dial/?lang=ja&view=new)から、気になる曲を探してみてください。[クラシック・室内楽](https://ukr8b3g-cmyk.github.io/ComfyUI-ACE-Music-Flash-Dial/?lang=ja&genre=classical)や[アフリカの伝統音楽](https://ukr8b3g-cmyk.github.io/ComfyUI-ACE-Music-Flash-Dial/?lang=ja&genre=africa)に絞って聴くこともできます。

**ACE Music Flash Dial.json** を開き、**Lyrics は空欄**にします。スタイル横の虫眼鏡で「バッハ」「コラ」「ムビラ」などを検索し、曲調を選んで実行します。文章AI（LLM）は不要です。

新着49曲には、追加した47スタイルと既存の「ハイライフ」「クールジャズ」が対応しています。作曲家名を添えた曲は、その作風をヒントにしたオリジナルです。試聴曲は上限36秒、LoRAなしで生成しました。同じスタイルを選んでも演奏は毎回変わることがあります。

#### シティポップ

[シティポップ3曲を聴き比べる](https://ukr8b3g-cmyk.github.io/ComfyUI-ACE-Music-Flash-Dial/?lang=ja&view=all&q=シティポップ)。**Lyrics ＋ Dial** を開き、スタイル横の虫眼鏡で「シティポップ」を検索します。左のノードに歌詞を入れ、ボーカルは「おまかせ」にすると、各スタイルの歌い方を試せます。

- **シティポップ・男性多重コーラス**（118 BPM）「夏をほどいて」では、2本のギターの掛け合いに男性の高音とコーラスを重ねました。
- **シティポップ・女性ミディアム**（100 BPM）「ひとりの金曜日」では、語りかけるような女性の歌声にエレピ、弦、アルトサックスを合わせました。

このシティポップ2曲は上限36秒、ABCとLoRAはオフで生成しました。従来の「シティポップ」もそのまま選べます。

#### ラップメタル

[「遠回りしよう」のA・Cを聴き比べる](https://ukr8b3g-cmyk.github.io/ComfyUI-ACE-Music-Flash-Dial/?lang=ja&view=all&q=%E9%81%A0%E5%9B%9E%E3%82%8A%E3%81%97%E3%82%88%E3%81%86)。試聴は36秒の抜粋です。どちらの作例も上限45秒、112 BPM、Seed `367120`、CaptionとPlanは固定、ABCはOFFです。歌声の切り替わりやタイミングには生成ごとに差が出る場合があります。

自分の歌詞で試すなら、**Lyrics ＋ Dial** を開き、「パンク・メタル」でラップメタル A または C を選びます。歌詞のサビに `[Chorus]` を付け、「タイムライン → 構成プリセット」で同じ記号の構成を呼び出します。**Pre-Chorus** に入った一行または一語を確認して反映します。[歌詞の分け方と調整方法](docs/guide-ja.md#arrangement-presets)

### 曲調と構成を変える

- 虫眼鏡から「哀愁の轟音ギター」「テクノ歌謡」「和風 尺八」などを検索できます。「伝統音楽」「民族音楽」では該当する31種類を検索できます。「民族音楽 ムビラ」のように楽器名で絞り込めます。歌詞が空欄または構成タグのみなら、自動Captionに主旋律を担当する楽器が入ります。手動固定や外部入力のCaptionは保持します。
- **フルオート** では曲調、別ジャンルのアクセント、区間ごとの演奏を抽選します。内容を見てから再抽選や反映ができます。歌詞があるときは、インスト向けの47種類を自動抽選から外します。使いたい場合は手動で選び、抽選範囲を「今のスタイル」にします。
- **タイムライン** を開きます。右上の **×** の左にある **□** でタイムラインを最大化できます。もう一度押すと、編集内容とズーム倍率を保ったまま元のサイズに戻ります。区間の境界をドラッグして長さを変更します。区間ごとにボーカルやギターを指定できます。ノード上の小さな色付き区間にマウスを合わせると名前と小節数を確認できます。
- **履歴・比較 → この曲を仕上げる** では、下書きで保存した音楽トークンを使って再合成します。原音の音質や音量だけを調整する場合は **仕上げだけ再実行** を使います。**Plan / ABC** では楽曲プランと楽譜を確認・再利用できます。

![楽曲構成の変更と歌詞の割り当て](docs/timeline-ja.png)

指定秒数は上限です。区間の長さや楽器の指定にはばらつきがあり、歌詞の末尾が入らない場合もあります。短い試聴曲では、まずAメロとサビを各2行程度にすると確認しやすくなります。
