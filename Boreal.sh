#!/usr/bin/env bash
set -euo pipefail
cd -- "$(dirname -- "${BASH_SOURCE[0]}")"
[[ $(uname -s) == Linux ]] || { echo 'En Windows abre Boreal.cmd.' >&2; exit 1; }
case "$(uname -m)" in
  x86_64) arch=x64; hash=a7fa9204c3f21869de0e3e6658ad8fbd119ade99de373d5791c3b72a7f34341c ;;
  aarch64|arm64) arch=arm64; hash=206121672327663b8b41d73a3a72bd412f4e5d336aad55cbdb3abe4af06787c7 ;;
  *) echo 'Arquitectura Linux no compatible. Se necesita x64 o ARM64.' >&2; exit 1 ;;
esac
[[ -f src/instalar.mjs ]] || { echo 'Extrae la carpeta completa antes de abrir Boreal.' >&2; exit 1; }
runtime="runtime/linux-$arch"
mkdir -p "$runtime"
if [[ ! -x "$runtime/node" ]]; then
  for tool in curl tar gzip sha256sum mktemp; do
    command -v "$tool" >/dev/null || { echo "Falta $tool. Consulta README.md." >&2; exit 1; }
  done
  tmp=$(mktemp -d "$runtime/node-XXXXXXXX")
  trap 'rm -f -- "$tmp/node.tar.gz" "$tmp/node"; rmdir -- "$tmp"' EXIT
  echo '[Boreal] Descargando y verificando Node.js para Linux…'
  package="node-v26.14.0-linux-$arch"
  curl --proto '=https' --proto-redir '=https' -fSL --retry 2 --connect-timeout 20 \
    -o "$tmp/node.tar.gz" "https://nodejs.org/dist/v26.14.0/$package.tar.gz"
  printf '%s  %s\n' "$hash" "$tmp/node.tar.gz" | sha256sum -c -
  tar -xzf "$tmp/node.tar.gz" --strip-components=2 --no-same-owner -C "$tmp" "$package/bin/node"
  chmod 755 "$tmp/node"
  "$tmp/node" --version
  mv -- "$tmp/node" "$runtime/node"
  rm -f -- "$tmp/node.tar.gz"
  rmdir -- "$tmp"
  trap - EXIT
fi
"$runtime/node" src/instalar.mjs "$@"
for arg in "$@"; do
  if [[ $arg == --solo-instalar ]]; then exit 0; fi
done
exec "$runtime/node" src/servidor.mjs "$@"
