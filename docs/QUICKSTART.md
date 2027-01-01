# Boreal · Run local AI on Windows and Linux

[Español](../README.md) · [Download ZIP](https://github.com/Siulnarf/Boreal/archive/refs/heads/main.zip) · [Report an issue](https://github.com/Siulnarf/Boreal/issues)

Find a language model that fits your PC before you download it. Boreal combines hardware estimates from llmfit, a GGUF model library and local chat powered by llama.cpp. The interface is in Spanish.

## Start in three steps

1. Extract the ZIP to a writable folder. The first launch downloads Node.js, llama.cpp and a small SmolLM2 model if your library is empty.
2. On Windows 10/11 x64, double-click `Boreal.cmd`. On Linux, open a terminal in the extracted folder and run `bash Boreal.sh`. Keep the terminal open.
3. Open the [dashboard](http://127.0.0.1:18081/gestor), select a model and open [chat](http://127.0.0.1:18081/). Press Ctrl+C in the terminal to stop Boreal.

## Try the local agent

In the main chat served by Boreal, click **Agente** at the top. Use **Volver al chat** to return without closing your task. The chat and task logs remain separate. **Deshacer** can undo approved file edits in reverse order while the session is open, for up to 30 minutes after the last write. Test side effects cannot be undone.

Select a local model, open [Agente local](http://127.0.0.1:18081/gestor#agente) and click **Probar ejemplo**, then **Iniciar tarea**. The default mode is read-only. For your own project, paste the absolute folder path and click **Abrir carpeta**. Review each full-file replacement before saving. Only approve Node tests for trusted projects. They run with your account permissions outside any sandbox.

## Pick a model

- **Boreal Advisor** downloads llmfit on first use. Pick a task and click **Explorar con llmfit** to compare up to five candidates.
- **Buscar GGUF** searches Hugging Face. Check the model license, file size and quantization before downloading. You can also copy compatible GGUF files into `modelos/`.
- **Optimizar** measures local CPU performance. CPU is the default. Under **Motor local · CPU y GPU**, install CUDA or Vulkan, choose the mode and click **Aplicar motor**. Leave the layer count blank for automatic fitting. **Automático** tries installed CUDA, Vulkan and then CPU. Compatible drivers are required. The first run can take several minutes. Linux ARM64 hardware testing is pending.

## Resume a download

Under **Mis modelos**, use **Pausar** to pause a dashboard download and **Reanudar** to continue. Pending transfers stay paused after restarting Boreal. Keep the hidden `modelos/.descargas/` folder with your library. **Descartar** deletes a partial transfer after confirmation. If the server ignores byte ranges or the final SHA-256 check fails, **Desde cero** restarts from scratch after confirmation. Legacy partials and installer downloads are excluded.

## Compare two local models

Open **Catálogo GGUF** to browse an offline snapshot of desktop model references from [all-uncensored-ai](https://github.com/51bodila/all-uncensored-ai). **Calcular RAM** reads a limited header from disk or Hugging Face and falls back to a general estimate if needed. Verify the license and publisher before downloading.

With two local GGUFs and one active model, open **Boreal Arena** and enter a question. The local API pauses while each model answers in turn. Boreal attempts to restore the previous model. Model loading time is excluded.

## Connect a client

Use `http://127.0.0.1:18081/v1` as the API base URL. Switch models in the dashboard without changing your client configuration. Keep this unauthenticated service on localhost.

Local chat runs on your computer. The optional **En línea** tab sends messages and attachments to the selected remote provider. Provider charges may apply.
