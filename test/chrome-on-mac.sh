#!/bin/sh
set -eu
exec "$HARBOR_TEST_CHROME" "$@" 2>>"$HARBOR_TEST_LOG"
