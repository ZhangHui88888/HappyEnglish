export default {
  title: 'Teste de vocabulário',
  kinds: {
    listening: 'Vocabulário auditivo',
    reading: 'Vocabulário de leitura',
  },
  kindHints: {
    listening: 'Você ouve cada palavra e escolhe o significado.',
    reading: 'Você vê cada palavra e escolhe o significado.',
  },
  overview: {
    latest: 'Última estimativa',
    testedOn: 'Feito em {date}',
    notTested: 'Ainda não feito',
    start: 'Começar o teste',
    resume: 'Continuar',
    unfinished: 'Teste não concluído de {date}',
    answered: '{count} de {total} respondidas',
    restartHeader: 'Recomeçar o teste?',
    restartMessage:
      'Você respondeu {count} de {total} perguntas. Ao recomeçar, essas respostas são apagadas e o teste volta à pergunta 1 com as mesmas palavras.',
  },
  explainer: {
    title: 'Como a estimativa é calculada',
    sample:
      'O teste abrange as {words} palavras mais frequentes do inglês, divididas em {bands} faixas de {size} palavras. De cada faixa, {perBand} palavras são sorteadas: {questions} perguntas no total.',
    score:
      'Em cada faixa, a proporção de palavras que você conhece é multiplicada por {size}. A soma, arredondada para a centena mais próxima, é o seu vocabulário estimado.',
    kinds:
      'O teste auditivo mede as palavras que você reconhece ao ouvir; o de leitura, as que você reconhece ao ler.',
    honest:
      'Escolha “Não sei” em vez de chutar: acertos por sorte deixam a estimativa alta demais.',
  },
  history: {
    title: 'Testes concluídos',
    empty: 'Nenhum teste concluído ainda. Seus resultados aparecerão aqui.',
    score: 'Acertos: {correct} / {total}',
  },
  session: {
    question: 'Pergunta {n} de {total}',
    readPrompt: 'O que esta palavra significa?',
    listenPrompt: 'Ouça a palavra. O que ela significa?',
    dontKnow: 'Não sei',
    ttsHint: 'Você também pode fazer o teste de vocabulário de leitura, que não precisa de som.',
    allAnswered: 'Todas as perguntas foram respondidas. Entregue o teste para ver seu resultado.',
    submit: 'Entregar o teste',
    newTest: 'Começar um novo teste',
  },
  result: {
    estimate: 'Vocabulário estimado',
    score: 'Você conhece {correct} de {total} palavras',
    chartTitle: 'Palavras conhecidas por faixa de frequência',
    band: 'Palavras {from}–{to}: {correct} de {asked} conhecidas',
    axis: 'Posição de frequência: as palavras mais comuns ficam à esquerda.',
    missedTitle: 'Palavras que você não conhecia',
    noMissed: 'Você conhecia todas as palavras deste teste.',
    missedLater:
      'A lista de palavras que você não conhecia fica no aparelho em que você fez o teste até você salvá-la em Palavras salvas ou descartá-la.',
    saveAll: 'Salvar todas em Palavras salvas',
    saving: 'Salvando… {done} / {total}',
    allSaved: 'Todas as palavras ({count}) estão nas suas palavras salvas.',
    partlySaved: '{saved} de {total} palavras salvas.',
    back: 'Voltar ao teste de vocabulário',
    dismiss: 'Descartar a lista',
    playWord: 'Reproduzir “{word}”',
  },
};
