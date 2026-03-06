#!/bin/bash
export electron_config_cache="$(pwd)/.electron-cache"
npm run build && npm run run-prod
