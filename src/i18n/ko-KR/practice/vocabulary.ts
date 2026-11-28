export default {
  title: '읽기 단어 목록',
  card: {
    loading: '로컬 사전을 읽는 중…',
    notFound: '이 단어는 로컬 사전에 없어 추측한 뜻을 표시하지 않습니다.',
    ielts: 'IELTS',
    uk: '영',
    us: '미',
    playUk: '{word}의 영국식 발음 재생',
    playUs: '{word}의 미국식 발음 재생',
    sourceText: '대응하는 원문',
    audioMissing: '발음이 아직 생성되지 않았습니다',
    audioPreparing: '일부 발음을 준비하고 있습니다',
    audioFailed: '일부 발음을 생성하지 못했습니다',
    markKnownHint: '암기 완료는 모든 단어장의 같은 단어에 적용됩니다',
    knownHint: '모든 단어장에 적용되었으며 읽을 때 더 이상 강조 표시되지 않습니다',
    pendingHint:
      '아직 로컬 서버에 동기화되지 않았습니다. 동기화되기 전까지는 이 브라우저에서만 적용됩니다.',
    storageError:
      '브라우저 저장소를 사용할 수 없어 이 변경 사항을 현재 브라우저에 저장하지 못했습니다.',
  },
  page: {
    heading: '내 단어 목록',
    intro: '읽으면서 만난 단어를 하나씩 내 어휘로 만들어 보세요.',
    totalLabel: '수록 단어',
    overview: {
      label: '학습 진행 상황',
      learning: '학습할 단어',
      mastered: '암기 완료',
      progress: '암기율',
      progressLabel: '암기한 단어 비율',
      progressHint: '아는 단어가 늘수록 읽기가 조금씩 쉬워집니다.',
    },
    lists: {
      title: '강조 표시할 단어 목록',
      hint: '읽을 때 강조 표시할 단어 목록을 고르세요. 암기한 단어는 건너뜁니다.',
      toggle: '읽을 때 {list} 강조 표시',
    },
    groups: {
      label: '학습 상태',
      learning: '학습할 단어 {count}',
      mastered: '암기 완료 {count}',
    },
    search: {
      label: '단어 목록 검색',
      placeholder: '단어나 중국어 뜻으로 검색',
    },
    empty: {
      learning: '이 목록에 학습할 단어가 없습니다.',
      mastered: '아직 암기 완료한 단어가 없습니다. ‘학습할 단어’에서 암기 완료로 표시하세요.',
    },
    clearSearch: '검색 지우기',
    relearn: '다시 학습',
    entryAction: '{action}: {word}',
    pagination: {
      label: '단어 목록 페이지',
      previous: '이전 페이지',
      next: '다음 페이지',
      status: '{page} / {pages} · {words}',
    },
    footnote: '암기 상태는 모든 단어 목록과 책에 적용되며 로컬 서버에 저장됩니다.',
  },
};
