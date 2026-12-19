# Connection Forwarder for CrOS

ChromeOS（Baguette Linux / Android ARCVM）向けの **Isolated Web App（IWA）＋ Direct Sockets API** 版ポートフォワーダーです。  
従来の Chrome アプリ版 `Connection Forwarder` の代替として、外部 PC やスマホ（同一 LAN）から Chromebook 内のローカルサーバーへ TCP / UDP 接続を転送します。  
  
<img width="883" height="796" alt="Screenshot 2026-12-19 18 34 11" src="https://github.com/user-attachments/assets/20650efc-ac55-412f-8477-da8e21f8b2a6" />

## 前提条件（個人用 / 非管理 Chromebook）

1. Chrome ブラウザで以下のフラグを **Enabled** に設定します。
   - `chrome://flags/#enable-isolated-web-app-dev-mode`
   - `chrome://flags/#enable-isolated-web-app-unmanaged-install`
2. Chromebook を再起動します。
3. ChromeOS **設定 → アプリ →「独立したウェブアプリをオンにする」** をオンにします。

## インストール手順

1. Chrome で **`chrome://iwa-dev`**（ChromeOS M158+）を開きます。
   - 旧バージョンの ChromeOS では `chrome://web-app-internals` の Isolated Web Apps セクションを使用します。
2. **+ Install** の **Signed Bundle** から `connection-forwarder.swbn`を選択してインストールします。
3. ランチャーから **Connection Forwarder for CrOS** を起動します。

※ 更新時は `chrome://iwa-dev` の **Update** ボタンから新しい `.swbn` を選択すると上書き更新できます。

## ポート制限と設定例

Direct Sockets API のセキュリティ仕様により、待ち受けポート番号に制限があります。

| プロトコル | 待ち受けポート範囲 | 転送先ポート範囲 |
| :--- | :--- | :--- |
| TCP | `32678〜65535` | `1〜65535` |
| UDP | `1024〜65535` | `1〜65535` |

### プリセット例

| 名前 | 待ち受け | 転送先 | 用途 |
| :--- | :--- | :--- | :--- |
| Baguette HTTP (8080) | `0.0.0.0:38080` | `127.0.0.1:8080` | Linux 環境の HTTP サーバーを LAN 公開 |
| Android ARCVM (8080) | `0.0.0.0:38081` | `100.115.92.2:8080` | Android 側アプリ（Termux等）を LAN 公開 |

## 注意事項

- ポート転送は **Connection Forwarder for CrOS のウィンドウを開いている間のみ** 動作します（最小化は問題ありません）。
- 設定ルールは `localStorage` に保存されます。他端末への移行やバックアップにはヘッダーの **エクスポート / インポート**（JSON）を利用してください。
- 手動インストールした IWA は他端末へ自動同期されません。
