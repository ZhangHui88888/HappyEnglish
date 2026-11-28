export default {
  title: '집중 듣기',
  library: {
    title: '집중 듣기 자료',
    subtitle:
      '한 문장씩 들어 봅니다. 얼마나 이해했는지 표시하거나, 문장을 받아쓰거나, 전체를 이어서 재생할 수 있습니다.',
  },
  actions: {
    fromChapter: '소설의 장에서 가져오기',
    customText: '직접 입력한 텍스트',
    rename: '‘{title}’ 이름 바꾸기',
    delete: '‘{title}’ 삭제',
    reviewWeak: '애매함·모르겠음 문장 연습 ({count})',
    dismiss: '메시지 닫기',
  },
  modes: {
    marking: '이해도 표시',
    dictation: '문장 받아쓰기',
    playback: '오디오 재생',
  },
  sources: {
    chapter: '소설의 장',
    custom: '직접 입력한 텍스트',
    story: 'AI 이야기',
  },
  card: {
    lastStudied: '마지막 학습: {date}',
    notStudied: '아직 학습하지 않았습니다',
    unrated: '미평가',
    dictation: '받아쓰기 {dictated}/{total}문장 · 평균 정답률 {accuracy}',
    noDictation: '아직 받아쓴 문장이 없습니다',
    openMode: '{mode}: {title}',
  },
  empty: {
    title: '아직 집중 듣기 자료가 없습니다',
    text: '다음 두 가지 방법으로 첫 자료를 추가할 수 있습니다.',
    chapter: '영어 텍스트가 있는 소설의 장을 가져옵니다. 각 문장 옆에서 원문도 볼 수 있습니다.',
    custom: '뉴스 기사나 대본 같은 영어 텍스트를 붙여 넣고 한 문장씩 연습합니다.',
  },
  chapterDialog: {
    title: '소설의 장 가져오기',
    hint: '영어 텍스트가 있는 장만 표시됩니다. 리더에서 장을 번역하면 여기에 나타납니다.',
    chapterCount: '영어 텍스트가 있는 장 {count}개',
    noBooks: '아직 영어 텍스트가 있는 장이 없습니다. 먼저 리더에서 장을 번역하세요.',
    allBooks: '모든 소설',
    paragraphCount: '영어 텍스트가 있는 단락 {count}개',
    imported: '가져옴',
    import: '가져오기',
    importAgain: '다시 가져오기',
    importLabel: '가져오기: {title}',
    importAgainLabel: '다시 가져오기: {title}',
    noChapters: '이 소설에는 영어 텍스트가 있는 장이 없습니다.',
  },
  customDialog: {
    title: '직접 텍스트 추가',
    titlePlaceholder: '예: 11월 28일 뉴스',
    textLabel: '영어 텍스트',
    textPlaceholder: '여기에 영어 텍스트를 붙여 넣으세요. 빈 줄로 새 단락을 시작합니다.',
    counter: '{count} / {max}',
    create: '자료 추가',
    textRequired: '영어 텍스트를 붙여 넣으세요.',
    textTooLong: '텍스트가 {max}자를 넘습니다. 줄이거나 두 개의 자료로 나누세요.',
    textNotEnglish: '텍스트에 영어 알파벳이 없습니다. 영어 텍스트를 붙여 넣으세요.',
  },
  renameDialog: {
    title: '자료 이름 바꾸기',
  },
  titleField: {
    required: '제목을 입력하세요.',
    tooLong: '제목은 최대 {max}자까지 입력할 수 있습니다.',
  },
  deleteDialog: {
    header: '자료 삭제',
    message:
      '‘{title}’ 자료를 삭제할까요? 문장, 표시 결과, 받아쓰기 기록도 함께 삭제되며 되돌릴 수 없습니다.',
  },
  import: {
    importing: '‘{title}’ 가져오는 중…',
    importingFromReader: '읽던 장을 가져오는 중…',
    confirming: '가져온 뒤에 장의 텍스트가 바뀌었습니다. 다시 가져올지 대화 상자에서 선택하세요.',
    created: '‘{title}’ 준비 완료: {count}문장.',
    reused: '‘{title}’ 자료는 이미 가져왔습니다. 학습 진행 상황은 그대로 유지됩니다.',
    replaced:
      '‘{title}’ 자료를 현재 장의 텍스트로 바꿨습니다. 집중 듣기 진행 상황은 처음부터 다시 시작합니다.',
    declined:
      '다시 가져오지 않았습니다. 자료에는 이전 텍스트와 학습 진행 상황이 그대로 남아 있습니다.',
    notTranslated:
      '집중 듣기에는 장의 영어 텍스트가 필요합니다. 리더에서 이 장을 번역한 다음 리더 도구 모음에서 집중 듣기를 다시 여세요.',
    changedHeader: '장의 텍스트가 바뀌었습니다',
    changedMessage:
      '이 장은 가져온 뒤에 수정되었습니다. 다시 가져오면 문장이 바뀌고 이 자료의 집중 듣기 진행 상황이 초기화됩니다.',
    replace: '다시 가져오고 초기화',
  },
  reader: {
    button: '집중 듣기: 이 장 연습',
  },
  mistakes: {
    title: '틀린 문장',
    subtitle:
      '마지막 받아쓰기에서 틀린 부분이 있었던 문장입니다. 완벽하게 받아쓰면 여기에서 빠집니다.',
    practiceAll: '이 문장들 연습하기',
    removeSelected: '선택한 문장 빼기 ({count})',
    selectAll: '이 페이지 모두 선택',
    selectSentence: '‘{material}’의 {ordinal}번째 문장 선택',
    lastInput: '입력한 내용: {input}',
    emptyInput: '입력한 내용이 없습니다',
    lastAccuracy: '정답률 {value}',
    empty: '틀린 문장이 없습니다. 받아쓰기에서 틀린 문장이 여기에 표시됩니다.',
    removeHeader: '오답 노트에서 빼기',
    removeMessage:
      '{count}개 문장을 오답 노트에서 뺄까요? 다시 받아쓰기에서 틀리면 다시 나타납니다.',
    removed: '{count}개 문장을 오답 노트에서 뺐습니다.',
  },
  picker: {
    label: '집중 듣기 자료',
    placeholder: '집중 듣기 자료 선택',
    filter: '자료 검색',
    empty: '아직 집중 듣기 자료가 없습니다. ‘집중 듣기’에서 추가하세요.',
  },
};
