[Volver a la portada](../README.md)

# Boreal · Chat y agente de IA local

**Descarga modelos GGUF, conversa con ellos y compara su rendimiento en tu PC.** Boreal administra un motor de [llama.cpp](https://github.com/ggml-org/llama.cpp) desde el navegador. La pestaña **En línea** ofrece un chat opcional con proveedores externos. El chat local y la API conservan la misma dirección aunque cambies de modelo.

**Windows 10/11 x64 · Linux x64 y ARM64 · CPU, CUDA y Vulkan · Versión 0.10.0**

## Optimizador de redes sociales

Después de actualizar, reinicia Boreal y recarga el gestor del computador. Abre [Redes sociales](http://127.0.0.1:18081/gestor#social) y pulsa **Probar ejemplo** para ver un perfil ficticio.

1. Pulsa **Nuevo**, elige Instagram o TikTok y decide qué quieres medir. Pega la bio, explica qué ofreces, a quién y qué acción esperas.
2. Si quieres revisar el enlace de la bio, pega una URL pública HTTPS y pulsa **Consultar página**. El equipo contactará con ese sitio. Boreal lee el HTML inicial sin iniciar sesión ni ejecutar JavaScript. Si ves una pantalla de acceso, introduce los datos manualmente.
3. Pulsa **Analizar perfil**. Revisa las sugerencias por palabras clave, adapta las dos variantes y elige ideas de contenido. Con un modelo activo también puedes pulsar **Generar auditoría con IA**.
4. Prueba cada versión siete días con publicaciones comparables. Introduce visitas y acciones desde tus estadísticas. Con 8 consultas en 200 visitas y 15 en 250, la tasa sube del 4 % al 6 %, una diferencia de 2 puntos porcentuales. Otros factores también pueden explicar el cambio.
5. Usa **Guardar perfil** para conservar los campos en este navegador sin cifrado. Usa **Descargar informe .md** para guardar también el borrador generado. Boreal no publica en tus cuentas ni sincroniza estadísticas.

## Conocimiento local

Abre [Conocimiento](http://127.0.0.1:18081/gestor#knowledge), escribe el nombre de una biblioteca y selecciona archivos o una carpeta. Confirma la lista antes de importar. Se admiten hasta 40 documentos por lote en PDF con texto, DOCX, MD, TXT y CSV. Para Excel exporta la hoja a CSV. Los escaneos requieren reconocimiento de texto previo.

Escribe una pregunta con términos del documento y pulsa **Buscar fuentes**. Revisa hasta cuatro fragmentos y, con un modelo local activo, pulsa **Responder con fuentes**. Contrasta las citas con los originales. La búsqueda es por palabras y puede omitir sinónimos.

El texto extraído se conserva sin cifrar en `datos/conocimiento.sqlite`. **Quitar** elimina el documento del índice y conserva el original. Vuelve a importar los archivos que hayan cambiado. Ambos paneles son exclusivos del gestor local.

[Windows](#instalación-en-windows) · [Linux](#instalación-en-linux) · [Primer chat](#primer-chat) · [Recomendaciones](#qué-modelo-elegir) · [Modelos](#añadir-y-cambiar-modelos) · [En línea](#modelos-en-línea) · [Adjuntos](#adjuntar-documentos-y-fotos) · [Rendimiento](#optimizar-la-cpu) · [API](#api-local) · [Ayuda](#solución-de-problemas)

## Instalación en Windows

1. En la página del repositorio, abre **Code → Download ZIP**. Si recibiste el ZIP de Boreal, empieza en el paso siguiente.
2. Haz clic derecho en el ZIP, elige **Extraer todo** y abre la carpeta extraída. Elige una ubicación donde puedas escribir, por ejemplo Documentos.
3. Haz doble clic en **Boreal.cmd**. Si Windows oculta las extensiones, busca **Boreal** con el tipo «Archivo por lotes de Windows».
4. Espera a que termine la descarga y se abra el [panel de Boreal](http://127.0.0.1:18081/gestor). Mantén abierta la ventana de la consola mientras uses el chat.

**Para volver a usar Boreal**, abre el mismo archivo. Puedes crear un acceso directo a Boreal.cmd en el escritorio. Conserva el archivo original junto a las carpetas de la aplicación.

### Qué necesitas

- Windows de 64 bits para procesadores Intel o AMD, con Windows PowerShell 5.1, curl.exe y un navegador moderno.
- Conexión a Internet para la primera instalación y para buscar o descargar más modelos.
- Reserva 1 GB libre para la instalación inicial y espacio adicional para otros modelos. La RAM necesaria depende del modelo, el contexto y los programas abiertos.
- No hace falta instalar Git, Node.js, Python, Docker ni herramientas de compilación por separado.

### Qué descarga el primer inicio

| Componente | Función | Descarga aproximada |
| --- | --- | ---: |
| [Node.js 26.14.0 x64](https://nodejs.org/dist/v26.14.0/) | Ejecuta la aplicación | 100 MB |
| [llama.cpp b13368 CPU x64](https://github.com/ggml-org/llama.cpp/releases/tag/b13368) | Ejecuta el modelo y sirve el chat | 27 MB |
| [SmolLM2 135M Instruct Q4_K_M](https://huggingface.co/bartowski/SmolLM2-135M-Instruct-GGUF) | Permite probar el chat con una biblioteca vacía | 105 MB |

La descarga habitual suma unos **232 MB**. Boreal verifica el SHA-256 de estos tres archivos. Si faltan las bibliotecas de Visual C++ x64, descarga el redistribuible de Microsoft, comprueba su firma y solicita permiso para instalarlo. Ese componente se instala en Windows. La aplicación, el motor y los modelos quedan en la carpeta de Boreal.

El instalador conserva el motor existente. Si ya hay un GGUF en la biblioteca, omite el modelo de ejemplo. Puedes abrir los modelos instalados sin conexión. No hace falta una cuenta ni una clave para conversar localmente.

## Instalación en Linux

Usa el mismo paquete que en Windows. Descarga y extrae la carpeta completa en una ubicación de tu usuario, por ejemplo ~/Boreal. Abre una terminal en esa carpeta y ejecuta:

```bash
bash Boreal.sh
```

Boreal prepara Node.js y llama.cpp para tu arquitectura, verifica sus huellas SHA-256 y descarga SmolLM2 si la biblioteca está vacía. Mantén la terminal abierta y entra en [el panel](http://127.0.0.1:18081/gestor). Para salir, pulsa Ctrl+C. En escritorios con xdg-open se abre el navegador automáticamente. Si prefieres el doble clic, concede permiso de ejecución con `chmod +x Boreal.sh` y elige ejecutar en terminal en un gestor de archivos compatible.

- Probado en Ubuntu 26.04 x86_64 bajo WSL 2. Se incluyen paquetes oficiales de CPU para Linux x64 y ARM64. ARM64 aún no se ha probado en hardware real.
- Necesitas una distribución con glibc compatible con los binarios de Ubuntu, Bash, curl, GNU tar, gzip, sha256sum y certificados CA. El motor también requiere OpenSSL 3, libstdc++ y libgomp. En Debian o Ubuntu, si falta libgomp1, el instalador intenta descargarla con APT y extraerla dentro de Boreal sin modificar paquetes del sistema.
- El primer inicio descarga aproximadamente 195 MB si incluye el modelo de ejemplo. Los siguientes arranques usan los archivos locales. Si falta alguna herramienta en Ubuntu, puedes instalar los requisitos con `sudo apt install curl ca-certificates tar gzip coreutils libgomp1 xdg-utils`. Ejecuta Boreal como usuario normal.
- En Linux utiliza una carpeta que permita ejecutar binarios y crear enlaces simbólicos. En WSL conviene extraer el paquete en el sistema de archivos de Ubuntu.
- El lanzador usa `runtime/linux-x64/` o `runtime/linux-arm64/`. Windows conserva `runtime/node.exe` y `runtime/llama/`. Para migrar de sistema copia tus GGUF a `modelos/`. Cada sistema necesita su propio motor compatible. Evita abrir dos instancias simultáneas sobre los mismos datos.

### Opciones de Linux

```bash
# Preparar el entorno sin iniciar el servidor ni descargar el modelo
bash Boreal.sh --solo-instalar --sin-modelo

# Ejecutar sin abrir el navegador
bash Boreal.sh --sin-navegador

# Elegir otro puerto y contexto para una sesión
BOREAL_PORT=18185 BOREAL_CTX=4096 bash Boreal.sh
```

## Primer chat

1. Espera a ver **Modelo activo** y **SmolLM2** en el panel.
2. Abre **Chat local configurable** en el panel. En **Ajustes de respuesta** puedes editar el mensaje de sistema y la temperatura (de 0 a 2).
3. Escribe «¿Qué es SSH?» y pulsa **Enviar**. El perfil inicial pide respuestas breves y claras en español, con temperatura 0,3, penalización por repetición 1,1 y hasta 300 tokens por respuesta.
4. La respuesta aparece mientras se genera. Al terminar verás el tiempo hasta el primer texto, la duración y, cuando el motor lo indique, los tokens por segundo. Puedes copiar bloques de código y leer listas, encabezados y negritas en Markdown básico.
5. **Regenerar** repite la última pregunta. **Editar última pregunta** mueve el último mensaje al borrador y retira esa respuesta del historial actual.
6. Pulsa **Nuevo chat** al cambiar de tema. Se limpia la conversación y se conservan los ajustes de la pestaña. Recargar o cambiar de modelo limpia la sesión temporal.

Si el motor alcanza el límite de 300 tokens o se interrumpe después de enviar texto, Boreal conserva la respuesta parcial. Pulsa **Continuar respuesta** para solicitar el resto o **Descartar respuesta parcial** para recuperar la pregunta. La continuación puede repetir parte del texto. Los turnos parciales no se guardan en el historial hasta completarse.

### Historial local y exportación

El chat comienza en modo temporal. Para conservar una conversación abre **Historial local y exportación → Guardar copia**. Cada copia guarda la pregunta y la respuesta de cada turno completo, el modelo y la fecha. Los cambios posteriores requieren otra copia. El mensaje de sistema y la temperatura no se guardan.

Con el mismo modelo activo, pulsa **Ver historial**, selecciona una copia y elige **Abrir** o **Eliminar**. Eliminar la copia no borra el chat que ya está abierto. **Exportar JSON** crea un archivo independiente que puedes conservar sin usar la base de datos.

Boreal guarda las copias sin cifrar en `datos/chats.sqlite`. Cualquier persona con acceso al gestor o a ese archivo puede leerlas. Para migrarlas, cierra Boreal antes de copiar la base de datos.

El botón **Chat y agente local** abre la interfaz original en otra pestaña. Sus ajustes y los de otros clientes de la API son independientes. En **En línea → Ajustes de respuesta** puedes indicar un mensaje de sistema y una temperatura para el proveedor. Ambos son opcionales y se envían con la consulta. Déjalos vacíos si el modelo rechaza esos parámetros. Al cambiar de proveedor se restablecen.

Una temperatura baja reduce la variación entre respuestas. Verifica los datos importantes incluso cuando la respuesta suene convincente.

SmolLM2 es un modelo muy pequeño para comprobar la instalación. Para mejorar la calidad en español, prueba un modelo instructivo multilingüe como Qwen2.5 1.5B Instruct en Q4_K_M, si tu equipo tiene memoria suficiente.

Para salir, pulsa **Ctrl+C** en la consola. Cerrar la pestaña deja el motor funcionando. Boreal recuerda el último modelo activo.

## Skills en el chat

Abre la [biblioteca de Skills](http://127.0.0.1:18081/gestor#skills) en el gestor o pulsa **Skills** en llama.cpp. Puedes administrar la biblioteca incluso sin un modelo cargado desde el gestor.

**Nuevo skill** crea instrucciones de hasta 6000 caracteres. **Importar .md** abre un archivo para revisarlo antes de guardarlo. Los campos opcionales del encabezado son `name`, `type` (`text`, `vision` o `image`) y `model` (parte del nombre del modelo). Solo se procesa texto. Revisa cualquier instrucción descargada antes de usarla.

Las entradas incluidas se pueden duplicar. Tus copias se pueden editar, exportar y eliminar. La biblioteca personal se guarda en el almacenamiento local del navegador, sin sincronización. Usa el mismo perfil, dirección y puerto para compartirla entre el gestor y llama.cpp. Exporta las skills importantes antes de borrar los datos del sitio.

| Destino | Cómo usarlo |
| --- | --- |
| Modelo local | Activa un modelo, selecciona **Compatibles** y pulsa **Usar**. El gestor prepara un borrador en el chat configurable. Desde llama.cpp se añade al editor nativo. |
| Modelo en línea | Elige primero un modelo en **En línea**. Abre **Skills** y revisa el borrador antes de enviarlo al proveedor. |
| Visión | Requiere que el motor local anuncie visión o que el proveedor admita imágenes. Adjunta la foto en el chat antes de enviar. |
| Qwen Image u otro generador externo | Selecciona el destino externo, elige una skill de generación, prepara el prompt y cópialo en el generador. Boreal no instala ni ejecuta ese motor. |

### Auditoría de Instagram y TikTok

Abre **Skills → Optimizar perfil · Instagram y TikTok → Usar**. Elige la plataforma, indica el objetivo y pega la biografía, el público, los productos y las métricas que tengas. El modelo trabaja con los textos que compartas. No navega al perfil, inicia sesión ni publica cambios.

Ejemplo para un taller con datos ficticios

> Instagram. Objetivo de aumentar consultas por WhatsApp. Bio actual «SUR · Estampados y regalos». Vendemos poleras personalizadas a equipos deportivos en Santiago. Publicamos vídeos del proceso y fotos de entregas. En los últimos siete días hubo 200 visitas al perfil y 8 clics al enlace.

Pulsa **Preparar tarea**, revisa el texto y elige **Añadir al chat**. Comprueba la respuesta antes de editar tu perfil. En este ejemplo el porcentaje de clics sobre visitas es del 4 %. Un clic no implica una venta. Para comparar las dos bios registra visitas y clics de cada una durante siete días, con una frecuencia de publicación similar.

### Ejemplo con DTF

1. Con un modelo de texto activo, abre [DTF](http://127.0.0.1:18081/?skills=dtf) en llama.cpp.
2. Revisa las instrucciones y escribe la tarea. Esta skill prepara un prompt de redibujo.
3. Pulsa **Elegir carpeta** y marca hasta ocho referencias. La selección reemplaza la anterior. De cada imagen se incluye solo el nombre. Describe los detalles visibles en el campo de tarea. De cada TXT o MD marcado se incluye el contenido. Evita incluir datos privados.
4. Por ejemplo, escribe «En tigre.jpg hay una cabeza de tigre naranja con contorno negro. Conserva el texto SUR en blanco». Con un ancho de 28 cm, Boreal indicará 3307 px a 300 ppp como objetivo.
5. Pulsa **Preparar tarea**, revisa el mensaje, elige **Añadir al chat** y envíalo desde llama.cpp. Si el editor cambia, también puedes usar **Copiar**. El mensaje enviado se guarda en el historial del chat. **Limpiar** borra la selección del formulario.

El resultado de DTF es un prompt de texto. Para redibujar la estampa hace falta llevar ese prompt y la foto a un generador de imágenes y comprobar el PNG resultante.

## Explorador de proyectos

En **Agente local**, abre la carpeta y selecciona **Skill para esta tarea**. Puedes elegir una skill personal importada desde **Skills**. Revisa sus instrucciones y escribe una tarea concreta, por ejemplo «Lee pauta.md y redacta la introducción a partir de resultados.txt». El límite conjunto es de 6000 caracteres. El agente trabaja con texto y mantiene los permisos seleccionados. Usa **Sin skill** para volver al flujo habitual.


Esta función experimental usa el modelo local activo y solicita una acción estructurada a llama.cpp en cada turno. Se probó con Llama 3.2 3B Instruct Q4_K_M en Windows. El resultado depende del modelo y del contexto disponible.

1. Activa un modelo en **En mi equipo** y abre **Chat y agente local**. Pulsa **Agente** en el menú flotante del [chat de Boreal](http://127.0.0.1:18081/). **Volver al chat** conserva la tarea en la misma pestaña. El historial de llama.cpp y el registro del agente son independientes. También puedes usar [Agente local en el gestor](http://127.0.0.1:18081/gestor#agente).
2. Pulsa **Probar ejemplo** y después **Iniciar tarea**. Comprueba que el registro muestra la lectura de `nota.txt` y que la respuesta menciona la sala Aurora y las 10:30.
3. Cierra la sesión. Pulsa **Elegir carpeta** en Windows o Linux con Zenity y escritorio gráfico. También puedes pegar la ruta absoluta y pulsar **Abrir carpeta**. En **Solo lectura** puedes pedirle que revise archivos. Navegar hacia una subcarpeta mantiene el acceso a toda la carpeta abierta.
4. Para editar, elige **Proponer cambios y pruebas con aprobación** antes de iniciar la tarea. Compara el archivo completo antes y después. **Guardar cambio** reemplaza el archivo o lo crea. Si el original cambió mientras revisabas, Boreal cancela la escritura. Una autorización sirve para una acción y caduca a los 30 minutos. **Rechazar** termina la sesión. Las pruebas con `node --test` requieren otra autorización y pueden acceder a la red y a archivos fuera del proyecto.
5. **Detener** interrumpe la tarea y conserva los cambios ya aprobados. Al terminar, **Deshacer** revierte la última escritura del agente si el archivo sigue intacto. Para un archivo nuevo, deshacer lo elimina. Puedes repetir la operación en orden inverso. Los efectos de las pruebas quedan fuera de esta función.
6. Las copias temporales se mantienen en memoria hasta 30 minutos desde la última escritura. Al cerrar la sesión, recargar la página o reiniciar Boreal se pierde el acceso a ellas. Pulsa **Cerrar sesión** cuando termines.

El agente excluye enlaces y rutas ocultas, así como carpetas de dependencias, datos y modelos. Revisa los archivos del proyecto antes de abrirlo. Los archivos permitidos pueden contener información sensible. Las pruebas ejecutan código con los permisos de tu usuario y deben autorizarse solo en proyectos de confianza. Las sesiones se limitan a 12 pasos y se mantienen en memoria. No hay navegación web ni terminal libre en esta versión experimental. El modelo puede equivocarse y sus propuestas requieren revisión.

## Qué modelo elegir

En **En mi equipo → Recomendado para tu equipo**, el análisis se ejecuta en tu PC una vez que termina de cargar el motor. Elige una tarea. Pulsa **Volver a analizar** para actualizar la lectura después de cerrar aplicaciones.

| Prioridad | Cómo se decide |
| --- | --- |
| Conversación | Prioriza un instructivo local reconocido por su nombre. Como alternativa propone Qwen2.5 Instruct Q4_K_M según los recursos. |
| Programación | Prioriza un modelo Coder instructivo local o propone Qwen2.5 Coder según los recursos. |
| Rapidez | Prioriza velocidades medidas en el chat o con **Optimizar**. Sin mediciones propone una opción ligera. |

La sugerencia muestra el presupuesto de RAM, la cuantización y el contexto recomendado. Cuando hay variantes locales del mismo nombre, Advisor puede mostrar cuantizaciones alternativas. Si recomienda reducir el contexto, cámbialo en los ajustes del motor antes de activar el modelo. Si el modelo ya está instalado, puedes activarlo. Si falta, **Descargar** pide confirmación y verifica la descarga desde Hugging Face. El análisis no descarga modelos ni cambia el que está activo.

Las velocidades del chat se guardan localmente como las últimas nueve muestras por modelo, contexto y motor. Advisor muestra su mediana. Si no hay muestras, puede usar la prueba CPU de **Optimizar**. Las cargas de trabajo son distintas y las velocidades sirven como orientación. Los nombres de archivo se usan para inferir la tarea y la cuantización. Comprueba la ficha del modelo para confirmar su contenido.

**Cómo se estima la memoria.** Se toma la RAM libre y se añade, si está disponible, el 80 % del menor valor entre la memoria residente del motor local y el tamaño del modelo activo. Esa parte podría liberarse al cambiar de modelo. Se reserva para otras tareas el mayor valor entre 1 GiB y el 15 % de la RAM total. Se calcula la necesidad del nuevo modelo como 1,25 veces su archivo más 0,75 GiB. Por cada 4096 tokens de contexto por encima de los primeros 4096 se suman 0,25 GiB. Si el sistema no permite consultar la memoria residente del proceso, se usa solo la RAM libre. El cálculo puede variar con el contexto, la arquitectura y la carga del equipo.

Los límites de tamaño por CPU son orientativos. Con menos de 4 hilos se propone hasta 0.5B, con 4 a 7 hasta 1.5B, con 8 a 11 hasta 3B y con 12 o más hasta 7B, según el catálogo. Para nuevas descargas se comprueba además el espacio disponible en el disco de modelos, con 500 MB de margen. La VRAM no se suma porque el motor actual usa CPU. Las velocidades medidas son locales. El análisis no puntúa la calidad de las respuestas ni garantiza compatibilidad.

## Boreal Advisor

1. Abre el panel local y elige uso general, conversación, programación o razonamiento en **Boreal Advisor**.
2. Pulsa **Explorar con llmfit**. La primera vez Boreal descarga [llmfit v1.1.28](https://github.com/AlexsJones/llmfit/releases/tag/v1.1.28) desde GitHub con curl, verifica el SHA-256 del paquete y lo extrae con tar dentro de `runtime/`. El paquete conserva su licencia MIT. La consulta es opcional y el recomendador de CPU sigue disponible si falla.
3. Compara hasta cinco candidatos GGUF. El modo de ejecución, la compatibilidad, la cuantización, el espacio y los tokens por segundo son proyecciones de llmfit. El contexto efectivo puede ser menor que el límite elegido. Cambiar el contexto requiere repetir el análisis.
4. Revisa **Boreal CPU**. La RAM se aproxima con la fórmula del recomendador local usando el tamaño en disco de llmfit como aproximación al peso del GGUF, tratado como GiB. La advertencia de margen considera la RAM libre actual y la reserva del sistema sin sumar memoria recuperable. Una GPU detectada no activa CUDA. Usa **Optimizar** para medir la CPU y el chat configurable para comparar motores.
5. Pulsa **Buscar GGUF** para consultar Hugging Face por nombre. La disponibilidad de la variante sugerida depende de los repositorios públicos. Comprueba el autor, la licencia, la cuantización y el tamaño antes de confirmar la descarga. Explorar no sustituye el modelo activo.

## Catálogo GGUF

En **En mi equipo**, debajo de **Mis modelos**, abre **Catálogo GGUF**. Busca por nombre o autor. El filtro inicial muestra 33 originales. También puedes ver 283 variantes etiquetadas como modificadas por la fuente. La etiqueta *uncensored* describe cómo se anuncia el modelo. No garantiza su comportamiento, seguridad o calidad.

El índice se consulta sin conexión. **Ver GGUF** pide a Hugging Face la lista actual de archivos. Revisa la ficha enlazada, la procedencia y la licencia. Algunas referencias pueden haber cambiado o carecer de archivos compatibles. Boreal mantiene la advertencia **Sin probar** de la fuente. El resto tampoco ha sido validado individualmente por Boreal.

### Memoria y contexto

- La estrella marca una sugerencia preliminar por tamaño, RAM disponible y espacio en disco. Entre las variantes que caben, Boreal prioriza Q4_K_M, Q4_K_S, Q3_K_M, IQ3_M y Q2_K, en ese orden. El resto sigue disponible para selección manual.
- Pulsa **Calcular RAM** en un archivo de la biblioteca o en un resultado de Hugging Face. Boreal lee hasta 1 MiB de cabecera. En remoto solicita un rango y cancela si el servidor intenta devolver el archivo completo.
- Para arquitecturas reconocidas con metadatos suficientes, estima una caché KV en FP16 a partir del número de capas, cabezas KV, dimensiones de claves y valores, y tokens. Suma el tamaño del archivo y 1 GiB para el motor. Es una aproximación, especialmente en modelos con atención deslizante. Si faltan datos, usa la estimación general. El máximo sugerido se limita a las opciones de Boreal y, cuando se conoce, al contexto nativo.
- **Elegir** prepara el nuevo valor en **Ventana de contexto**. Revisa el valor antes de pulsar **Aplicar**. El contexto es global y recarga el modelo activo. Si estás explorando un modelo distinto, actívalo primero o ajusta el contexto antes de cargarlo.

### Procedencia

Índice derivado de [51bodila/all-uncensored-ai](https://github.com/51bodila/all-uncensored-ai/tree/77f01c8987b935f0e6c7610a37e429df10cd2852), con [aviso MIT](../src/catalogo/LICENSE). Solo se conservan nombre, repositorio GGUF, tipo y estado de prueba. El catálogo no incluye los pesos ni ejecuta comandos externos. Para reconstruirlo desde la revisión fijada, usa `node scripts/catalogo.mjs`. Las actualizaciones requieren revisar la nueva revisión y su huella SHA-256.

## Boreal Arena

1. Instala dos GGUF y activa uno. Espera a que termine cualquier descarga o ajuste de CPU.
2. Abre **Boreal Arena**, selecciona dos modelos distintos y escribe una pregunta de hasta 2000 caracteres.
3. Pulsa **Comparar respuestas**. Cada modelo recibe solo esa pregunta, con temperatura cero y hasta 256 tokens de salida. El panel muestra el tiempo de respuesta sin carga del motor y, si el motor los proporciona, los tokens y la velocidad.
4. El servidor ejecuta los modelos por turnos y trata de restaurar el modelo inicial incluso si uno falla. Durante la comparación, la API de inferencia local devuelve HTTP 503. La caché del motor se pierde al cambiar de modelo. Evita iniciar una comparación si dependes de otra sesión local.

La pregunta y los resultados permanecen en el equipo. Arena no llama a los proveedores en línea ni guarda un historial de comparaciones.

## Añadir y cambiar modelos

### Desde Hugging Face

1. En **Explorar Hugging Face**, escribe un nombre como `Qwen2.5` o pega la dirección del repositorio.
2. Pulsa **Buscar**. Si aparecen varios repositorios, elige **Ver archivos**. Compara el tamaño de cada variante con tu RAM.
3. Pulsa **Descargar** y confirma el archivo. Puedes pausar la transferencia o añadir otros modelos a la cola.
4. Cuando aparezca en **Mis modelos**, pulsa **Activar** y espera a que termine la carga. Abre una conversación nueva.

El catálogo admite repositorios públicos con archivos GGUF individuales en la raíz y SHA-256 publicado. La descarga se verifica antes de incorporarla. Los archivos divididos, proyectores de visión y repositorios privados quedan fuera de esta versión.

### Descargas reanudables

Las descargas de modelos que inicias desde el panel aparecen bajo **Mis modelos**. Boreal transfiere un archivo a la vez. La velocidad es el promedio desde el último inicio y el tiempo restante es aproximado.

- **Pausar** conserva el progreso y deja pasar al siguiente modelo. **Reanudar** continúa desde el último byte guardado. Si hay otra transferencia, se añade al final de la cola.
- Si se interrumpe la red, vuelve a pulsar **Reanudar** cuando tengas conexión. Si reinicias Boreal, las transferencias pendientes aparecen pausadas. Cerrar solo la pestaña no detiene la descarga.
- **Descartar** elimina el parcial y su registro después de pedir confirmación. Para una descarga activa, pulsa primero **Pausar**. **Ocultar** quita un aviso de instalación y conserva el modelo.
- Si el servidor ignora el rango solicitado o falla la verificación SHA-256, **Desde cero** permite descartar el progreso y volver a descargar después de confirmar. Si el repositorio retiró la revisión, descarta la entrada y busca de nuevo el archivo.

El directorio oculto `modelos/.descargas/` contiene los archivos parciales y sus registros de origen, revisión, tamaño y SHA-256. Consérvalo al trasladar la biblioteca con Boreal cerrado. Se comprueba el espacio para los bytes que faltan y se verifica el archivo completo antes de instalarlo. Boreal bloquea duplicados por nombre o huella entre las descargas pendientes y evita sobrescribir un modelo existente.

Los archivos `.part` de versiones anteriores carecen de registro de origen y quedan intactos. Esta función no cubre la descarga inicial de Node.js, llama.cpp ni el modelo de ejemplo del instalador.

### Desde una carpeta

Pulsa **Abrir carpeta** y copia un archivo de texto generativo `.gguf` v2 o v3 directamente en `modelos/`. Espera a que termine la copia. La lista se actualiza sola. Para liberar espacio, cierra Boreal y retira el archivo de esa carpeta.

La comprobación local revisa el encabezado y la estabilidad del tamaño. No garantiza que el modelo esté completo o que su arquitectura sea compatible. Usa fuentes de confianza.

> **Loyal 6GB requiere un motor especial.** Conserva el nombre `loyal-6gb.gguf`. En **Mis modelos**, pulsa **Preparar motor Loyal** y confirma. Boreal descarga el código de llama.cpp y el parche oficial, compila un motor CPU separado y luego habilita **Activar**. Se requieren Git, CMake y un compilador C++ (en Windows, Visual Studio Build Tools con desarrollo de escritorio para C++). La compilación puede tardar varios minutos y necesita internet y espacio en disco. Consulta `runtime/loyal-build.log` si falla. El motor habitual permanece disponible para los demás modelos. Consulta las [instrucciones de LoyalAI](https://huggingface.co/LoyalAI/loyal-6gb#quick-start).

## Modelos en línea

El panel abre por defecto **En mi equipo**. Para comparar respuestas, deja el chat local abierto en otra pestaña y selecciona **En línea** en el panel. Puedes usar esta sección incluso con la biblioteca local vacía.

| | En mi equipo | En línea |
| --- | --- | --- |
| Ejecución | CPU o GPU local con llama.cpp | Infraestructura del proveedor |
| Modelo | Archivo GGUF en modelos/ | Selección del catálogo del proveedor |
| Cuenta | Ninguna para el chat | Clave API personal |
| Internet | Opcional después de instalar | Necesario |
| Historial | Chat de llama.cpp en el navegador | Temporal en la pestaña del panel |

| Proveedor | Clave API | Catálogo |
| --- | --- | --- |
| OpenRouter | [Crear clave](https://openrouter.ai/settings/keys) | Público con filtro de tarifa cero por token |
| NVIDIA | [NVIDIA Build](https://build.nvidia.com/settings/api-keys) | Nemotron de texto, catálogo público |
| Groq | [Consola](https://console.groq.com/keys) | Con clave |
| Google Gemini | [Google AI Studio](https://aistudio.google.com/apikey) | Con clave, catálogo nativo de Google |
| DeepSeek | [Plataforma](https://platform.deepseek.com/api_keys) | Con clave |
| Mistral | [Consola](https://console.mistral.ai/api-keys) | Con clave |
| Cerebras | [Cerebras Cloud](https://cloud.cerebras.ai/) | Con clave |
| Together AI | [Panel de cuenta](https://api.together.ai/settings/api-keys) | Con clave |

1. Selecciona un proveedor. Usa **Obtener clave** para abrir su portal. Pega la clave correspondiente en **Clave API personal**. Cada proveedor gestiona sus propios permisos, saldos y límites.
2. Pulsa **Consultar catálogo**. Boreal filtra los modelos de texto según los datos publicados. La disponibilidad y las funciones de cada modelo dependen del proveedor y de tu cuenta.
3. Busca una familia y elige un modelo. En OpenRouter, **Solo tarifa cero por token** filtra por precio de entrada y salida publicado. Comprueba otros cargos, límites y disponibilidad en tu cuenta antes de enviar.
4. Escribe un mensaje y pulsa **Enviar**. Cada envío incluye la conversación en línea actual para mantener el contexto. **Detener** interrumpe la espera en el navegador. El proveedor puede haber procesado ya la solicitud.
5. **Nuevo chat** borra el contexto de la conversación. **Borrar clave y conversación** limpia también las credenciales y la selección. Cambiar de proveedor o recargar la página elimina la sesión temporal. Volver a **En mi equipo** la conserva en la pestaña.

Con NVIDIA, el servidor de Boreal intermedia las solicitudes al destino fijo https://integrate.api.nvidia.com/v1. Consulta el catálogo sin credenciales y reenvía la clave y el historial de ese chat al enviar mensajes. No registra la clave en disco. Con los demás proveedores, el navegador se conecta directamente a la API seleccionada. Para consultar catálogos privados también se envía la clave a ese proveedor. Comprueba que has elegido el correcto antes de pegarla. Boreal no escribe la clave en disco ni la guarda en el servidor. Evita guardar la clave en el gestor de contraseñas de equipos compartidos. Los proveedores externos pueden almacenar o procesar los datos según sus políticas. No envíes secretos ni información confidencial.

La pestaña en línea solo procesa los archivos que adjuntas expresamente. No incorpora perfiles ni conversaciones locales. No cambia el modelo activo en la API local. La RAM que ocupa el modelo local sigue reservada mientras esté cargado. Si falla una petición remota, Boreal no la reenvía a otro proveedor.

### NVIDIA Nemotron

En **En línea** selecciona **NVIDIA → Consultar catálogo**. Elige una variante de Nemotron para texto. Usa **Obtener clave** para generar una clave de NVIDIA Build y pégala en el panel. Envía tu pregunta. El modelo se ejecuta en NVIDIA y no requiere una GPU NVIDIA en tu equipo. El acceso, las cuotas y los modelos publicados dependen de tu cuenta. El catálogo excluye modelos especializados de clasificación, seguridad y embeddings.

Si actualizas desde una versión anterior, reinicia Boreal para cargar el nuevo servidor y recarga el panel.

## Adjuntar documentos y fotos

En **En línea**, consulta el catálogo y elige un modelo. Junto a **Adjuntar** aparecen los formatos disponibles. Puedes elegir un archivo, arrastrarlo al cuadro de escritura o pegar una imagen desde el portapapeles. Revisa el nombre y la vista previa de la foto. Usa **Quitar** para descartarlo o escribe una pregunta y pulsa **Enviar**.

| Archivo | Disponibilidad | Qué se envía |
| --- | --- | --- |
| TXT, MD o CSV | Todos los proveedores | Texto UTF-8, hasta 256 KiB y 60 000 caracteres |
| DOCX | Todos los proveedores | Texto del cuerpo del documento, hasta 60 000 caracteres. Archivo de hasta 5 MiB y XML interno de hasta 4 MiB. No se adjuntan imágenes ni se conserva el diseño. |
| PDF completo | OpenRouter y modelos Gemini compatibles | Hasta 5 MiB. El proveedor recibe el archivo completo y puede aplicar cargos de procesamiento. |
| PDF como texto | NVIDIA, Groq, DeepSeek, Mistral, Cerebras, Together AI y demás modelos Gemini | Hasta 5 MiB y 200 páginas. Se extrae el texto en el navegador. Puedes revisarlo y editarlo antes del envío. |
| JPG, PNG o WebP | Modelos identificados con **Visión** | Una copia JPEG de hasta 1600 píxeles por lado, sobre fondo blanco. Original de hasta 10 MiB. |

Se admite un archivo por mensaje. Los modelos de visión se identifican por los datos del catálogo o por familias conocidas, incluidos Nemotron Omni y Super VL. El proveedor puede restringir el tipo, el tamaño o los tokens. La detección no garantiza que una variante concreta admita imágenes.

Boreal prepara el adjunto en el navegador. Al enviar, comparte el contenido indicado con el proveedor elegido. En NVIDIA, pasa por el servidor local antes de llegar al proveedor. Boreal no guarda una copia del adjunto en disco. El historial posterior incluye tu pregunta y la respuesta, que podría citar el archivo, pero no vuelve a incluir el adjunto. Para otra lectura, adjúntalo de nuevo. Si la solicitud falla, el archivo queda seleccionado para que puedas quitarlo o reintentar.

### Leer un PDF en el chat en línea

Selecciona el modelo, pulsa **Adjuntar** y elige un PDF. Antes de enviar, revisa el indicador junto al nombre del archivo. Por ejemplo, puedes preguntar «Resume las conclusiones e indica en qué páginas aparecen».

- **PDF completo** envía el archivo original al proveedor. Para escaneos, tablas o gráficos, elige un modelo que pueda interpretar imágenes. La lectura de estos elementos depende del servicio.
- **Solo texto** muestra el texto extraído con números de página. Puedes editarlo en **Revisar y editar el texto que se enviará**. Se admiten hasta 300 000 caracteres extraídos y 60 000 por envío. Si superas el límite, recorta el texto o adjunta menos páginas. Algunos modelos tienen un contexto menor.
- En modo texto no se incluyen imágenes y puede cambiar el orden de columnas o tablas. Se avisa si hay páginas sin texto. No se aplica OCR automáticamente. Si el PDF solo contiene escaneos, usa el envío completo o aplica OCR antes. Si exige contraseña, usa una copia desbloqueada que tengas permiso para compartir.
- Si actualizas desde una versión anterior, reinicia Boreal y recarga la página para que el navegador encuentre el lector.

El lector local incluye [PDF.js](https://github.com/mozilla/pdf.js) 6.5.438 de Mozilla, distribuido bajo [Apache 2.0](../web/pdfjs/LICENSE). Sus dos módulos se sirven desde la carpeta web/pdfjs/build del proyecto.

## Motor local y aceleración

El primer inicio usa CPU. Para probar la GPU, abre **En mi equipo → Motor local · CPU y GPU**. El chat en línea funciona de manera independiente.

1. Pulsa **Instalar CUDA** para NVIDIA o **Instalar Vulkan** para una gráfica compatible. Boreal descarga paquetes oficiales de [llama.cpp b13368](https://github.com/ggml-org/llama.cpp/releases/tag/b13368), comprueba sus huellas SHA-256 y los extrae en carpetas separadas dentro de `runtime/`. Se necesita un controlador compatible. Boreal no instala controladores.
2. Si el motor ya está instalado, pulsa **Detectar**. Selecciona un modo y, si hay varias tarjetas, el dispositivo. La memoria libre es una lectura puntual. Una gráfica integrada puede compartir RAM con el sistema.
3. Deja **Capas en GPU** vacío para que llama.cpp ajuste el reparto con un margen objetivo de 768 MiB. El contexto elegido se mantiene. Para limitar la carga manualmente, indica de 1 a 256 capas. Ocho es un punto de partida para probar una distribución parcial. La cantidad real depende del modelo y del motor.
4. Pulsa **Aplicar motor** al terminar la respuesta actual. El modelo se recarga y se pierde la caché del motor. El puerto local no cambia. La primera carga y la primera respuesta pueden tardar varios minutos.
5. Consulta **En uso**. Si llama.cpp no comunica el número de capas, el panel muestra la configuración solicitada sin afirmar que se haya cargado esa cantidad. Prueba la misma pregunta varias veces desde el chat configurable y compara la velocidad después del calentamiento.

| Modo | Comportamiento |
| --- | --- |
| CPU | Usa el motor inicial y permite optimizar sus hilos. |
| Automático | Prueba los motores instalados en orden CUDA, Vulkan y CPU. No descarga nada por su cuenta. |
| CUDA o Vulkan | Prueba el motor seleccionado. Si falla la detección o la carga, intenta CPU. |

La selección se recuerda por plataforma en `datos/motor-*.json`. Si un controlador falla durante la generación, selecciona CPU y vuelve a activar el modelo. Al usar `BOREAL_SERVER` se respeta el ejecutable externo. Loyal conserva su requisito de motor parcheado.

Las descargas opcionales rondan 25–31 MB para Vulkan y 781–838 MB para CUDA incluyendo bibliotecas. Reserva espacio adicional para extraerlas. Los motores opcionales requieren curl y tar. La cola reanudable se aplica solo a los GGUF. En Linux se necesita que los controladores estén disponibles dentro del entorno de ejecución, incluido WSL. El hardware ARM64 sigue pendiente de validación.

## Optimizar la CPU

Con el equipo libre y un modelo activo, pulsa **Optimizar**. El chat se pausa mientras se prueba el modelo. En discos lentos o con modelos grandes puede tardar varios minutos. **Cancelar prueba** recupera la configuración anterior. **Restablecer** borra el perfil y vuelve al ajuste automático.

Boreal compara el modo automático con la mitad, la cuarta parte y el total de procesadores lógicos disponibles, con un límite de 32. Descarta una generación de calentamiento y mide tres respuestas de 16 tokens por opción. Solo cambia el ajuste si la mediana supera a la automática en más del 5 %. El perfil se guarda por modelo, equipo y motor.

- **Tokens/s** indica la velocidad de generación. Cuanto mayor sea, más deprisa aparecerá el texto.
- **RAM libre** cambia al abrir o cerrar programas. El porcentaje junto al modelo compara el archivo con la RAM total. El motor y el contexto también necesitan memoria.
- El resultado de una prueba breve no predice la calidad, el tiempo de carga ni la velocidad con documentos largos.

Boreal usa un modelo a la vez y **8192 tokens de contexto** por defecto. Puedes cambiarlo desde el panel (**Ventana de contexto**: `4096`, `8192`, `16384` o `32768` tokens) o fijarlo con la variable de entorno `BOREAL_CTX`. Un contexto mayor permite adjuntar archivos más largos, pero consume más RAM y puede hacer más lento el procesamiento en CPU. Cambiar el contexto no modifica los pesos.

## Chat en red local

1. En el equipo que tiene el modelo, inicia Boreal como de costumbre. Activa un modelo en **En mi equipo** y espera a que termine la carga.
2. Abre **Chat en red local**, bajo el nombre del modelo. Elige la dirección IPv4 de tu Wi-Fi o Ethernet. Evita adaptadores virtuales de Docker y VPN. Pulsa **Activar acceso** y despliega **Ver clave de acceso**.
3. Con el teléfono en la misma subred, escanea el QR o escribe en Safari o Chrome la dirección completa del panel, por ejemplo `http://192.168.1.42:18082`. Usa la IP que aparece en tu PC. Introduce los 16 caracteres de la clave y pulsa **Conectar**.
4. Mantén el PC encendido y sin suspensión. Varios dispositivos pueden conectarse, pero el chat de red procesa una generación a la vez. El resto espera en cola. En el gestor puedes desconectar una sesión. Para impedir que vuelva a entrar con la misma clave, detén el acceso y actívalo de nuevo. Si cambias de modelo, sal del chat móvil y vuelve a conectar.
5. Pulsa **Detener acceso** en el gestor para cerrar las conexiones. Cada activación genera una nueva clave y al reiniciar Boreal la función queda apagada.

En **Historial** puedes activar el guardado local sin cifrar de hasta 15 chats por modelo, con los últimos 60 mensajes de cada uno. Los textos adjuntos forman parte del historial. Las imágenes no se guardan. La biblioteca **Skills** es independiente en cada navegador.

**Adjuntar** permite revisar texto extraído de TXT, MD, CSV, DOCX y PDF con texto seleccionable. Revisa si hay recortes antes de enviar. JPG, PNG y WebP requieren visión confirmada por el motor. El tiempo se mide sin la espera en cola y la velocidad aparece si el motor la comunica. El QR se genera localmente y contiene solo la dirección.

El puerto TCP 18082 ofrece el chat móvil. Los archivos del anfitrión, el agente y la administración se quedan en el PC. La clave permite utilizar el modelo a cualquiera del segmento que la conozca. HTTP no cifra los mensajes ni la clave. Utiliza una red privada de confianza, sin redirigir puertos en el router.

Si no conecta, comprueba que ambos equipos estén en la misma subred, que la Wi-Fi no aísle clientes y que el cortafuegos permita TCP 18082 desde esa subred. Si cambia la IP, detén el acceso, pulsa **Actualizar** y actívalo con la nueva dirección.

## API local

| Servicio | Dirección |
| --- | --- |
| Administrador | http://127.0.0.1:18081/gestor |
| Chat | http://127.0.0.1:18081/ |
| API compatible con clientes OpenAI | http://127.0.0.1:18081/v1 |

Con un modelo activo, prueba este ejemplo en PowerShell. Consulta primero el identificador activo para que puedas cambiar de modelo sin editar el ejemplo.

```powershell
$api = 'http://127.0.0.1:18081/v1'
$modelo = (Invoke-RestMethod "$api/models").data[0].id
$peticion = @{
  model = $modelo
  messages = @(@{ role = 'user'; content = 'Hola' })
  max_tokens = 64
} | ConvertTo-Json -Depth 5
$respuesta = Invoke-RestMethod "$api/chat/completions" -Method Post -ContentType 'application/json' -Body $peticion
$respuesta.choices[0].message.content
```

**Privacidad.** El chat de **En mi equipo** se procesa en tu PC. Las conversaciones de **En línea** se envían al proveedor elegido. El catálogo envía las búsquedas a Hugging Face y la instalación contacta a los proveedores indicados. La interfaz del chat usa el almacenamiento del navegador. Copiar la carpeta no transfiere ese historial. El gestor escucha solo en 127.0.0.1 y no exige contraseña local. No lo expongas a Internet ni a una red compartida.

## Solución de problemas

**Archivo auxiliar MTP o error Gemma4Assistant**. Los archivos como `mtp-gemma-4-12B-it.gguf` necesitan el modelo principal correspondiente. Boreal los identifica en la biblioteca y evita activarlos. Elige un modelo Instruct independiente. Puedes conservar el auxiliar en la carpeta.

| Si ocurre esto | Prueba lo siguiente |
| --- | --- |
| La ventana se cierra o faltan archivos | Extrae el ZIP completo. Comprueba que Boreal.cmd y Boreal.sh están junto a src y web. |
| Windows muestra un aviso de seguridad | Comprueba el origen del ZIP antes de ejecutar archivos. Si el equipo está administrado, consulta a su responsable. |
| Falló una descarga o la verificación | Revisa la conexión, los permisos y el espacio libre. Vuelve a ejecutar el lanzador de tu sistema. |
| El navegador no se abre | Abre manualmente http://127.0.0.1:18081/gestor con la consola abierta. |
| El puerto está ocupado | Comprueba si Boreal ya está abierto. Cierra el proceso anterior desde su consola o cambia BOREAL_PORT. |
| La biblioteca está vacía | Descarga un GGUF desde el catálogo. Si borraste el ejemplo, Boreal respeta esa decisión. |
| El motor está incompleto | Cierra Boreal, renombra la carpeta llama de tu sistema como llama-respaldo y abre Boreal para recuperar el motor estándar. Conserva los motores especiales. |
| El modelo no carga o va lento | Cierra otras aplicaciones, prueba un GGUF más pequeño o espera a que termine la carga desde el disco. |

## Actualizar o desinstalar

**Actualizar:** cierra Boreal y extrae la nueva versión en otra carpeta. Copia tus archivos de `modelos/` antes del primer inicio. Si usas un motor propio, configúralo antes de abrir la nueva versión. Conserva la carpeta anterior hasta verificar que todo funciona.

**Desinstalar:** cierra la consola, guarda los modelos que quieras conservar y elimina la carpeta de Boreal y sus accesos directos. El redistribuible compartido de Microsoft y los datos del navegador se administran por separado.

## Desarrollo

```text
Boreal.cmd          Instalación y arranque para Windows
Boreal.sh           Instalación y arranque para Linux
src/plataforma.mjs  Selección del motor y apertura del escritorio
src/nvidia.mjs      Catálogo y chat de Nemotron mediante NVIDIA Build
src/instalar.mjs    Descargas, comprobaciones y preparación
src/servidor.mjs    API local, gestión del motor y catálogo
src/biblioteca.mjs  Detección de GGUF y hardware
src/contexto.mjs    Validación, lectura y sobrecarga RAM del contexto
src/optimizador.mjs Mediciones y selección del perfil
src/recomendador.mjs Selección local según la tarea y los recursos
web/index.html      Panel de control
web/adjuntos.mjs    Lectura de adjuntos y formatos de cada proveedor
tests/              Pruebas automatizadas
runtime/            Node.js y llama.cpp locales
modelos/            Biblioteca del usuario
datos/              Selección del modelo y perfiles
```

Opciones para PowerShell desde la raíz del proyecto en Windows x64.

```powershell
# Preparar el entorno sin iniciar el servidor
.\Boreal.cmd --solo-instalar

# Omitir el ejemplo en la primera instalación
.\Boreal.cmd --sin-modelo

# Iniciar sin abrir una pestaña
.\Boreal.cmd --sin-navegador

# Ejecutar las pruebas con el Node local
.\runtime\node.exe --test tests/boreal.test.mjs tests/descargas.test.mjs tests/motores.test.mjs
```

Las opciones anteriores son independientes. Para evitar descargar el ejemplo al preparar el entorno, usa `.\Boreal.cmd --solo-instalar --sin-modelo`. Puedes definir `BOREAL_SERVER` con la ruta absoluta de un motor compatible (llama-server.exe en Windows o llama-server en Linux), `BOREAL_PORT` con un puerto alternativo y `BOREAL_CTX` con el tamaño de contexto (`4096`, `8192`, `16384` o `32768`). Con el entorno preparado, también puedes ejecutar `node src/servidor.mjs` usando Node.js 22.16 o superior.

El servidor inicia llama.cpp en un puerto interno temporal con una clave efímera. El navegador y los clientes de la API usan siempre el puerto exterior. Al cambiar de modelo se libera el anterior y se intenta recuperarlo si la carga falla.

### Distribución y créditos

Los directorios `runtime/`, `modelos/` y `datos/` están excluidos de Git. El ZIP de código debe incluir Boreal.cmd, Boreal.sh, el código, las pruebas y esta documentación. El instalador obtiene las dependencias desde sus proveedores. Consulta las licencias de [Node.js](https://github.com/nodejs/node/blob/main/LICENSE), [llama.cpp](https://github.com/ggml-org/llama.cpp/blob/master/LICENSE) y [SmolLM2](https://huggingface.co/HuggingFaceTB/SmolLM2-135M-Instruct) antes de redistribuir sus archivos.
