# Cambios en Boreal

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
