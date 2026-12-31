[![Boreal · Tu equipo. Tus modelos. Tu inteligencia artificial.](docs/assets/portada.png)](https://siulnarf.github.io/Boreal/)

# Boreal · Local AI Studio

[Sitio oficial](https://siulnarf.github.io/Boreal/) · [English quick start](docs/QUICKSTART.md) · [Guía en español](docs/GUIA.md) · [Reportar un problema](https://github.com/Siulnarf/Boreal/issues)

**¿Qué modelo de IA puede ejecutar tu PC?** Compara modelos con llmfit antes de descargar varios gigabytes. Después, prueba el chat local y mide cuántos tokens por segundo genera tu CPU.

Boreal reúne tu biblioteca GGUF, llama.cpp y el chat en una interfaz web local. Cambia de modelo sin cambiar el puerto de tu API. También puedes usar proveedores en línea desde una pestaña independiente.

**0.9.0** · Windows 10/11 x64 · Linux x64 y ARM64 · llama.cpp con CPU, CUDA o Vulkan

[Descargar ZIP de main](https://github.com/Siulnarf/Boreal/archive/refs/heads/main.zip) · [Guía completa](docs/GUIA.md) · [Pruebas automáticas](https://github.com/Siulnarf/Boreal/actions) · [Desarrollo](CONTRIBUTING.md)

![El recomendador cambia al elegir conversación, programación y rapidez](docs/assets/demo.gif)

*Demostración con datos de ejemplo. [Ver el panel completo](docs/assets/panel.png).*

## Primer inicio

1. Descarga y extrae el ZIP en una carpeta donde tengas permiso de escritura.
2. En **Windows**, haz doble clic en `Boreal.cmd`. En **Linux**, abre una terminal en la carpeta extraída y ejecuta `bash Boreal.sh`.
3. Mantén abierta la terminal. Entra en el [panel local](http://127.0.0.1:18081/gestor), carga un modelo y abre el [chat](http://127.0.0.1:18081/).

El primer inicio requiere internet para preparar Node.js y llama.cpp. Si la biblioteca está vacía, se descarga SmolLM2 para probar el chat. Para omitirlo, ejecuta `.\Boreal.cmd --sin-modelo` o `bash Boreal.sh --sin-modelo` desde una terminal. En los siguientes inicios usa el mismo lanzador. Para cerrar, pulsa Ctrl+C.

## Elige cómo trabajar

| Objetivo | Pasos |
| --- | --- |
| Continuar una descarga | En [Descargas](docs/GUIA.md#descargas-reanudables), pulsa **Reanudar** para recuperar el progreso de un GGUF tras un corte o reinicio. |
| Encontrar una variante GGUF | Abre el [catálogo](docs/GUIA.md#catálogo-gguf) y pulsa **Calcular RAM** para estimar el contexto antes de descargar. |
| Comparar respuestas locales | En [Boreal Arena](docs/GUIA.md#boreal-arena), prueba dos GGUF con la misma pregunta y compara sus tiempos. |
| Comparar modelos antes de descargar | Abre [Boreal Advisor](docs/GUIA.md#boreal-advisor), elige una tarea y pulsa **Explorar con llmfit**. |
| Usar un modelo propio | Copia el GGUF en `modelos/` y [selecciónalo en la biblioteca](docs/GUIA.md#añadir-y-cambiar-modelos). Para Loyal 6GB, pulsa **Preparar motor Loyal** si aún no está instalado. |
| Acelerar el chat local | Abre [Motor local · CPU y GPU](docs/GUIA.md#motor-local-y-aceleración), instala un motor opcional y pulsa **Aplicar motor**. |
| Elegir un modelo para tu equipo | Consulta la [estimación de RAM](docs/GUIA.md#qué-modelo-elegir) y las recomendaciones de contexto y cuantización de Advisor. |
| Conectar otra aplicación | Usa la [API local](docs/GUIA.md#api-local) en `http://127.0.0.1:18081/v1`. Solo hay un modelo local activo a la vez. |
| Consultar un proveedor remoto | En [En línea](docs/GUIA.md#modelos-en-línea), elige entre ocho proveedores, incluido NVIDIA Nemotron. Revisa la [compatibilidad de fotos y PDF](docs/GUIA.md#adjuntar-documentos-y-fotos). |

## Privacidad y límites

El chat local se procesa en tu equipo. El modo en línea envía los mensajes y el contenido adjunto al proveedor elegido, que puede cobrar por el uso. El panel local carece de contraseña. Mantén el servicio en la interfaz de bucle local.

Las pruebas manuales se realizaron en Windows x64 y Ubuntu x64 bajo WSL. Queda pendiente validar el instalador en hardware ARM64.

[Resolver problemas](docs/GUIA.md#solución-de-problemas) · [Actualizar o desinstalar](docs/GUIA.md#actualizar-o-desinstalar) · [Cambios y próximos pasos](CHANGELOG.md)

## Licencia

Boreal se distribuye bajo la licencia MIT. Consulta [LICENSE](LICENSE). Los componentes de terceros conservan sus propias licencias.
