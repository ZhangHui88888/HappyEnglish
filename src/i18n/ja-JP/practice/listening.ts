export default {
  title: '精聴',
  library: {
    title: '精聴の教材',
    subtitle:
      '一文ずつ聞き込みましょう。聞き取れた度合いを記録したり、文を書き取ったり、全文を続けて再生したりできます。',
  },
  actions: {
    fromChapter: '小説の章から追加',
    customText: 'カスタムテキスト',
    rename: '「{title}」の名前を変更',
    delete: '「{title}」を削除',
    reviewWeak: 'あいまい・わからない文を練習（{count}）',
    dismiss: 'メッセージを閉じる',
  },
  modes: {
    marking: '聞き取り評価',
    dictation: '一文ディクテーション',
    playback: '音声再生',
  },
  sources: {
    chapter: '小説の章',
    custom: 'カスタムテキスト',
    story: 'AIストーリー',
  },
  card: {
    lastStudied: '最終学習：{date}',
    notStudied: 'まだ学習していません',
    unrated: '未評価',
    dictation: 'ディクテーション済み {dictated}/{total} 文 · 平均正答率 {accuracy}',
    noDictation: 'まだディクテーションした文はありません',
    openMode: '{mode}：{title}',
  },
  empty: {
    title: '精聴の教材はまだありません',
    text: '次の二つの方法で最初の教材を追加できます。',
    chapter: '英語のテキストがある小説の章を取り込みます。各文の横で原文も確認できます。',
    custom: 'ニュース記事や台本など、好きな英文を貼り付けて一文ずつ練習します。',
  },
  chapterDialog: {
    title: '小説の章を取り込む',
    hint: '英語のテキストがある章だけが表示されます。リーダーで章を翻訳すると、ここに表示されます。',
    chapterCount: '英語のテキストがある章：{count} 件',
    noBooks: '英語のテキストがある章はまだありません。先にリーダーで章を翻訳してください。',
    allBooks: 'すべての小説',
    paragraphCount: '英語のテキストがある段落：{count} 件',
    imported: '取り込み済み',
    import: '取り込む',
    importAgain: 'もう一度取り込む',
    importLabel: '取り込む：{title}',
    importAgainLabel: 'もう一度取り込む：{title}',
    noChapters: 'この小説には英語のテキストがある章がありません。',
  },
  customDialog: {
    title: 'カスタムテキストを追加',
    titlePlaceholder: '例：11月28日のニュース',
    textLabel: '英文',
    textPlaceholder: 'ここに英文を貼り付けてください。空行で新しい段落になります。',
    counter: '{count} / {max}',
    create: '教材を追加',
    textRequired: '英文を貼り付けてください。',
    textTooLong: 'テキストが {max} 文字を超えています。短くするか、二つの教材に分けてください。',
    textNotEnglish: 'テキストに英字が含まれていません。英文を貼り付けてください。',
  },
  renameDialog: {
    title: '教材の名前を変更',
  },
  titleField: {
    required: 'タイトルを入力してください。',
    tooLong: 'タイトルは {max} 文字以内で入力してください。',
  },
  deleteDialog: {
    header: '教材を削除',
    message:
      '「{title}」を削除しますか？文、評価、ディクテーションの結果もすべて削除され、元に戻せません。',
  },
  import: {
    importing: '「{title}」を取り込んでいます…',
    importingFromReader: '読んでいた章を取り込んでいます…',
    confirming:
      '取り込み後に章のテキストが変更されています。もう一度取り込むかどうかをダイアログで選んでください。',
    created: '「{title}」の準備ができました（{count} 文）。',
    reused: '「{title}」は取り込み済みです。学習の進捗はそのまま残ります。',
    replaced: '「{title}」を現在の章のテキストに更新しました。精聴の進捗は最初からになります。',
    declined: 'もう一度は取り込みませんでした。教材には以前のテキストと学習の進捗が残ります。',
    notTranslated:
      '精聴には章の英語テキストが必要です。リーダーでこの章を翻訳してから、リーダーのツールバーから精聴をもう一度開いてください。',
    changedHeader: '章のテキストが変更されました',
    changedMessage:
      'この章は取り込み後に変更されています。もう一度取り込むと文が置き換わり、この教材の精聴の進捗がリセットされます。',
    replace: '取り込み直してリセット',
  },
  reader: {
    button: '精聴：この章を練習',
  },
  mistakes: {
    title: '間違えた文',
    subtitle:
      '直近のディクテーションで間違いがあった文です。すべて正しく書き取れると、ここから外れます。',
    practiceAll: 'これらの文を練習',
    removeSelected: '選択した文を外す（{count}）',
    selectAll: 'このページをすべて選択',
    selectSentence: '「{material}」の {ordinal} 文目を選択',
    lastInput: '入力：{input}',
    emptyInput: '入力はありませんでした',
    lastAccuracy: '正答率 {value}',
    empty: '間違えた文はありません。ディクテーションで間違えた文がここに表示されます。',
    removeHeader: '間違いノートから外す',
    removeMessage:
      '{count} 文を間違いノートから外しますか？もう一度ディクテーションで間違えると、また表示されます。',
    removed: '{count} 文を間違いノートから外しました。',
  },
  picker: {
    label: '精聴の教材',
    placeholder: '精聴の教材を選択',
    filter: '教材を絞り込む',
    empty: '精聴の教材はまだありません。「精聴」で追加してください。',
  },
};
