# 作業ルール
- 返事は結論から。専門用語を避け簡潔に（ユーザーはスマホのみ）。
- GitHubなど外部への反映は、ユーザーが「反映して」と明示するまでしない。
- 更新のたびに mountain-preview.html（動作確認用）・mountain-sample.html・ソース一式を渡す。
- 毎回、コードと部品の最適化（重複・未使用の削除）を行い、check_structure.py を 0/0 にする。
- 提出前に test_model / test_regress / test_ui / check_structure を全部通す。
- 機能・画面ごとにファイルを分ける。各ファイル冒頭に「役割／依存／公開」を書く。
- 電池：タイマー・常駐処理を使わない。保存は変更があるときだけ。
