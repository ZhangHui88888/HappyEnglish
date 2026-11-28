export default {
  title: '語彙力テスト',
  kinds: {
    listening: 'リスニング語彙',
    reading: 'リーディング語彙',
  },
  kindHints: {
    listening: '単語を聞いて、その意味を選びます。',
    reading: '単語を見て、その意味を選びます。',
  },
  overview: {
    latest: '最新の推定',
    testedOn: '{date} に受験',
    notTested: 'まだ受験していません',
    start: 'テストを始める',
    resume: '続きから',
    unfinished: '{date} に始めたテストが未完了です',
    answered: '{total} 問中 {count} 問に解答済み',
    restartHeader: 'テストを最初からやり直しますか？',
    restartMessage:
      '{total} 問中 {count} 問に解答済みです。やり直すとこれらの解答は消え、同じ単語で第 1 問から始まります。',
  },
  explainer: {
    title: '推定のしくみ',
    sample:
      'よく使われる英単語 {words} 語を、頻度順に {size} 語ずつ {bands} 段階に分けています。各段階から {perBand} 語をランダムに選び、全部で {questions} 問を出題します。',
    score:
      '段階ごとに、知っていた単語の割合に {size} を掛けます。その合計を百の位で四捨五入した値が推定語彙数です。',
    kinds: 'リスニングテストは聞いてわかる単語を、リーディングテストは読んでわかる単語を測ります。',
    honest:
      'わからないときは当てずっぽうで答えず、「わからない」を選んでください。まぐれ当たりがあると推定値が高く出すぎます。',
  },
  history: {
    title: '受験済みのテスト',
    empty: 'まだ受験したテストはありません。結果はここに表示されます。',
    score: '{total} 問中 {correct} 問正解',
  },
  session: {
    question: '第 {n} 問（全 {total} 問）',
    readPrompt: 'この単語の意味はどれですか？',
    listenPrompt: '単語を聞いてください。意味はどれですか？',
    dontKnow: 'わからない',
    ttsHint: '音声を使わないリーディング語彙のテストを受けることもできます。',
    allAnswered: 'すべての問題に解答しました。提出すると結果が表示されます。',
    submit: '提出する',
    newTest: '新しいテストを始める',
  },
  result: {
    estimate: '推定語彙数',
    score: '{total} 語中 {correct} 語を知っていました',
    chartTitle: '頻度の段階ごとの既知率',
    band: '{from}～{to} 位の単語：{asked} 語中 {correct} 語を知っていました',
    axis: '頻度順位：左ほどよく使われる単語です。',
    missedTitle: 'わからなかった単語',
    noMissed: 'このテストの単語はすべて知っていました。',
    missedLater:
      'わからなかった単語の一覧は、テストを受けた端末にだけ残り、単語ノートに追加するか破棄すると表示されなくなります。',
    saveAll: 'すべて単語ノートに追加',
    saving: '追加しています… {done} / {total}',
    allSaved: '{count} 語すべてを単語ノートに追加しました。',
    partlySaved: '{total} 語中 {saved} 語を追加しました。',
    back: '語彙力テストに戻る',
    dismiss: '一覧を破棄',
    playWord: '「{word}」を再生',
  },
};
