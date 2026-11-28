export default {
  title: 'Test de vocabulario',
  kinds: {
    listening: 'Vocabulario auditivo',
    reading: 'Vocabulario de lectura',
  },
  kindHints: {
    listening: 'Escuchas cada palabra y eliges su significado.',
    reading: 'Ves cada palabra y eliges su significado.',
  },
  overview: {
    latest: 'Última estimación',
    testedOn: 'Realizado el {date}',
    notTested: 'Aún sin realizar',
    start: 'Empezar el test',
    resume: 'Reanudar',
    unfinished: 'Test sin terminar del {date}',
    answered: '{count} de {total} contestadas',
    restartHeader: '¿Empezar el test de nuevo?',
    restartMessage:
      'Has contestado {count} de {total} preguntas. Al empezar de nuevo se borran esas respuestas y el test vuelve a la pregunta 1 con las mismas palabras.',
  },
  explainer: {
    title: 'Cómo se calcula la estimación',
    sample:
      'El test abarca las {words} palabras inglesas más frecuentes, divididas en {bands} franjas de {size} palabras. De cada franja se eligen {perBand} palabras al azar: {questions} preguntas en total.',
    score:
      'En cada franja, la proporción de palabras que conoces se multiplica por {size}. La suma, redondeada a la centena, es tu vocabulario estimado.',
    kinds:
      'El test auditivo mide las palabras que reconoces al oírlas; el de lectura, las que reconoces al leerlas.',
    honest: 'Elige «No lo sé» en lugar de adivinar: los aciertos por suerte inflan la estimación.',
  },
  history: {
    title: 'Tests terminados',
    empty: 'Todavía no has terminado ningún test. Tus resultados aparecerán aquí.',
    score: 'Aciertos: {correct} / {total}',
  },
  session: {
    question: 'Pregunta {n} de {total}',
    readPrompt: '¿Qué significa esta palabra?',
    listenPrompt: 'Escucha la palabra. ¿Qué significa?',
    dontKnow: 'No lo sé',
    ttsHint: 'También puedes hacer el test de vocabulario de lectura, que no necesita sonido.',
    allAnswered: 'Has contestado todas las preguntas. Entrega el test para ver tu resultado.',
    submit: 'Entregar el test',
    newTest: 'Empezar un test nuevo',
  },
  result: {
    estimate: 'Vocabulario estimado',
    score: 'Conoces {correct} de {total} palabras',
    chartTitle: 'Palabras conocidas por franja de frecuencia',
    band: 'Palabras {from}–{to}: conoces {correct} de {asked}',
    axis: 'Rango de frecuencia: las palabras más comunes están a la izquierda.',
    missedTitle: 'Palabras que no conocías',
    noMissed: 'Conocías todas las palabras de este test.',
    missedLater:
      'La lista de palabras que no conocías se queda en el dispositivo donde has hecho el test hasta que la guardes en Palabras guardadas o la descartes.',
    saveAll: 'Guardar todas en Palabras guardadas',
    saving: 'Guardando… {done} / {total}',
    allSaved: 'Todas las palabras ({count}) ya están en tus palabras guardadas.',
    partlySaved: 'Guardadas {saved} de {total} palabras.',
    back: 'Volver al test de vocabulario',
    dismiss: 'Descartar la lista',
    playWord: 'Reproducir «{word}»',
  },
};
