# キレ次元ラッシュ / Phase 5

ブラウザで遊ぶ：https://ibojitch.github.io/rush-quarter-play/

PC：WASD／矢印キーで移動、Jで攻撃、Kでガード、Spaceを押して離すとダッシュ。
スマートフォン：横持ち専用。開始時に対応ブラウザで全画面を試みます。画面が回らない場合は端末の回転ロックを解除し、横向きにしてください。 全画面が解除されたら、横向きにして「全画面に戻す」をタップできます。

このリポジトリがキレ次元ラッシュの開発元と GitHub Pages の配信元です。旧版のリポジトリは履歴・資料の保管用で、ゲームの実行・開発には不要です。
Three.jsのライセンスは [vendor/package/LICENSE](vendor/package/LICENSE) を参照してください。

## 素材（Kenney / CC0 1.0）

Kenney公式の [Impact Sounds 1.0](https://kenney.nl/assets/impact-sounds) と [Sci-fi Sounds 1.0](https://kenney.nl/assets/sci-fi-sounds)。両ZIPの同梱 License.txt を確認済み。[CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) の素材です。配布元のZIPと照合し、選んだ10ファイルだけを `assets/se/` に収録しました。元のOggはリネームのみで、バイト列は変更していません。

| 用途 | ゲーム内ファイル | パック／元のファイル名（各ZIPの Audio/） |
| --- | --- | --- |
| 通常攻撃の空振り | `swing.ogg` | Sci-fi Sounds / `thrusterFire_001.ogg` |
| 通常攻撃の命中 | `hit.ogg` | Impact Sounds / `impactPunch_medium_002.ogg` |
| ダッシュ攻撃の命中 | `dash-hit.ogg` | Impact Sounds / `impactPunch_heavy_001.ogg` |
| プレイヤー被弾 | `hurt.ogg` | Impact Sounds / `impactSoft_heavy_001.ogg` |
| 通常ガード | `guard.ogg` | Impact Sounds / `impactPlate_medium_002.ogg` |
| ハゲダッシュ | `dash.ogg` | Sci-fi Sounds / `spaceEngineSmall_001.ogg` |
| イボ再生 | `warts.ogg` | Sci-fi Sounds / `slime_000.ogg` |
| キレビーム発動 | `beam-start.ogg` | Sci-fi Sounds / `laserRetro_002.ogg` |
| 木箱破壊 | `box.ogg` | Impact Sounds / `impactWood_heavy_002.ogg` |
| ロボット撃破 | `robot.ogg` | Sci-fi Sounds / `explosionCrunch_001.ogg` |

ジャストガード（上昇するベル）、ビーム照射中（シームレスなハム音）、戦闘クリア（上昇する短いファンファーレ）、ゲームオーバー（下降音）はWeb Audio用にゲーム内で合成します。この4音に外部音源はありません。個別の素材が取得・デコードできなかった場合も、同じ操作を妨げない短い合成音に切り替えます。

## ステージ2「魔導研究所」
- モノリス撃破後の「ステージ2へ」で研究所に進みます。
- テスト開始ステージは、通常タイトルで「音声」を4秒以内に6回（3往復）切り替えると選べます。ボスだけなら URL に `?drill=dounkos` を付けます。
- ドウンコスはHP50%で戦闘を止めずに第2形態へ。撃破時のみカットインのボイスを再生し、最後の爆発音から2秒後にファンファーレが鳴ります。
- 撃破ボイスのクレジットは [DOUNKOS-VOICE.txt](assets/DOUNKOS-VOICE.txt) を参照してください。

### ボスの飛翔攻撃（プレビュー）

- Stage 1: モノリスの遠距離技「上空追尾」。SHOOT 自機用の銀白色のミサイル形状を移植。追尾中は橙色、着弾前の最後の1秒は着弾円を赤色で固定する。既存の第2形態専用ウンポミサイルはそのまま。
- Stage 2: ドウンコスの杖先からウンポ弾を発射。警告帯は弾道を示し、判定は飛翔中の弾だけ。障害物、区画境界、射程端、プレイヤーとの接触で爆散。第2形態では連射する。

## 開発・回帰テスト

- ローカルで遊ぶ：`python serve.py`（既定はこのPCのみ）。スマホからLANで試すときだけ `python serve.py --lan`。
- 単体・回帰テスト：Node.js 24 で `node --test tests/*.mjs`。
- ブラウザ起動確認：Playwright と Chromium を用意して、`python serve.py --port 8879 --no-open` を起動し、`node tests/browser/smoke.cjs http://127.0.0.1:8879/`。PCと横持ちスマホ相当の両方を一時プロファイルで確認します。
- オフライン版：`python tools/build_phase5_offline.py` で、現行コードと素材をまとめた `offline.html` を生成。生成物はGitに入れません。`node tests/browser/smoke.cjs --file` で起動を検証できます。
- `tests/browser-*.cjs` は Playwright と Chromium を使用します。ローカルで起動したURLを引数に渡せます。Chromiumの実行ファイルは `NOARUSH_CHROMIUM` で指定できます。

## 素材編集・生成

- [モノリス編集元](authoring/boss-asset/ASSET_SPEC.md)：Blenderファイル、造形・モーションの生成コード、プレビュー・構造検査。編集用ディレクトリで生成し、ゲーム用GLBへの反映は確認後に行います。
- `tools/build_black_iron_gate.py`・`tools/render_phase5_title.py`：Blenderで門・タイトル画像を生成。実行すると `assets/` の対応する素材を書き換えるため、作業コピーで実行してください。
- プレイヤーの実行時モデルは `assets/ibojitch_chibi.glb`（いぼじっち v15）、相棒は `assets/kirejitch.glb`（きれじっち v8）。どちらも従来の動作クリップを引き継いでいます。旧版の `tools/build_ibojitch_v12.py` は v12 の編集用 Blender ファイル、v4 の頭部原型、置換前のゲーム用 GLB（コミット `76b52d9`）から、軽量化したモデルと既存の4クリップ、イボ再生用の形状を生成します。
- `tools/add_ibojitch_wart_growth.py`・`tools/redistribute_ibojitch_warts.py`・`tools/refit_kirejitch_bandage.py`：入力GLBを残し、別パスへイボや絆創膏の調整版を書き出します。引数は各スクリプトの `--help`。
- `node tools/render-finisher-portrait.mjs <Python> <Chromium> <新規出力.png>`：配信済みのカットイン画像を上書きせずに生成します。


### ゲーム内フォント

見出し・決め台詞・ボス名・フェーズ／状態・攻撃予告は [Dela Gothic One](https://github.com/syakuzen/DelaGothic)（SIL OFL 1.1）、操作・説明は [ラノベPOP（オリジナル版）](https://www.fontna.com/blog/1706.html)（M+ FONTSのライセンスに準拠）。書体は字形を変えずにWOFF2に変換し、許諾文・著作権表示とともに `assets/fonts/` に収録。オフライン版も外部通信なしで同じ書体を表示します。
