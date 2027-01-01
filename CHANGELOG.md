# Cambios en Boreal

## 0.10.0 · Redes sociales y conocimiento local

- Panel para Instagram y TikTok con perfiles guardados, dos propuestas de bio, comparación de tasas e informe Markdown.
- Consulta opcional del título, descripción, H1 y presencia de imagen social de páginas HTTPS públicas.
- Bibliotecas locales con búsqueda por palabras, vista previa de fragmentos y respuestas con fuentes mediante el modelo activo.
- Ambos paneles se abren desde el gestor del equipo. El chat en red conserva sus permisos anteriores.

## 0.9.9 · Chat multidispositivo

- Skill para auditar perfiles de Instagram y TikTok con datos aportados por el usuario.
- El chat móvil carga Skills y adjuntos cuando se usan. El servidor lee los recursos PDF solo cuando se solicitan.
- QR local, sesiones individuales, desconexión desde el gestor y cola de generación.
- Temas, historial opcional, Skills, documentos, imágenes según el modelo y métricas por respuesta.

## 0.9.8 · Chat en red local

- Chat móvil de texto para el modelo activo, con respuestas progresivas y control para detenerlas.
- Acceso opcional desde la misma subred IPv4 mediante clave temporal. El gestor, los archivos y el agente permanecen en el equipo anfitrión.

## 0.9.7 · Skills y agente local

- Selector de skills de texto en el agente del gestor y de llama.cpp, con vista previa, límite conjunto y permisos independientes.

- Menú independiente en el gestor y acceso desde llama.cpp. Las skills personales se guardan en el navegador y se pueden importar y exportar en Markdown.
- Filtros por modelo y capacidad, preparación de tareas con referencias y prompts para generadores externos.

## 0.9.6 · Chat y agente de IA local

- Acceso a Agente desde el chat de llama.cpp servido por Boreal, con el historial del chat y el registro de tareas independientes.
- Selector de carpetas, vista oscura y progreso de las herramientas por turno.
- Copias en memoria para deshacer cambios aprobados mientras la sesión siga abierta, hasta 30 minutos desde la última escritura.

## 0.9.5 · Agente local experimental

- Explorador de proyectos y agente local experimental con lectura acotada, propuestas de edición y pruebas sujetas a aprobación.
- Pestaña Agente local con ejemplo integrado, modo de solo lectura por defecto y registro de acciones.
- Acciones JSON restringidas a través de llama.cpp. Las aprobaciones caducan en 30 minutos y se invalidan al usarlas.

## 0.9.0 · Advisor inteligente

- Corrección de Loyal 6GB: preparación opcional de un motor CPU parcheado separado del motor estándar.

- Prioriza modelos instructivos locales según la tarea y la memoria estimada.
- Guarda velocidades observadas del chat por modelo, contexto y motor, y muestra la mediana.
- Sugiere contexto y muestra cuantizaciones locales alternativas cuando existen.
- Distingue mediciones de chat, pruebas CPU y recomendaciones sin medir.

## 0.8.6

- El chat avisa cuando el motor alcanza el límite de generación.
- Las respuestas interrumpidas conservan el texto recibido y permiten continuar o descartarlo.
- Los turnos parciales quedan fuera del historial guardado hasta completar la respuesta.
- El chat muestra el modelo activo y explica los errores de contexto y disponibilidad.

## 0.8.5 · Final

- El panel identifica los auxiliares MTP de Gemma y evita cargarlos como modelos de chat, incluso si se renombra un archivo con arquitectura `gemma4-assistant`. El explorador excluye los archivos con prefijo MTP.

- Instalación opcional de CUDA y Vulkan con verificación SHA-256, detección de dispositivos y selección de capas.
- Preferencia por plataforma y recuperación en CPU si falla la detección o la carga de la GPU.
- El ajuste de hilos de CPU se mantiene separado de los motores GPU.

## 0.8.2

- Cola para descargar modelos GGUF con pausa, reanudación, velocidad y tiempo restante estimado.
- Recuperación de trabajos pendientes tras reiniciar y verificación completa del archivo antes de instalarlo.
- Detección de duplicados en la cola por nombre o SHA-256 y descarte con confirmación.

## 0.8.1

- Chat local configurable con generación progresiva, tiempos, edición y regeneración del último turno.
- Markdown básico, código con resaltado y copia, historial SQLite opcional y exportación JSON.
- Ajustes independientes de mensaje de sistema y temperatura para el chat local y los proveedores en línea.

## 0.8.0

- Catálogo integrado con 316 referencias GGUF derivadas de all-uncensored-ai. Puedes filtrar por autor, nombre y tipo.
- Selección preliminar de cuantización, estimación de memoria por cabecera y sugerencia de contexto.
- Boreal Arena compara dos modelos locales por turnos, mide el tiempo y recupera el modelo inicial cuando es posible.

## 0.7.0

- Boreal Advisor instala llmfit bajo demanda y compara candidatos GGUF para cuatro tareas.
- Las proyecciones del hardware detectado aparecen junto al cálculo de RAM del motor CPU de Boreal.
- Cada candidato permite iniciar una búsqueda en Hugging Face sin descargar ni activar modelos automáticamente.

## 0.6.2

- El proyecto adopta el nombre Boreal y reúne los lanzadores de Windows y Linux.
- La biblioteca estima el consumo de memoria según el contexto elegido. Se admiten 4096, 8192, 16384 y 32768 tokens.
- La documentación incluye una guía de instalación, uso y diagnóstico. GitHub Actions ejecuta las pruebas en Windows y Linux.

## Próximos pasos propuestos

- Validar el arranque, la carga de un GGUF y el cierre del motor en Linux ARM64.
- Comparar la estimación de memoria con el consumo observado al cambiar el contexto.
- Evaluar la aceleración por GPU con una opción para volver a CPU si el motor falla.
