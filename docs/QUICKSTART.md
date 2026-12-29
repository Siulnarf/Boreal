# Boreal · Run local AI on Windows and Linux

[Español](../README.md) · [Download ZIP](https://github.com/Siulnarf/Boreal/archive/refs/heads/main.zip) · [Report an issue](https://github.com/Siulnarf/Boreal/issues)

Find a language model that fits your PC before you download it. Boreal combines hardware estimates from llmfit, a GGUF model library and local chat powered by llama.cpp. The interface is in Spanish.

## Start in three steps

1. Extract the ZIP to a writable folder. The first launch downloads Node.js, llama.cpp and a small SmolLM2 model if your library is empty.
2. On Windows 10/11 x64, double-click `Boreal.cmd`. On Linux, open a terminal in the extracted folder and run `bash Boreal.sh`. Keep the terminal open.
3. Open the [dashboard](http://127.0.0.1:18081/gestor), select a model and open [chat](http://127.0.0.1:18081/). Press Ctrl+C in the terminal to stop Boreal.

## Pick a model

- **Boreal Advisor** downloads llmfit on first use. Pick a task and click **Explorar con llmfit** to compare up to five candidates.
- **Buscar GGUF** searches Hugging Face. Check the model license, file size and quantization before downloading. You can also copy compatible GGUF files into `modelos/`.
- **Optimizar** measures local CPU performance. The bundled engine uses CPU inference. GPU estimates describe potential performance with a suitable backend. Linux ARM64 hardware testing is pending.

## Connect a client

Use `http://127.0.0.1:18081/v1` as the API base URL. Switch models in the dashboard without changing your client configuration. Keep this unauthenticated service on localhost.

Local chat runs on your computer. The optional **En línea** tab sends messages and attachments to the selected remote provider. Provider charges may apply.
