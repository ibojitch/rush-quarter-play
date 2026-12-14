# キレ次元ラッシュ / Phase 5

ブラウザで遊ぶ：https://ibojitch.github.io/rush-quarter-play/

PC：WASD／矢印キーで移動、Jで攻撃、Kでガード、Spaceを押して離すとダッシュ。
スマートフォン：横持ち専用。開始時に対応ブラウザで全画面を試みます。画面が回らない場合は端末の回転ロックを解除し、横向きにしてください。 全画面が解除されたら、横向きにして「全画面に戻す」をタップできます。

このリポジトリはプレイ用の配信ファイルのみを収録しています。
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

確認: `node --test tests/*.mjs`。オフライン版を生成した場合は `node tests/browser-boss-flight.cjs`（PlaywrightとChromiumが必要）。
