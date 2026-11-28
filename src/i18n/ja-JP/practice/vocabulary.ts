export default {
  title: '読書用の単語リスト',
  card: {
    loading: 'ローカル辞書を読み込んでいます…',
    notFound: 'この単語はローカル辞書に収録されていないため、推測による意味は表示しません。',
    ielts: 'IELTS',
    uk: '英',
    us: '米',
    playUk: '{word} のイギリス英語の発音を再生',
    playUs: '{word} のアメリカ英語の発音を再生',
    sourceText: '対応する原文',
    audioMissing: '発音はまだ生成されていません',
    audioPreparing: '一部の発音を準備しています',
    audioFailed: '一部の発音を生成できませんでした',
    markKnownHint: '「覚えた」はすべての単語帳の同じ単語に反映されます',
    knownHint: 'すべての単語帳に反映済みです。読書中はハイライトされません',
    pendingHint:
      'まだローカルサーバーに同期されていません。同期されるまではこのブラウザーでのみ有効です。',
    storageError:
      'ブラウザーのストレージを利用できないため、この変更をこのブラウザーに保存できませんでした。',
  },
  page: {
    heading: 'マイ単語リスト',
    intro: '読書で出会った単語を、少しずつ自分の語彙にしていきましょう。',
    totalLabel: '収録語数',
    overview: {
      label: '学習の進捗',
      learning: '学習中',
      mastered: '覚えた',
      progress: '習得率',
      progressLabel: '覚えた単語の割合',
      progressHint: '知っている単語が増えるほど、読書が楽になります。',
    },
    lists: {
      title: 'ハイライトする単語リスト',
      hint: '読書中にハイライトする単語リストを選びます。覚えた単語はハイライトされません。',
      toggle: '読書中に{list}をハイライト',
    },
    groups: {
      label: '学習状況',
      learning: '学習中（{count}）',
      mastered: '覚えた（{count}）',
    },
    search: {
      label: '単語リストを検索',
      placeholder: '単語または中国語の意味で検索',
    },
    empty: {
      learning: 'このリストに学習中の単語はありません。',
      mastered: '覚えた単語はまだありません。「学習中」の単語を「覚えた」にできます。',
    },
    clearSearch: '検索をクリア',
    relearn: 'もう一度学習',
    entryAction: '{action}：{word}',
    pagination: {
      label: '単語リストのページ',
      previous: '前のページ',
      next: '次のページ',
      status: '{page} / {pages} · {words}',
    },
    footnote: '習得状態はすべての単語リストと本に適用され、ローカルサーバーに保存されます。',
  },
};
