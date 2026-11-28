export default {
  title: '집중 듣기 연습',
  modes: {
    marking: '이해도 표시',
    dictation: '문장 받아쓰기',
    playback: '오디오 재생',
  },
  scopes: {
    review: '복습',
    errors: '틀린 문장',
  },
  progress: '{current} / {total}',
  sentenceNumber: '{n}번째 문장',
  fromMaterial: '출처: {title}',
  backToListening: '집중 듣기로 돌아가기',
  empty: {
    review:
      '복습할 문장이 없습니다. 애매함이나 모르겠음으로 표시한 문장도, 완벽하지 않은 받아쓰기도 없습니다.',
    errors: '틀린 문장이 없습니다. 먼저 문장 받아쓰기를 해 보세요.',
  },
  toolbar: {
    options: '듣기 설정',
    report: '보고서',
  },
  options: {
    slowSpeed: '느린 재생 속도',
    autoPlay: '문장이 나오면 자동으로 재생',
  },
  audio: {
    slow: '느리게',
    stop: '정지',
  },
  source: {
    show: '원문 보기',
    hide: '원문 숨기기',
  },
  marking: {
    prompt: '듣고 나서 얼마나 이해했는지 표시하세요.',
    ratingGroup: '얼마나 이해했습니까?',
    hints: {
      understood: '80% 이상',
      fuzzy: '일부만 이해함',
      lost: '거의 모르겠음',
    },
    lastRating: '지난번: {rating}',
  },
  dictation: {
    prompt: '들리는 문장을 입력하세요.',
    placeholder: '들은 내용을 입력하세요…',
    keyHint: 'Enter 제출 · Shift+Enter 줄바꿈',
    imeHint:
      '입력기가 글자를 조합하는 중입니다. 조합이 끝날 때까지 Enter와 단축키가 동작하지 않습니다.',
    names: '이 문장의 인명(채점하지 않음):',
    score: '{total}개 단어 중 {matched}개 정답',
    accept: '정답으로 처리',
    accepted: '정답으로 처리했습니다',
    tryAgain: '다시 시도',
    expected: '정답: {word}',
    status: {
      match: '정답',
      wrong: '틀린 단어',
      missing: '빠진 단어',
      extra: '추가된 단어',
      given: '주어진 단어(채점 안 함)',
    },
  },
  playback: {
    list: '문장 목록',
    jump: '{n}번째 문장부터 재생',
    loopOne: '한 문장 반복',
    showEnglish: '영어 보기',
    hideEnglish: '영어 숨기기',
  },
  report: {
    title: '보고서',
    finished: '이번 연습을 끝까지 마쳤습니다.',
    unrated: '미평가',
    averageAccuracy: '받아쓰기 평균 정답률',
    noDictation: '아직 받아쓰기를 하지 않았습니다',
    reviewTitle: '애매하거나 모르겠거나 완벽하지 않은 문장',
    reviewEmpty: '복습할 문장이 없습니다. 잘했습니다!',
    dictationScore: '받아쓰기 {percent}%',
    practiceAgain: '이 문장들 다시 연습하기',
    saveFailed: '학습 시간을 저장하지 못했습니다.',
  },
};
