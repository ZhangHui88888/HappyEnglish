export default {
  title: 'Cuaderno de errores',
  tabs: {
    words: 'Palabras',
    sentences: 'Frases',
  },
  list: {
    search: 'Buscar palabras o significados',
    clearSearch: 'Borrar búsqueda',
    selectAll: 'Seleccionar todo',
    selectWord: 'Seleccionar «{word}»',
    idle: 'Selecciona palabras para practicarlas o quitarlas, o entre {min} y {max} para escribir una historia con IA.',
    selected: 'Seleccionadas: {count}',
    practiceSelected: 'Practicar selección ({count})',
    remove: 'Quitar ({count})',
    story: 'Historia con IA',
    storyRange: 'Una historia con IA usa entre {min} y {max} palabras (seleccionadas: {count}).',
    selectionLimit:
      'Como máximo puedes practicar o quitar {max} palabras a la vez (seleccionadas: {count}).',
    showing: 'Mostrando {shown} de {total}',
    loadMore: 'Cargar más',
    yesterday: 'Ayer',
  },
  words: {
    practiceAll: 'Practicar todas las coincidencias ({count})',
    practiceCap:
      'Una sesión tiene como máximo {max} palabras, así que se practican tus errores más recientes.',
    typing: 'Práctica de mecanografía',
    empty: 'Aún no tienes errores. Las palabras que falles al practicar se reúnen aquí.',
    browseBooks: 'Elegir un libro de vocabulario',
    removeHeader: 'Quitar del cuaderno de errores',
    removeMessage:
      '¿Quitar las palabras seleccionadas ({count}) del cuaderno de errores? Su historial de práctica se conserva.',
    removed: 'Quitadas del cuaderno de errores: {count}.',
    wrongCount: 'Errores: {count}',
  },
  filters: {
    toggle: 'Filtros',
    toggleActive: 'Filtros ({count})',
    clear: 'Borrar filtros',
    mode: 'Último error en el modo',
    anyMode: 'Cualquier modo',
    minWrong: 'Mínimo de errores',
    anyCount: 'Sin mínimo',
    minWrongValue: '{count} veces o más',
    from: 'Desde',
    to: 'Hasta',
    bookChapter: 'Libro de vocabulario y capítulo',
  },
  favorites: {
    practiceAll: 'Practicar todas las palabras guardadas',
    empty:
      'Aún no has guardado palabras. Guárdalas mientras practicas o desde la ficha de palabra del lector.',
    savedOn: 'Guardada el {date}',
    removeHeader: 'Quitar de palabras guardadas',
    removeMessage: '¿Quitar las palabras seleccionadas ({count}) de tus palabras guardadas?',
    removed: 'Quitadas de palabras guardadas: {count}.',
  },
  mastery: {
    intro:
      'Largo plazo: palabras que has marcado como conocidas o que has recordado en repasos muy espaciados. Corto plazo: palabras que has escrito bien al menos dos veces seguidas.',
    vocabTest: 'Hacer el test de vocabulario',
    emptyMastered:
      'Aún no hay palabras a largo plazo. Marca palabras como conocidas o repásalas hasta que se te queden.',
    emptyFamiliar:
      'Aún no hay palabras a corto plazo. Escribe una palabra bien dos veces seguidas y aparecerá aquí.',
    masteredOn: 'Conocida desde el {date}',
    streak: '{count} aciertos seguidos',
    unmark: 'Desmarcar como conocida',
    unmarkLabel: 'Desmarcar «{word}» como conocida',
    unmarkMessage:
      '«{word}» saldrá de la lista a largo plazo y podrá volver a aparecer al practicar.',
    unmarked: '«{word}» ya no está marcada como conocida.',
  },
};
