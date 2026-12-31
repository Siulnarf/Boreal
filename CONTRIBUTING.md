# Desarrollo de Boreal

Usa Node.js 22.16 o posterior. Las pruebas usan módulos integrados y se pueden ejecutar sin descargar modelos ni configurar claves.

```sh
git clone https://github.com/Siulnarf/Boreal.git
cd Boreal
npm test
```

Para ejecutar la aplicación completa, sigue el [primer inicio](README.md#primer-inicio). Con el motor instalado puedes usar `npm start`.

## Dónde hacer cambios

- `Boreal.cmd` y `Boreal.sh` preparan Node.js. `src/instalar.mjs` prepara el motor y el modelo de ejemplo.
- `src/servidor.mjs` gestiona el panel, las rutas de la API y el ciclo de vida de llama.cpp.
- `src/biblioteca.mjs`, `src/recomendador.mjs` y `src/contexto.mjs` gestionan los modelos y el cálculo de memoria.
- `web/index.html` contiene la interfaz. `web/adjuntos.mjs` procesa los archivos. Conserva la licencia de PDF.js al actualizar los módulos distribuidos.

## Antes de abrir una solicitud de cambios

1. Trabaja en una rama y añade una prueba en `tests/boreal.test.mjs` o `tests/descargas.test.mjs` para cada corrección reproducible.
2. Ejecuta `npm test` y `git diff --check`. Actualiza la [guía](docs/GUIA.md) si cambia el comportamiento visible.
3. Revisa `git diff --cached --stat`. Excluye claves, conversaciones, modelos, ejecutables y datos personales de las capturas.
4. Describe el problema, los pasos para reproducirlo y los sistemas donde verificaste el cambio.

## Antes de distribuir una versión

- Prueba el ZIP en una carpeta nueva con espacios en Windows y Linux. Verifica el primer inicio y un segundo inicio con el modelo ya descargado.
- Envía un mensaje local, cambia el contexto y comprueba que `GET /v1/models` sigue disponible en el mismo puerto.
- Comprueba que cerrar con Ctrl+C libera el puerto. Revisa la versión en el paquete y la documentación.
- Para adjuntos usa archivos ficticios. Evita incluir claves reales en las pruebas automatizadas.
