export default {
  title: 'Escucha intensiva',
  library: {
    title: 'Materiales de escucha',
    subtitle:
      'Escucha frase a frase: marca cuánto has entendido, escribe las frases o reproduce el texto completo.',
  },
  actions: {
    fromChapter: 'Desde un capítulo de novela',
    customText: 'Texto propio',
    rename: 'Cambiar el nombre de «{title}»',
    delete: 'Eliminar «{title}»',
    reviewWeak: 'Practicar las dudosas y perdidas ({count})',
    dismiss: 'Cerrar el aviso',
  },
  modes: {
    marking: 'Marcado',
    dictation: 'Dictado de frases',
    playback: 'Reproducción de audio',
  },
  sources: {
    chapter: 'Capítulo de novela',
    custom: 'Texto propio',
    story: 'Historia con IA',
  },
  card: {
    lastStudied: 'Última sesión: {date}',
    notStudied: 'Aún sin estudiar',
    unrated: 'Sin marcar',
    dictation: 'Dictado: {dictated} de {total} · precisión media {accuracy}',
    noDictation: 'Aún no has hecho ningún dictado',
    openMode: '{mode}: {title}',
  },
  empty: {
    title: 'Aún no hay materiales de escucha',
    text: 'Puedes añadir tu primer material de dos maneras.',
    chapter:
      'Importa un capítulo de una de tus novelas que tenga texto en inglés. El texto original sigue disponible junto a cada frase.',
    custom:
      'Pega cualquier texto en inglés, como una noticia o un guion, y practícalo frase a frase.',
  },
  chapterDialog: {
    title: 'Importar un capítulo de novela',
    hint: 'Solo se muestran los capítulos con texto en inglés. Traduce un capítulo en el lector para que aparezca aquí.',
    chapterCount: 'Capítulos con texto en inglés: {count}',
    noBooks:
      'Ninguna de tus novelas tiene todavía un capítulo con texto en inglés. Traduce primero un capítulo en el lector.',
    allBooks: 'Todas las novelas',
    paragraphCount: 'Párrafos con texto en inglés: {count}',
    imported: 'Importado',
    import: 'Importar',
    importAgain: 'Importar de nuevo',
    importLabel: 'Importar: {title}',
    importAgainLabel: 'Importar de nuevo: {title}',
    noChapters: 'Esta novela no tiene ningún capítulo con texto en inglés.',
  },
  customDialog: {
    title: 'Añadir texto propio',
    titlePlaceholder: 'Por ejemplo: Noticias del 28 de noviembre',
    textLabel: 'Texto en inglés',
    textPlaceholder: 'Pega aquí el texto en inglés. Una línea en blanco empieza un párrafo nuevo.',
    counter: '{count} / {max}',
    create: 'Añadir material',
    textRequired: 'Pega un texto en inglés.',
    textTooLong: 'El texto tiene más de {max} caracteres. Acórtalo o divídelo en dos materiales.',
    textNotEnglish: 'El texto no contiene letras del alfabeto inglés. Pega un texto en inglés.',
  },
  renameDialog: {
    title: 'Cambiar el nombre del material',
  },
  titleField: {
    required: 'Escribe un título.',
    tooLong: 'El título puede tener como máximo {max} caracteres.',
  },
  deleteDialog: {
    header: 'Eliminar material',
    message:
      '¿Eliminar «{title}»? También se eliminarán sus frases, marcas y resultados de dictado. No se puede deshacer.',
  },
  import: {
    importing: 'Importando «{title}»…',
    importingFromReader: 'Importando el capítulo que estabas leyendo…',
    confirming:
      'El texto del capítulo ha cambiado desde que se importó. Elige en el cuadro de diálogo si quieres importarlo de nuevo.',
    created: '«{title}» está listo. Frases: {count}.',
    reused: '«{title}» ya se había importado. Tu progreso se mantiene.',
    replaced:
      '«{title}» usa ahora el texto actual del capítulo. El progreso de escucha empieza de nuevo.',
    declined:
      'No se ha vuelto a importar el capítulo. El material conserva el texto anterior y tu progreso.',
    notTranslated:
      'La escucha intensiva usa el texto en inglés de un capítulo. Traduce este capítulo en el lector y vuelve a abrir la escucha intensiva desde la barra de herramientas del lector.',
    changedHeader: 'El texto del capítulo ha cambiado',
    changedMessage:
      'Este capítulo se ha modificado después de importarlo. Si lo importas de nuevo, se sustituyen las frases y se reinicia el progreso de escucha de este material.',
    replace: 'Importar de nuevo y reiniciar',
  },
  reader: {
    button: 'Escucha intensiva: practicar este capítulo',
  },
  mistakes: {
    title: 'Frases con errores',
    subtitle:
      'Frases cuyo último dictado tuvo errores. Un dictado perfecto quita la frase de esta lista.',
    practiceAll: 'Practicar estas frases',
    removeSelected: 'Quitar las seleccionadas ({count})',
    selectAll: 'Seleccionar todas en esta página',
    selectSentence: 'Seleccionar la frase {ordinal} de «{material}»',
    lastInput: 'Has escrito: {input}',
    emptyInput: 'No se ha escrito nada',
    lastAccuracy: 'Precisión {value}',
    empty: 'No hay frases con errores. Las frases con errores en el dictado aparecerán aquí.',
    removeHeader: 'Quitar del cuaderno de errores',
    removeMessage:
      '¿Quitar las frases seleccionadas ({count}) del cuaderno de errores? Una frase vuelve si su dictado tiene errores otra vez.',
    removed: 'Frases quitadas del cuaderno de errores: {count}.',
  },
  picker: {
    label: 'Material de escucha',
    placeholder: 'Elige un material de escucha',
    filter: 'Filtrar materiales',
    empty: 'Aún no hay materiales de escucha. Añade uno en «Escucha intensiva».',
  },
};
