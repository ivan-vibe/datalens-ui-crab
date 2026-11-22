#!/usr/bin/env bash
# Build chart-kernel.wasm (no wasm-bindgen, plain C ABI).
set -euo pipefail
cd "$(dirname "$0")"
cargo build --release --target wasm32-unknown-unknown
cp target/wasm32-unknown-unknown/release/chart_kernel.wasm ./chart-kernel.wasm
ls -lh chart-kernel.wasm
