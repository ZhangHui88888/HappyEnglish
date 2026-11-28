export default {
  title: '어휘력 테스트',
  kinds: {
    listening: '듣기 어휘력',
    reading: '읽기 어휘력',
  },
  kindHints: {
    listening: '단어를 듣고 뜻을 고릅니다.',
    reading: '단어를 보고 뜻을 고릅니다.',
  },
  overview: {
    latest: '최근 추정치',
    testedOn: '{date} 응시',
    notTested: '아직 응시하지 않았습니다',
    start: '테스트 시작',
    resume: '이어서 하기',
    unfinished: '{date}에 시작한 테스트를 아직 끝내지 않았습니다',
    answered: '{total}문항 중 {count}문항 답변 완료',
    restartHeader: '테스트를 처음부터 다시 할까요?',
    restartMessage:
      '{total}문항 중 {count}문항에 답했습니다. 다시 시작하면 이 답이 지워지고 같은 단어로 1번 문항부터 다시 합니다.',
  },
  explainer: {
    title: '추정 방법',
    sample:
      '가장 자주 쓰이는 영어 단어 {words}개를 빈도순으로 {size}개씩 {bands}개 구간으로 나눕니다. 구간마다 {perBand}개 단어를 무작위로 뽑아 모두 {questions}문항을 출제합니다.',
    score:
      '구간마다 아는 단어의 비율에 {size}을(를) 곱합니다. 그 합을 백 단위로 반올림한 값이 추정 어휘 수입니다.',
    kinds: '듣기 테스트는 귀로 알아듣는 단어를, 읽기 테스트는 글로 알아보는 단어를 측정합니다.',
    honest:
      '모르는 단어는 짐작하지 말고 ‘모르겠음’을 선택하세요. 운 좋게 맞힌 답은 추정치를 지나치게 높입니다.',
  },
  history: {
    title: '완료한 테스트',
    empty: '아직 완료한 테스트가 없습니다. 결과는 여기에 표시됩니다.',
    score: '{total}문항 중 {correct}문항 정답',
  },
  session: {
    question: '{total}문항 중 {n}번째 문항',
    readPrompt: '이 단어의 뜻은 무엇입니까?',
    listenPrompt: '단어를 들어 보세요. 뜻은 무엇입니까?',
    dontKnow: '모르겠음',
    ttsHint: '소리가 필요 없는 읽기 어휘력 테스트를 대신 볼 수 있습니다.',
    allAnswered: '모든 문항에 답했습니다. 제출하면 결과를 볼 수 있습니다.',
    submit: '제출하기',
    newTest: '새 테스트 시작',
  },
  result: {
    estimate: '추정 어휘 수',
    score: '{total}개 중 {correct}개를 알고 있습니다',
    chartTitle: '빈도 구간별 아는 단어의 비율',
    band: '{from}~{to}위 단어: {asked}개 중 {correct}개를 알고 있습니다',
    axis: '빈도 순위: 왼쪽일수록 자주 쓰이는 단어입니다.',
    missedTitle: '몰랐던 단어',
    noMissed: '이번 테스트의 단어를 모두 알고 있었습니다.',
    missedLater:
      '몰랐던 단어 목록은 테스트를 본 기기에만 남으며, 단어 노트에 저장하거나 버리면 더 이상 표시되지 않습니다.',
    saveAll: '모두 단어 노트에 저장',
    saving: '저장하는 중… {done} / {total}',
    allSaved: '{count}개 단어를 모두 단어 노트에 저장했습니다.',
    partlySaved: '{total}개 중 {saved}개를 저장했습니다.',
    back: '어휘력 테스트로 돌아가기',
    dismiss: '목록 버리기',
    playWord: '‘{word}’ 재생',
  },
};
