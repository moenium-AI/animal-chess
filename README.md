# 🐱 どうぶつチェス | Animal Chess

**動物たちと遊んで、チェスを学ぼう。** インストール不要の無料ブラウザゲーム。スマートフォンとPCで遊べます。

**[🎮 ゲームをプレイする / Play now](https://moenium-ai.github.io/animal-chess/)**

[English](#english) · [開発情報 / Development](#development--開発情報)

## ゲームの特徴

- **4つの表示モード**：精巧な動物フィギュアの「ミニチュア」、「ドット絵 高精細」、「ドット絵 クラシック」、クラシックと動物セットを選べる「シンプル」。
- **かわいい駒たち**：キングはライオン、クイーンはネコ、ルークはクマ、ビショップはフクロウ、ナイトは馬、ポーンはヒヨコ。
- **宴会場の演出**：取られた駒は馬車に乗って宴会場へ。食事、飲み物、お昼寝を楽しみます。
- **対戦**：10段階のコンピューター対戦と、同じ端末での2人対戦。ヒント機能もあります。
- **学習**：80教材、160問の理解度チェック、80問のチェスパズル、解説付き名局20局。
- **棋譜と便利な機能**：PGNの読み込み・再生、駒の種類の表示、日本語・英語の切り替え。
- **音楽**：オリジナルBGM全10曲。自動再生、1曲リピート、ON/OFFに対応。

### パズルの復習と定跡の比較

「パズル」では入門・初級・中級・挑戦の4段階と、手数やテーマを組み合わせて選べます。間違えたりヒントを使ったりした問題は「復習」に入ります。最初からヒントなしで一度も間違えずに解くと、クリア記録を残したまま復習リストから外れます。

「まなぶ」の定跡17教材では、本線と別の手順を盤上で再生して、次の一手の狙いを比べられます。

設定や学習進捗はブラウザ内の `localStorage` に保存されます。アカウント登録は不要です。

---

## English

**Learn and play chess with a cast of adorable animals.** Animal Chess is a free, installation-free browser game for desktop and mobile.

**[🎮 Play Animal Chess](https://moenium-ai.github.io/animal-chess/)**

### Features

- **Four visual styles:** handcrafted-looking Miniature pieces, HD Pixel art, Classic Pixel art, and Simple pieces with classic and animal sets.
- **Animal chess pieces:** lion king, cat queen, bear rook, owl bishop, horse knight, and chick pawn.
- **A lively banquet:** captured pieces travel by carriage to a banquet hall, where they eat, drink, and nap.
- **Play chess:** ten computer difficulty levels, local two-player mode, and move hints.
- **Learn chess:** 80 lessons, 160 comprehension questions, 80 puzzles, and 20 annotated famous games.
- **Useful tools:** PGN import and replay, optional piece-type badges, Japanese/English language support, and ten original background-music tracks.

### Review puzzles and compare openings

Filter puzzles by difficulty (Starter, Easy, Intermediate or Challenge), length and theme. A mistake or a hint adds a puzzle to Review. Solve it from the start without hints or mistakes to remove it from Review and keep your completion record.

In Learn, replay the main line and an alternative in each of the 17 opening lessons to compare the plans.

Your settings and learning progress are saved locally in your browser using `localStorage`. No account is needed.

---

## Development / 開発情報

- [Development guide / 開発ガイド](docs/dev-notes.md)
- [Changelog / 主な更新履歴](docs/CHANGELOG.md)
- [Technical research and audits / 技術検証・監査記録](docs/)

The game is played directly at the link above. Technical instructions and historical experiment results are kept in `docs/`, separate from this introduction.

## ライセンス / Licenses

© Animal Chess contributors. All rights reserved.

無料でプレイできます。本作独自のコード・画像・音楽・教材の改変や再配布について、一般向けの利用許諾は設定されていません。同梱の [chess.js](js/chess.js) には BSD 2-Clause が適用されます。[権利表示と第三者ライセンス全文](LICENSE.txt)

The game is free to play. No general license to modify or redistribute the original work is granted. The bundled [chess.js](js/chess.js) uses the BSD 2-Clause License. See [notices and full third-party terms](LICENSE.txt).
