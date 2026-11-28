export default {
  title: 'Historias con IA',
  listen: 'Escucha intensiva',
  dictate: 'Dictado de frases',
  writer: {
    title: 'Una historia con tus palabras',
    subtitle:
      'Elige de {min} a {max} palabras. La IA escribe una historia corta que las usa todas; guárdala para escucharla y practicar el dictado.',
    inputLabel: 'Palabras para añadir',
    inputPlaceholder: 'Escribe palabras o expresiones separadas por comas',
    fromMistakes: 'Del cuaderno de errores',
    fromFavorites: 'De las palabras guardadas',
    clear: 'Quitar todas',
    count: 'Palabras: {count} / {max}',
    needMore: 'Añade al menos {min} palabras para escribir una historia.',
    removeWord: 'Quitar «{word}»',
    rejected: 'Solo se pueden añadir palabras y expresiones en inglés. No añadidas: {words}',
    overflow: 'Una historia usa como máximo {max} palabras. No añadidas: {count}.',
    generate: 'Escribir historia',
    regenerate: 'Escribir otra versión',
    generating: 'Escribiendo tu historia',
    generateFailed: 'No se ha podido escribir la historia.',
    writtenBy: 'Escrita por {model}',
    save: 'Guardar como material de escucha',
    saveFailed: 'No se ha podido guardar la historia.',
    saved: 'Guardada en «Mis historias». Practica con ella ahora:',
  },
  text: {
    showChinese: 'Mostrar chino',
    hideChinese: 'Ocultar chino',
  },
  picker: {
    errorsTitle: 'Palabras del cuaderno de errores',
    favoritesTitle: 'Palabras guardadas',
    filter: 'Filtrar palabras',
    capacity: 'Palabras que aún puedes añadir: {count}',
    partial: 'Se muestran las {shown} más recientes de {total} palabras.',
    errorsEmpty: 'Tu cuaderno de errores está vacío.',
    favoritesEmpty: 'Aún no has guardado ninguna palabra.',
    allTaken: 'Todas estas palabras ya están en tu lista.',
    add: 'Añadir ({count})',
  },
  list: {
    title: 'Mis historias',
    subtitle: 'Cada historia guardada también es un material de escucha.',
    empty: 'Aún no hay historias guardadas. Escribe la primera arriba.',
    read: 'Leer',
    hide: 'Ocultar texto',
    rebuild: 'Volver a crear el material de escucha',
    rebuildFailed: 'No se ha podido volver a crear el material de escucha.',
    materialMissing: 'Su material de escucha se ha eliminado.',
    deleteTitle: 'Eliminar historia',
    deleteMessage:
      '¿Eliminar «{title}»? El material de escucha y tu progreso de escucha se conservan.',
    deleteFailed: 'No se ha podido eliminar la historia.',
  },
  examples: {
    title: 'Ejemplos con IA',
    subtitle:
      'Escribe un ejemplo para cada palabra de un capítulo que aún no tenga ninguno, {size} palabras por solicitud.',
    choose: 'Elige un libro de vocabulario y un capítulo.',
    missing: 'Palabras sin ejemplo en {chapter}: {count} / {total}',
    complete: 'Todas las palabras de {chapter} ya tienen un ejemplo.',
    generate: 'Escribir ejemplos',
    progress: 'Lote {batch} de {batches} · {done} / {total} palabras',
    error: 'La escritura de ejemplos se ha detenido por un error.',
    result: {
      done: 'Ejemplos guardados: {saved}. Palabras sin un ejemplo útil: {skipped}.',
      cancelled: 'Detenido. Ejemplos guardados antes de detenerlo: {saved}.',
      failed: 'Ejemplos guardados antes del error: {saved}.',
    },
  },
  activity: {
    waiting: 'Esperando al modelo…',
    receiving: 'Caracteres recibidos: {count}',
  },
  aiErrors: {
    setup:
      'El modelo de IA aún no está listo: está desactivado o le falta la clave de API o el nombre del modelo. Revísalo en la página «Modelos de IA».',
    auth: 'El servicio de IA ha rechazado la solicitud. Revisa la clave de API en la página «Modelos de IA».',
    busy: 'El servicio de IA está saturado o se ha agotado tu cuota. Espera un momento y vuelve a intentarlo.',
    connection:
      'No se puede conectar con el servicio de IA. Revisa la red, la configuración del proxy y la dirección del modelo.',
    format:
      'La respuesta del modelo no se ha podido usar ni siquiera tras varias correcciones. Vuelve a intentarlo o elige otro modelo.',
    service:
      'El servicio de IA ha devuelto un error. Los detalles están en «Detalles del razonamiento de IA».',
    unknown:
      'La solicitud de IA ha fallado. Los detalles están en «Detalles del razonamiento de IA».',
  },
};
