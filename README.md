# Divsummit

月の手取り配当の目標への進み具合を追うスマホ用アプリ。1ファイルのHTMLで動き、通信なし。データは端末内（localStorage `mountain-v1`）。

## 構成
- `index.html` 入口（部品の読み込み順：core → ui → features → main）
- `js/core/` 計算とデータ（util, etf, model, calc, plan, stats, storage）
- `js/ui/` 共通の画面部品（dom, fields, sheet, tab-swipe）
- `js/features/` 画面ごと（holdings, etf-entry, home-cards, view-bar, mountain, analysis, log, settings）
- `css/` base / components / forms
- `tools/` build.py（1ファイル化。`--sample` でサンプル入り）、test_model.js、test_regress.js、test_ui.js、check_structure.py、make_icons.py

## 確認
    node tools/test_model.js        # 計算の単体テスト
    node tools/test_regress.js      # 計算結果の基準との一致
    node tools/test_ui.js           # ブラウザでの操作テスト（Chrome必要）
    python3 tools/check_structure.py --report

## 作り方
    python3 tools/build.py out.html            # 動作確認用
    python3 tools/build.py --sample out.html   # サンプル入り
- 整形: `prettier --write "js/**/*.js"`（幅110、.prettierrc）。1行200文字超は check_structure.py が警告
