# Cambios en Boreal

## 0.7.0 · En desarrollo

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
