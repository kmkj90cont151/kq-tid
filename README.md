# 在線位置情報ビューア

京急、都営浅草線、京成線、松戸線の在線を、簡略配線図と列車一覧で表示するGitHub Pages向けサイトです。
京成では上部の線区ボタンで表示範囲を選べます。公式列車別時刻表は列車カードからダイアログで開きます。

## データ取得

| 路線 | 取得元・更新方法 |
| --- | --- |
| 京成・松戸線 | ブラウザが京成公式JSONを直接読む。表示中の路線は15秒ごとに取得 |
| 京急 | ActionsがChallenge 2026のODPTから取得し、Pagesに表示用JSONを配信 |
| 都営浅草線 | Actionsが通常のODPTから取得。公開駅時刻表で一部を補完 |

Actionsは約5分間隔で実行します。混雑やデプロイ待ちで遅れる場合があります。画面の「最終取得」は、京急・都営ではActionsが取得した時刻、京成系ではブラウザが取得した時刻です。京急・都営の取得時刻が15分以上前の場合は更新遅延が表示されます。

## GitHubでの設定

1. リポジトリの **Settings → Secrets and variables → Actions → New repository secret** から以下の2件を登録します。キーはソースコードと配信ファイルに含めません。

   | Secret名 | 値 |
   | --- | --- |
   | `ODPT_KEIKYU_CONSUMER_KEY` | 京急データを利用できるChallenge 2026専用キー |
   | `ODPT_TOEI_CONSUMER_KEY` | 都営浅草線を取得できる通常のODPTキー |

2. **Settings → Pages → Build and deployment → Source** を **GitHub Actions** にします。
3. 変更済みの `web/`、`scripts/collect_odpt.py`、`scripts/serve_site.py`、`.github/workflows/deploy-pages.yml` を既定ブランチへ反映します。Actionsの **Build and Deploy Pages → Run workflow** から手動で確認できます。
4. ログの `keikyu: ok` と `toei: ok`、およびPagesのデプロイ成功を確認します。公開URL配下の `data/odpt/keikyu.json` と `data/odpt/toei.json` には取得状態と、成功時の取得時刻・表示用データが入ります。

ワークフローが `web/` から配信物を生成します。Cloudflare Workerの設定や `site/` のアップロードは不要です。ODPTの片方が失敗しても、他方と京成系は配信します。ログに `not_configured` が出た場合はSecret名を、`http_error` の場合はキーやデータ利用権限を確認してください。

京急は[Challenge 2026の限定データ](https://ckan.odpt.org/dataset/keikyu__r_train_location)で、品川・泉岳寺間は対象外です。公開前に利用条件を確認してください。提供が終了して取得できなくなった場合も、画面から公式在線ページを開けます。

## ローカル確認

```powershell
python scripts/collect_odpt.py --output site
python scripts/serve_site.py --skip-build --port 8000
```

ローカルで実データを取得する場合も、同じ名前の環境変数を設定してから実行します。キーなしでは未設定の状態を確認できます。京成公式サーバーがローカルのオリジンを許可していない場合、京成系はGitHub Pages上で確認してください。

- [ODPT開発者サイト](https://developer.odpt.org/)
- [京急公式在線](https://app-kq.net/web/jp/html/zaisen.html)
- [京成公式在線](https://zaisen.tid-keisei.jp/html/zaisen.html?line=1)
