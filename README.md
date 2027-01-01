[![Boreal · Tu equipo. Tus modelos. Tu inteligencia artificial.](docs/assets/portada.png)](https://siulnarf.github.io/Boreal/)

# Boreal · Chat y agente de IA local

## Boreal 0.10.0 · Redes sociales y conocimiento local

[Descargar 0.10.0 para Windows y Linux](https://github.com/Siulnarf/Boreal/releases/download/v0.10.0/Boreal-0.10.0-Windows-Linux.zip) · [Novedades de la versión](https://github.com/Siulnarf/Boreal/releases/tag/v0.10.0) · [Conectar mi teléfono](docs/GUIA.md#chat-en-red-local)

En el gestor del computador, abre **Redes sociales → Probar ejemplo** para comparar dos biografías de Instagram o TikTok. Puedes revisar el enlace del perfil, medir acciones por visita y descargar un informe. El análisis básico funciona incluso sin cargar un modelo.

En **Conocimiento**, añade documentos a una biblioteca y consulta los fragmentos que respaldan cada respuesta. [Guía del nuevo sprint](docs/GUIA.md#optimizador-de-redes-sociales).

![Optimizador de Instagram con datos de ejemplo](docs/assets/optimizador.png)

## Tu propia inteligencia artificial desde el móvil

Convierte tu computador en un servidor de IA y conversa desde el teléfono conectado a la misma red. El modelo se ejecuta en tu PC.

| Conexión local | Chat en modo oscuro | Skills para redes sociales |
| :---: | :---: | :---: |
| [![Acceso al chat con clave temporal](docs/assets/movil-conexion.png)](docs/assets/movil-conexion.png) | [![Chat móvil con ideas para un taller de estampados](docs/assets/movil-chat.png)](docs/assets/movil-chat.png) | [![Preparar una auditoría de TikTok en Skills](docs/assets/movil-skills.png)](docs/assets/movil-skills.png) |

*Capturas de la interfaz web en vista móvil con datos de ejemplo. Pulsa cada imagen para ampliarla.*

- **Acceso por QR.** Escanea el código e introduce la clave temporal. Desde el PC puedes desconectar sesiones y ver quién espera en la cola.
- **Chat móvil.** Elige el tema, activa el historial opcional y consulta documentos o PDF con texto. Las fotos requieren un modelo con visión.
- **Instagram y TikTok.** Pega tu biografía y métricas en Skills para preparar dos versiones de la bio, ideas de contenido y una prueba de 14 días. [Ver ejemplo](docs/GUIA.md#auditoría-de-instagram-y-tiktok).

Usa una red privada de confianza. La conexión local usa HTTP sin cifrado.

## En tu computador

Chatea con modelos que se ejecutan en tu PC. En el mismo chat, abre **Agente** para revisar un proyecto, comparar cambios y decidir qué guardar.

En **Agente local** puedes aplicar una skill de texto a los archivos de tu proyecto con los permisos que elijas.

En **Skills** puedes crear, importar y administrar instrucciones reutilizables. Filtra por modelo, prepara tareas de texto o visión y copia prompts para generadores externos como Qwen Image. [Guía de la biblioteca](docs/GUIA.md#skills-en-el-chat).

[Sitio oficial](https://siulnarf.github.io/Boreal/) · [English quick start](docs/QUICKSTART.md) · [Guía en español](docs/GUIA.md) · [Reportar un problema](https://github.com/Siulnarf/Boreal/issues)

**¿Qué modelo de IA puede ejecutar tu PC?** Compara modelos con llmfit antes de descargar varios gigabytes. Después, prueba el chat local y mide cuántos tokens por segundo genera tu CPU.

Boreal reúne tu biblioteca GGUF, llama.cpp y el chat en una interfaz web local. Cambia de modelo sin cambiar el puerto de tu API. También puedes usar proveedores en línea desde una pestaña independiente.

**0.10.0** · Windows 10/11 x64 · Linux x64 y ARM64 · llama.cpp con CPU, CUDA o Vulkan

[Descargar ZIP de main](https://github.com/Siulnarf/Boreal/archive/refs/heads/main.zip) · [Guía completa](docs/GUIA.md) · [Pruebas automáticas](https://github.com/Siulnarf/Boreal/actions) · [Desarrollo](CONTRIBUTING.md)

![El recomendador cambia al elegir conversación, programación y rapidez](docs/assets/demo.gif)

*Demostración con datos de ejemplo. [Ver el panel completo](docs/assets/panel.png).*

## Primer inicio

1. Descarga y extrae el ZIP en una carpeta donde tengas permiso de escritura.
2. En **Windows**, haz doble clic en `Boreal.cmd`. En **Linux**, abre una terminal en la carpeta extraída y ejecuta `bash Boreal.sh`.
3. Mantén abierta la terminal. Entra en el [panel local](http://127.0.0.1:18081/gestor), carga un modelo y abre el [chat](http://127.0.0.1:18081/).

**Desde el teléfono** abre **En mi equipo → Chat en red local** en el PC, elige la dirección de tu Wi-Fi o Ethernet y pulsa **Activar acceso**. En el teléfono escanea el QR o abre la URL mostrada y escribe la clave temporal. Usa solo una red privada de confianza. [Guía del chat móvil](docs/GUIA.md#chat-en-red-local).

El primer inicio requiere internet para preparar Node.js y llama.cpp. Si la biblioteca está vacía, se descarga SmolLM2 para probar el chat. Para omitirlo, ejecuta `.\Boreal.cmd --sin-modelo` o `bash Boreal.sh --sin-modelo` desde una terminal. En los siguientes inicios usa el mismo lanzador. Para cerrar, pulsa Ctrl+C.

## Elige cómo trabajar

| Objetivo | Pasos |
| --- | --- |
| Continuar una descarga | En [Descargas](docs/GUIA.md#descargas-reanudables), pulsa **Reanudar** para recuperar el progreso de un GGUF tras un corte o reinicio. |
| Encontrar una variante GGUF | Abre el [catálogo](docs/GUIA.md#catálogo-gguf) y pulsa **Calcular RAM** para estimar el contexto antes de descargar. |
| Comparar respuestas locales | En [Boreal Arena](docs/GUIA.md#boreal-arena), prueba dos GGUF con la misma pregunta y compara sus tiempos. |
| Comparar modelos antes de descargar | Abre [Boreal Advisor](docs/GUIA.md#boreal-advisor), elige una tarea y pulsa **Explorar con llmfit**. |
| Usar un modelo propio | Copia el GGUF en `modelos/` y [selecciónalo en la biblioteca](docs/GUIA.md#añadir-y-cambiar-modelos). Para Loyal 6GB, pulsa **Preparar motor Loyal** si aún no está instalado. |
| Trabajar en un proyecto | Abre [Agente local](http://127.0.0.1:18081/gestor#agente), pulsa **Probar ejemplo** y luego **Iniciar tarea**. Consulta la [guía de permisos](docs/GUIA.md#explorador-de-proyectos). |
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
