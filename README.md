[日本語](#japanese) · [▶ Listen to samples / 試聴する](https://ukr8b3g-cmyk.github.io/ComfyUI-ACE-Music-Flash-Dial/)

# ACE Music Flash Dial

Make songs and instrumentals in ComfyUI with one [ACE Music V1 Flash](https://github.com/ACE-Music/ACE-Music-V1-Flash) checkpoint. Start with a style, edit the arrangement on a timeline, then compare takes. The 24 categories include 337 music styles and 8 podcast presets, with extra depth in Japanese music and rock.

![English interface with lyrics, Flash Dial, Finish and an MP3 saver](docs/overview-en.png)

## Install

1. From `ComfyUI/custom_nodes`, run the command below. Or extract the [release ZIP](https://github.com/ukr8b3g-cmyk/ComfyUI-ACE-Music-Flash-Dial/releases/latest) so that `ComfyUI-ACE-Music-Flash-Dial/__init__.py` sits directly under `custom_nodes`.

   ```sh
   git clone https://github.com/ukr8b3g-cmyk/ComfyUI-ACE-Music-Flash-Dial.git
   ```

2. Put the [ComfyUI all-in-one checkpoint](https://huggingface.co/Comfy-Org/ACE-Music-V1-Flash) in `ComfyUI/models/checkpoints/` or a shared checkpoint folder. Tested on Windows with ComfyUI 0.49.0 and `ace_music_v1_flash_int8_convrot.safetensors`. Native Flash support is required. ACE-Step checkpoints are incompatible.
3. Restart ComfyUI and refresh the browser. To update a Git installation, run `git pull --ff-only` in the node folder. For a ZIP install, replace the node folder with the new release while ComfyUI is closed.

Composing and manually editing lyrics require no separate LLM. **Finish** uses SciPy and pyloudnorm. If missing, run `python -m pip install scipy pyloudnorm` with ComfyUI’s Python. Optional AI writing uses a local Qwen3.5-4B GGUF and llama-server. See the [setup guide](docs/guide-en.md#local-ai-lyrics).

## Make your first MP3

Drag an installed JSON file from `example_workflows` onto the canvas. All five examples save V0 MP3.

| Workflow | What to do |
| --- | --- |
| [Flash Dial](example_workflows/ACE%20Music%20Flash%20Dial.json) | Select your checkpoint. Pick a category and style, set Max duration to 36 seconds and run. Clear Lyrics for an instrumental. |
| [Lyrics + Dial](example_workflows/ACE%20Music%20Lyrics%20and%20Flash%20Dial.json) | Edit lyrics in the left node. The Lyrics selector on Dial shows the active source. Check Results after generation. |
| [Lyrics + Dial + Finish](example_workflows/ACE%20Music%20Finish.json) | Compare A Original and B Finished with volume matching. Use Finish only to adjust the same take. |
| [Rap Metal A](example_workflows/Rap%20Metal%20A%20-%20Female%20Pickup.json) | Female vocal with a growl on the line before the chorus. |
| [Rap Metal C](example_workflows/Rap%20Metal%20C%20-%20Male%20Hook.json) | Male vocal with a growl on the first word, followed by a clean melodic hook. |

[Compare the two 36-second clips](https://ukr8b3g-cmyk.github.io/ComfyUI-ACE-Music-Flash-Dial/?view=new&lang=en). The workflows use a 45-second limit with a fixed caption and plan. For your own lyrics, match Rap Metal A or C in **Punk and Metal** with the same **Arrangement** preset in Timeline.

To build a graph manually, add **audio → ACE Music → ACE Music Flash Dial** and connect AUDIO to a preview or save node. Lyrics and Finish are optional. Use the language selector next to the checkpoint to change the interface. **Vocals** sets the language of the singing.

## Arrange and compare

- Search for **Melodic Noise Rock**, **Techno Kayo** or **JRPG**. The automatic caption suggests a lead instrument when Lyrics is empty or contains only section tags. A manual or connected caption keeps your text.
- **Surprise me** draws a style, a contrasting detail and section directions. Review the proposal, roll again or apply it. Try the widest range for less predictable combinations.
- Open **Timeline**. Drag section boundaries, select a section to change vocals or guitar, and apply the arrangement. Hover over the small colored blocks on the node to read names and bar counts.
- **History / A-B** lets you compare takes. Reuse the music tokens to finish a draft. **Plan / ABC** lets you inspect and reuse the musical plan and score.

![Timeline with editable section lengths and lyrics](docs/timeline-en.png)

Duration is an upper limit. The model may change section lengths, omit lyrics or interpret instruments differently. For short songs, start with a short verse and chorus. [Detailed guide](docs/guide-en.md) · [Listen in the browser](https://ukr8b3g-cmyk.github.io/ComfyUI-ACE-Music-Flash-Dial/?lang=en)

---

<a id="japanese"></a>

## 日本語

ACE Music Flash Dial は、[ACE Music V1 Flash](https://github.com/ACE-Music/ACE-Music-V1-Flash) のチェックポイント1個で歌ものやインストを作れるComfyUIのカスタムノードです。24カテゴリーに音楽337スタイルとポッドキャスト8種類を収録。日本の音楽とロックを手厚くし、電子音楽、ジャズ、劇伴、ゲーム音楽などにも対応します。

[▶ ブラウザーで作例を聴く](https://ukr8b3g-cmyk.github.io/ComfyUI-ACE-Music-Flash-Dial/?lang=ja) · [詳細ガイド](docs/guide-ja.md) · [English](#ace-music-flash-dial)

![左から歌詞、Flash Dial、仕上げとMP3保存](docs/overview-ja.png)

### 導入

1. `ComfyUI/custom_nodes` で次のコマンドを実行します。[リリースZIP](https://github.com/ukr8b3g-cmyk/ComfyUI-ACE-Music-Flash-Dial/releases/latest) を使う場合は、`custom_nodes/ComfyUI-ACE-Music-Flash-Dial/__init__.py` という配置になるよう展開します。

   ```sh
   git clone https://github.com/ukr8b3g-cmyk/ComfyUI-ACE-Music-Flash-Dial.git
   ```

2. [ComfyUI用一体型モデル](https://huggingface.co/Comfy-Org/ACE-Music-V1-Flash) を `ComfyUI/models/checkpoints/` または共有チェックポイントフォルダーに配置します。Windows、ComfyUI 0.49.0、`ace_music_v1_flash_int8_convrot.safetensors` で動作を確認しました。Flash標準ノードに対応したComfyUIが必要です。ACE-Step用モデルは使えません。
3. ComfyUIを再起動し、ブラウザーを再読み込みします。更新はノードのフォルダーで `git pull --ff-only` を実行します。ZIP版はComfyUIを閉じてからフォルダーを入れ替えます。

通常の作曲・手動での歌詞編集にLLMは不要です。**Finish** に必要なSciPyとpyloudnormがない場合は、ComfyUIのPython環境で `python -m pip install scipy pyloudnorm` を実行してください。AI作詞やAIによる曲調作成を使う場合は、[詳細ガイド](docs/guide-ja.md)に沿ってQwen3.5-4BのGGUFとllama-serverを用意します。

### 最初の一曲

インストール先の `example_workflows` からJSONをキャンバスへドラッグします。5つともMP3のV0で保存します。

| ワークフロー | 操作 |
| --- | --- |
| [Flash Dial](example_workflows/ACE%20Music%20Flash%20Dial.json) | モデルとスタイルを選び、上限秒数を36秒にして実行。インストはLyricsを空にします。 |
| [Lyrics ＋ Dial](example_workflows/ACE%20Music%20Lyrics%20and%20Flash%20Dial.json) | 左のノードで歌詞を編集します。中央のLyricsで採用元を確認し、実行後は「生成結果」で使われた内容を確認します。 |
| [Lyrics ＋ Dial ＋ Finish](example_workflows/ACE%20Music%20Finish.json) | 音量を揃えて「A 原音」と「B 補正後」を聴き比べます。「仕上げだけ再実行」で同じ演奏のまま調整できます。 |
| [Rap Metal A](example_workflows/Rap%20Metal%20A%20-%20Female%20Pickup.json) | 女性ボーカル。サビ直前の1行だけをデスボイスに指定します。 |
| [Rap Metal C](example_workflows/Rap%20Metal%20C%20-%20Male%20Hook.json) | 男性ボーカル。サビの最初の一語から伸びやかな歌声へ切り替えます。 |

[「遠回りしよう」の2曲を聴き比べる](https://ukr8b3g-cmyk.github.io/ComfyUI-ACE-Music-Flash-Dial/?view=new&lang=ja)。試聴は36秒の抜粋です。作例は上限45秒で、CaptionとPlanを固定しています。自分の歌詞で試すときは「パンク・メタル」のスタイルと、タイムラインの「構成プリセット」で同じ A または C を選びます。

手動で組むときは **audio → ACE Music → ACE Music Flash Dial** を追加し、AUDIOを再生または保存ノードにつなぎます。LyricsとFinishは必要に応じて追加してください。画面の言語はモデル右側、歌う言語は「歌唱言語」で変更します。

### 曲調と構成を変える

- 虫眼鏡から「哀愁の轟音ギター」「テクノ歌謡」「和風 尺八」などを検索できます。歌詞が空欄または構成タグのみなら、自動Captionに主旋律を担当する楽器が入ります。手動固定や外部入力のCaptionは保持します。
- **フルオート** では曲調、別ジャンルのアクセント、区間ごとの演奏を抽選します。内容を見てから再抽選や反映ができます。意外な組み合わせを試すなら「幅広く」を選んでください。
- **タイムライン** を開き、区間の境界をドラッグして長さを変更します。区間ごとにボーカルやギターを指定できます。ノード上の小さな色付き区間にマウスを合わせると名前と小節数を確認できます。
- **履歴・比較** で複数の演奏を聴き比べ、気に入った下書きの音楽トークンを再利用して仕上げられます。**Plan / ABC** では楽曲プランと楽譜を確認・再利用できます。

![楽曲構成の変更と歌詞の割り当て](docs/timeline-ja.png)

指定秒数は上限です。区間の長さや楽器の指定にはばらつきがあり、歌詞の末尾が入らない場合もあります。短い試聴曲では、まずAメロとサビを各2行程度にすると確認しやすくなります。
