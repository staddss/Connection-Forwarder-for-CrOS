# Connection Forwarder for ChromeOS

ChromeOS（Baguette Linux / Android ARCVM）向けの **Isolated Web App（IWA）＋ Direct Sockets API** 版ポート転送アプリです。  
従来のChromeアプリ版 [Connection Forwarder](https://github.com/kzahel/connection-forwarder) の代替として、外部PCやスマホ（同一LAN）からChromebook内のローカルサーバーへTCP/UDP接続を転送します。  
  
<img width="883" height="796" alt="Screenshot 2026-12-19 18 34 11" src="https://github.com/user-attachments/assets/20650efc-ac55-412f-8477-da8e21f8b2a6" />

## 前提条件（個人用 / 非管理Chromebook）

1. Chromeブラウザで以下のフラグを **Enabled** に設定します。
   - `chrome://flags/#enable-isolated-web-app-dev-mode`
   - `chrome://flags/#enable-isolated-web-app-unmanaged-install`
2. Chromebookを再起動します。
3. ChromeOS設定 → アプリ → **「独立したウェブアプリをオンにする」** をオンにします。

## インストール手順

1. Chromeブラウザで **`chrome://iwa-dev`** を開きます（ChromeOS M158+）。
   - 旧バージョンのChromeOSでは `chrome://web-app-internals` のIsolated Web Appsセクションを使用します。
2. **+ Install** の **Signed Bundle** から `connection-forwarder.swbn`を選択してインストールします。
3. ランチャーから **Connection Forwarder for CrOS** を起動します。

※ 更新時は `chrome://iwa-dev` の **Update** ボタンから新しい `connection-forwarder.swbn` を選択すると上書き更新できます。

## ポート制限と設定例

Direct Sockets API のセキュリティ仕様により、待ち受けポート番号に制限があります。

| プロトコル | 待ち受けポート範囲 | 転送先ポート範囲 |
| :--- | :--- | :--- |
| TCP | `32678〜65535` | `1〜65535` |
| UDP | `1024〜65535` | `1〜65535` |

### プリセット例

| 名前 | 待ち受け | 転送先 | 用途 |
| :--- | :--- | :--- | :--- |
| Baguette HTTP (8080) | `0.0.0.0:38080` | `127.0.0.1:8080` | Linux開発環境のサーバをLAN公開 |
| Android ARCVM (8080) | `0.0.0.0:38081` | `100.115.92.2:8080` | Android環境のサーバをLAN公開 |

※ Baguette（127.0.0.1）宛ての場合、ChromeOSの自動転送が1024未満および予約ポート（2222,5355）を転送しないため、Linux側サーバも1024〜65535（2222,5355除く）で待ち受ける必要があります。

## 注意事項

- ポート転送は **Connection Forwarder for CrOS のウィンドウを開いている間のみ** 動作します（最小化は問題なし）。
- 設定ルールは `localStorage` に保存されます。他端末への移行やバックアップにはヘッダーの **エクスポート / インポート**（JSON）を利用してください。
- 手動インストールした IWA は他端末へ自動同期されません。
