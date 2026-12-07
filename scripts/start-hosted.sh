#!/bin/bash
# Hosted entrypoint: Showdown sidecar in the background, API in front.
# If either process dies the container exits so the host restarts it.
node sim/server.mjs &
python -m uvicorn vgc_toolkit.main:app --host 0.0.0.0 --port "${PORT:-8000}" &
wait -n
exit 1
