// Bilingual illustrative branches. These do not claim optimal play in all continuations.
const LESSON_COMPARISONS = {
  "bk_stalemate": {
    "ply": 0,
    "alternative": [
      "Qf6+",
      "Kg8"
    ],
    "main": {
      "ja": "Qf7はチェックではなく、黒には合法手がないためステイルメイトで引き分けになります。",
      "en": "Qf7 is not check and leaves Black no legal move: stalemate."
    },
    "other": {
      "ja": "Qf6+ならチェックとなり、黒キングはg8へ逃げます。ゲームは続きます。",
      "en": "Qf6+ gives check and Black can escape to g8. The game continues."
    },
    "theme": "stalemate"
  },
  "bk_mate": {
    "ply": 2,
    "alternative": [
      "g3",
      "Nf6"
    ],
    "main": {
      "ja": "白のg4でキングの斜めの弱点が開き、黒のQh4#が成立します。",
      "en": "After White's g4, Black can checkmate with ...Qh4#."
    },
    "other": {
      "ja": "白のg3はh4を利かせるので、教材の即詰みは起きません。g3が唯一の最善という意味ではありません。",
      "en": "White's g3 controls h4, preventing the immediate queen mate. This does not mean g3 is the only good move."
    },
    "theme": "kingSafety"
  },
  "bk_castling": {
    "ply": 0,
    "alternative": [
      "Kd2",
      "Kd7"
    ],
    "main": {
      "ja": "O-Oはキングをg1、ルークをf1へ移すキング側キャスリングです。",
      "en": "O-O shelters the king on g1 and places the rook on f1."
    },
    "other": {
      "ja": "Kd2も合法ですが、キングを動かした白は以後キャスリングできません。黒のKd7は一例です。",
      "en": "Kd2 is legal but permanently loses White's castling right. ...Kd7 is an illustrative reply."
    },
    "theme": "castle"
  },
  "bk_enpassant": {
    "ply": 1,
    "alternative": [
      "e6"
    ],
    "main": {
      "ja": "exd6はd5のポーンをアンパッサンで取る、直後だけ使える特別な手です。",
      "en": "exd6 captures the pawn on d5 en passant, immediately after it moved two squares."
    },
    "other": {
      "ja": "e6も合法ですが、この後はアンパッサンの権利が消えます。悪手と断定する比較ではありません。",
      "en": "e6 is legal too, but the en passant opportunity disappears after this turn. This is not a universal quality ranking."
    },
    "theme": "enpassant"
  },
  "op_london": {
    "ply": 4,
    "alternative": [
      "Bg5",
      "e6",
      "e3"
    ],
    "main": {
      "ja": "Bf4はロンドン・システムの代表的なビショップ配置で、e5に影響します。",
      "en": "Bf4 is the London System's characteristic bishop placement and influences e5."
    },
    "other": {
      "ja": "Bg5でf6を狙い、黒がe6ならナイトの後ろにクイーンが見える。白はe3でd4を支えよう。",
      "en": "Bg5 targets f6. After e6 the queen is behind the knight. White can reinforce d4 with e3."
    },
    "theme": "plans"
  },
  "pr_pin": {
    "ply": 6,
    "alternative": [
      "Be3"
    ],
    "main": {
      "ja": "Bg5はf6ナイトをd8の黒クイーンへピンします。e7が空いている点が重要です。",
      "en": "Bg5 pins the knight on f6 to the queen on d8 because e7 has been cleared."
    },
    "other": {
      "ja": "Be3もビショップの展開ですが、f6ナイトをクイーンへピンする配置ではありません。",
      "en": "Be3 also develops a bishop, but it does not pin the f6 knight to the queen."
    },
    "theme": "pin"
  },
  "cb_checkcapture": {
    "ply": 0,
    "alternative": [
      "Rd2",
      "Qxd2"
    ],
    "main": {
      "ja": "Rxd3+はクイーンを取ると同時にキングへチェックをかけます。",
      "en": "Rxd3+ captures the queen and checks the king."
    },
    "other": {
      "ja": "Rd2なら黒クイーンにQxd2でルークを取られてしまいます。盤面にある直接の脅威に注目しましょう。",
      "en": "After Rd2, Black can capture the rook with ...Qxd2. Notice immediate threats."
    },
    "theme": "capture"
  },
  "cb_knightfork2": {
    "ply": 0,
    "alternative": [
      "Nb5"
    ],
    "main": {
      "ja": "Ne4+はf6キングにチェックをかけつつ、d2クイーンを攻撃します。",
      "en": "Ne4+ checks the king on f6 while attacking the queen on d2."
    },
    "other": {
      "ja": "Nb5は合法ですが、チェックとクイーン攻撃を同時には実現しません。戦術の好機を逃す例です。",
      "en": "Nb5 is legal but misses the opportunity to attack king and queen together."
    },
    "theme": "fork"
  },
  "cb_smother": {
    "ply": 1,
    "alternative": [
      "Rxf7",
      "Qxf7"
    ],
    "main": {
      "ja": "黒が...Kg8を選ぶと、Nh6+のダブルチェックからクイーンを捨てる窒息メイトが成立します。",
      "en": "After ...Kg8, the double check Nh6+ leads to a smothered mate with a queen sacrifice."
    },
    "other": {
      "ja": "黒が...Rxf7でナイトを取っても、Qxf7で白クイーンがルークを取り返せます。同じ窒息メイトにはなりませんが、白の攻めは続きます。",
      "en": "After ...Rxf7, White answers Qxf7 and wins the rook. This avoids the smothered-mate pattern, but White's attack continues."
    },
    "theme": "defense"
  },
  "cb_decoy": {
    "ply": 1,
    "alternative": [
      "Qd5",
      "Bxd5+"
    ],
    "main": {
      "ja": "黒が...Kh8とキングを逃がすとNf7+でキングとクイーンをフォークでき、クイーンを取れます。",
      "en": "After ...Kh8, Nf7+ forks the king and queen, allowing White to capture the queen."
    },
    "other": {
      "ja": "黒が...Qd5でチェックを遮っても、白はBxd5+でクイーンを取れます。フォークの形は出ませんが、この防御でも黒クイーンを失います。",
      "en": "Black can block the check with ...Qd5, but Bxd5+ captures the queen. The fork does not appear in this line, yet the defense also loses the queen."
    },
    "theme": "defense"
  },
  "cb_interference": {
    "ply": 1,
    "alternative": [
      "Kf7",
      "c8=Q"
    ],
    "main": {
      "ja": "黒が...Rxc7ならdxc7でルークを取り返して昇格へ進めます。掲載手順は応手の一例です。",
      "en": "After ...Rxc7, dxc7 wins the rook and advances toward promotion. This is one possible defensive line."
    },
    "other": {
      "ja": "黒が...Kf7とキングを動かしても、白はc8=Qで昇格できます。別の...Bxd6にはRxd6で白ルークがビショップを取れます。",
      "en": "If Black moves the king with ...Kf7, White can promote with c8=Q. Against ...Bxd6 instead, White can capture the bishop with Rxd6."
    },
    "theme": "defense"
  },
  "cb_windmill": {
    "ply": 1,
    "alternative": [
      "Qc3",
      "Bxc3+"
    ],
    "main": {
      "ja": "黒が...Kg8と逃げると、白はRg7+から風車を回し、ポーンを取りながら攻められます。ほかの応手でも同じ手順になるわけではありません。",
      "en": "After ...Kg8, White can return with Rg7+ and continue the windmill to collect pawns. Other defenses lead to different lines."
    },
    "other": {
      "ja": "黒が...Qc3で発見チェックを遮っても、Bxc3+で白ビショップがクイーンを取ります。...Qe5もBxe5+で同様です。風車の連続チェックは止まっても、攻めを防ぎきれません。",
      "en": "Black can block the discovered check with ...Qc3, but Bxc3+ captures the queen. Likewise ...Qe5 allows Bxe5+. The repeated windmill stops, but the attack still succeeds."
    },
    "theme": "defense"
  },
  "cb_rookfile": {
    "ply": 0,
    "alternative": [
      "Ra7"
    ],
    "main": {
      "ja": "Ra8+は8段目からg8の黒キングへ横方向のチェックをかけます。",
      "en": "Ra8+ attacks the king on g8 along the eighth rank."
    },
    "other": {
      "ja": "Ra7ではキングへの直接のチェックになりません。ルークの着地点で横方向の利きが変わります。",
      "en": "Ra7 does not check the king directly. The rook's rank matters."
    },
    "theme": "check"
  },
  "eg_rookbehind": {
    "ply": 0,
    "alternative": [
      "Rb8+",
      "Kh7"
    ],
    "main": {
      "ja": "Ra1ではルークがaポーンの後ろにつき、前進路をふさぎません。",
      "en": "Ra1 puts the rook behind its a-pawn without blocking promotion."
    },
    "other": {
      "ja": "Rb8+もチェックですが、ルークは通過ポーンの後ろから離れます。黒キングはh7に逃げられます。",
      "en": "Rb8+ gives check but leaves the rook off the pawn's file; the black king can escape to h7."
    },
    "theme": "plans"
  },
  "eg_passadvance": {
    "ply": 0,
    "alternative": [
      "Kd2",
      "Kh7"
    ],
    "main": {
      "ja": "a7は通過ポーンを昇格の一歩手前へ進めます。",
      "en": "a7 brings the passed pawn one square from promotion."
    },
    "other": {
      "ja": "Kd2はキングの活動を進めますが、ポーンの前進は1手先送りです。黒キングもh7へ進めます。",
      "en": "Kd2 develops the king but postpones the pawn push; Black's king can approach to h7."
    },
    "theme": "tempo"
  },
  "pr_trade": {
    "ply": 2,
    "alternative": [
      "Nf3",
      "dxe4"
    ],
    "main": {
      "ja": "exd5のあと黒にはQxd5と取り返す手があり、交換の先を読む必要があります。",
      "en": "After exd5, Black can recapture with ...Qxd5. Read the entire exchange."
    },
    "other": {
      "ja": "Nf3も展開手ですが黒には...dxe4があります。その後の取り返しまで読んで判断しましょう。",
      "en": "Nf3 develops a knight but permits ...dxe4. Calculate the possible recapture before evaluating the line."
    },
    "theme": "capture"
  },
  "op_italian": {
    "ply": 5,
    "alternative": [
      "Nf6",
      "d3"
    ],
    "main": {
      "ja": "Bc5は白の弱点f2をにらむ。",
      "en": "Bc5 eyes the vulnerable f2-pawn."
    },
    "other": {
      "ja": "Nf6がe4を狙ったら、d3で守りながらc1のビショップの道を開こう。",
      "en": "Meet the attack on e4 with d3, opening a diagonal for the c1-bishop."
    },
    "theme": "plans"
  },
  "op_ruylopez": {
    "ply": 5,
    "alternative": [
      "Nf6",
      "O-O"
    ],
    "main": {
      "ja": "a6でビショップに行き先を選ばせる。",
      "en": "The a-pawn asks the bishop to decide where to go."
    },
    "other": {
      "ja": "ベルリン防御のNf6には、先にキャスリングする手がある。e4を取られたらルークをe1へ出す筋に注目。",
      "en": "Against the Berlin, castle first. If Black takes on e4, consider bringing the rook to e1."
    },
    "theme": "plans"
  },
  "op_sicilian": {
    "ply": 3,
    "alternative": [
      "Nc6",
      "d4",
      "cxd4",
      "Nxd4"
    ],
    "main": {
      "ja": "d6でe5を押さえ、c8のビショップの道を開ける。",
      "en": "The d6-pawn covers e5 and frees the c8-bishop."
    },
    "other": {
      "ja": "Nc6でd4を狙われても中央で交換できる。d4で取り返した白ナイトを黒ナイトが狙う点に注目。",
      "en": "White can still open the center with d4. After the exchange the c6-knight attacks White’s knight on d4."
    },
    "theme": "plans"
  },
  "op_french": {
    "ply": 4,
    "alternative": [
      "e5",
      "c5",
      "c3"
    ],
    "main": {
      "ja": "Nc3はe4を守り、中央に駒を集める。",
      "en": "Nc3 defends e4 and develops a piece."
    },
    "other": {
      "ja": "e5で中央を閉じたら、黒はc5で土台のd4を攻める。白はc3で支えよう。",
      "en": "After e5 locks the center, Black strikes at the base on d4 with c5. Reinforce it with c3."
    },
    "theme": "plans"
  },
  "op_qgd": {
    "ply": 3,
    "alternative": [
      "dxc4",
      "e3",
      "Nf6",
      "Bxc4"
    ],
    "main": {
      "ja": "e6でd5を支えて中央に残る。",
      "en": "The e6-pawn supports Black’s foothold on d5."
    },
    "other": {
      "ja": "黒がc4を取ったら、e3でビショップの道を開く。Nf6なら展開しながら取り返せる。",
      "en": "If Black accepts, e3 clears the bishop’s path. After Nf6, recapture and develop in one move."
    },
    "theme": "plans"
  },
  "op_carokann": {
    "ply": 4,
    "alternative": [
      "e5",
      "Bf5",
      "Nf3"
    ],
    "main": {
      "ja": "Nc3でe4を守り、交換に備える。",
      "en": "Nc3 protects e4 and prepares to recapture."
    },
    "other": {
      "ja": "白がe5と進めば、黒はe6で道を閉じる前にBf5。白はNf3で中央を支える。",
      "en": "When White advances, develop with Bf5 before e6 shuts the diagonal. White supports the center with Nf3."
    },
    "theme": "plans"
  },
  "op_scotch": {
    "ply": 7,
    "alternative": [
      "Nf6",
      "Nxc6",
      "bxc6",
      "e5"
    ],
    "main": {
      "ja": "Bc5でd4のナイトに圧力をかける。",
      "en": "Bc5 adds pressure to the knight on d4."
    },
    "other": {
      "ja": "Nf6はe4を狙う。先にc6で交換してからe5と進めば、今度は白がナイトを追える。",
      "en": "Nf6 attacks e4. Exchange on c6 first, then push e5 to chase the knight."
    },
    "theme": "plans"
  },
  "op_scandinavian": {
    "ply": 3,
    "alternative": [
      "Nf6",
      "d4",
      "Nxd5"
    ],
    "main": {
      "ja": "Qxd5はすぐに取り返すが、Nc3でクイーンが狙われる。",
      "en": "Qxd5 restores material immediately but allows Nc3 with tempo."
    },
    "other": {
      "ja": "黒が取り返すのを遅らせたら、白はd4で中央を確保。黒はナイトでd5を取り返せる。",
      "en": "Use the delay to claim the center with d4. Black can then recover the pawn with the knight."
    },
    "theme": "plans"
  },
  "op_kingsindian": {
    "ply": 11,
    "alternative": [
      "c5",
      "d5"
    ],
    "main": {
      "ja": "e5はd4に圧力をかけ、中央の形を問う。",
      "en": "The e5 thrust challenges d4."
    },
    "other": {
      "ja": "反対側からc5でもd4を攻められる。白はd5と押し、c6とe6を押さえて場所を広げる。",
      "en": "Black can challenge d4 from the other side with c5. Advance to d5 to gain space and control c6 and e6."
    },
    "theme": "plans"
  },
  "op_english": {
    "ply": 1,
    "alternative": [
      "c5",
      "Nc3",
      "Nc6",
      "g3"
    ],
    "main": {
      "ja": "e5は白のd4進出に備える。",
      "en": "The e5-pawn controls d4."
    },
    "other": {
      "ja": "左右対称の形では、白はg3でビショップをg2に出す準備をし、長い対角線を使おう。",
      "en": "In the symmetrical line, prepare Bg2 with g3 to use the long diagonal."
    },
    "theme": "plans"
  },
  "op_kingsgambit": {
    "ply": 3,
    "alternative": [
      "exf4",
      "Nf3"
    ],
    "main": {
      "ja": "Bc5はポーンを取らずにf2を狙う。",
      "en": "Bc5 declines the pawn and targets f2."
    },
    "other": {
      "ja": "黒がf4を取ったらNf3でh4を守ろう。クイーンのチェックに備えながら展開できる。",
      "en": "After Black accepts, Nf3 controls h4, guarding against a queen check while developing."
    },
    "theme": "plans"
  },
  "op_vienna": {
    "ply": 3,
    "alternative": [
      "Nc6",
      "Bc4",
      "Bc5"
    ],
    "main": {
      "ja": "Nf6は白のe4を攻める。",
      "en": "Nf6 attacks e4."
    },
    "other": {
      "ja": "Nc6はe5を守る。白はBc4でf7に照準を合わせ、黒もBc5でf2を狙える。",
      "en": "Nc6 guards e5. Aim at f7 with Bc4, and watch for Black targeting f2 in return."
    },
    "theme": "plans"
  },
  "op_petrov": {
    "ply": 5,
    "alternative": [
      "Nxe4",
      "Qe2",
      "Nf6",
      "Nc6+"
    ],
    "main": {
      "ja": "d6で先に白ナイトを追うと、発見チェックの仕掛けを避けられる。",
      "en": "Drive the white knight away with d6 first to avoid a discovered check."
    },
    "other": {
      "ja": "すぐに取り返すとQe2が黒ナイトを攻撃。Nf6にNc6+で白クイーンのチェックとナイトのクイーン取りが重なる。",
      "en": "After the immediate recapture, Qe2 attacks the knight. If it retreats to f6, Nc6+ uncovers check and attacks Black’s queen."
    },
    "theme": "plans"
  },
  "op_slav": {
    "ply": 3,
    "alternative": [
      "dxc4",
      "Nf3",
      "Nf6",
      "e3"
    ],
    "main": {
      "ja": "c6でd5を守り、c8のビショップの道を残す。",
      "en": "The c6-pawn defends d5 without blocking the c8-bishop."
    },
    "other": {
      "ja": "黒がすぐ取ればクイーンズ・ギャンビット・アクセプテッドに移る。ナイトを出し、e3からBxc4を準備しよう。",
      "en": "Taking immediately transposes to the Queen’s Gambit Accepted. Develop the knight and prepare Bxc4 with e3."
    },
    "theme": "plans"
  },
  "op_nimzo": {
    "ply": 4,
    "alternative": [
      "Nf3",
      "b6",
      "g3"
    ],
    "main": {
      "ja": "Nc3はe4を支えるが、Bb4のピンを許す。",
      "en": "Nc3 supports e4 but allows the pin with Bb4."
    },
    "other": {
      "ja": "先にNf3ならc3にピンの標的がない。黒がb6でBb7を準備したら、白もg3から同じ対角線を争える。",
      "en": "With Nf3 there is no target on c3. When b6 prepares Bb7, use g3 to contest the same diagonal."
    },
    "theme": "plans"
  },
  "op_dutch": {
    "ply": 5,
    "alternative": [
      "g6",
      "g3",
      "Bg7"
    ],
    "main": {
      "ja": "e6はf5を支え、黒マスのビショップの道を開く。",
      "en": "The e6-pawn reinforces f5 and frees the dark-squared bishop."
    },
    "other": {
      "ja": "黒がg6からBg7を狙えば、白もg3でBg2を準備できる。黒のビショップがd4に向くことを覚えておこう。",
      "en": "If Black prepares Bg7 with g6, White can prepare Bg2 with g3. Watch the possible pressure down the long diagonal toward d4."
    },
    "theme": "plans"
  }
};
