#!/bin/sh
# Builds dist/ShowcaseAI.exe (Windows x64) from Linux, macOS or Windows (Git Bash).
set -eu
cd "$(dirname "$0")"
NODE_VERSION=${NODE_VERSION:-24.14.0}
FFMPEG_URL=https://files.pythonhosted.org/packages/d9/07/73b19acba7237928a8199c5526d9370b842bf51db457c4cbe835d7d2b9cd/imageio_ffmpeg-0.8.2-py3-none-win_amd64.whl
FFMPEG_SUM=c5d528e1daa9c17c71d7a600c31e1a0983ca739a20dd014159b2b7431b0b1ea7
(cd .. && npm ci --no-audit --no-fund && npm run build)
rm -rf stage && mkdir -p stage runtime ../dist
cp ../package.json ../package-lock.json stage/
(cd stage && npm ci --omit=dev --no-audit --no-fund)
sum() { node -e 'const h=require("crypto").createHash("sha256").update(require("fs").readFileSync(process.argv[1])).digest("hex"); if (h !== process.argv[2]) { console.error(process.argv[1] + " is not the file it should be: " + h); process.exit(1) }' "$1" "$2"; }
if [ ! -f runtime/node.exe ]; then
  curl -fsSL "https://nodejs.org/dist/v$NODE_VERSION/win-x64/node.exe" -o stage/node.exe
  sum stage/node.exe "$(curl -fsSL "https://nodejs.org/dist/v$NODE_VERSION/SHASUMS256.txt" | grep ' win-x64/node.exe$' | cut -d' ' -f1)"
  mv stage/node.exe runtime/node.exe
fi
if [ ! -f runtime/ffmpeg.exe ]; then
  curl -fsSL "$FFMPEG_URL" -o stage/ffmpeg.zip
  sum stage/ffmpeg.zip "$FFMPEG_SUM"
  unzip -q -o -j stage/ffmpeg.zip 'imageio_ffmpeg/binaries/*.exe' -d stage/ffmpeg
  mv stage/ffmpeg/*.exe runtime/ffmpeg.exe
  rm stage/ffmpeg.zip
fi
go run pack.go
GOOS=windows GOARCH=amd64 CGO_ENABLED=0 go build -trimpath -ldflags="-s -w -H=windowsgui" -o ../dist/ShowcaseAI.exe .
echo "Built dist/ShowcaseAI.exe"
