#!/usr/bin/env bash
# Creates the sample files used by e2e/e2e-docs.mjs in e2e/files/ (git-ignored).
# The EICAR line is the industry-standard, harmless antivirus test string; it is generated here
# instead of being committed so it never trips antivirus on developer machines or in CI.
set -euo pipefail
DIR="$(dirname "$0")/files"
mkdir -p "$DIR"
printf '%%PDF-1.4\n1 0 obj<<>>endobj\ntrailer<<>>\n%%%%EOF\n' > "$DIR/statement.pdf"
for f in pan-card address slip-old slip-current; do cp "$DIR/statement.pdf" "$DIR/$f.pdf"; done
printf 'hello' > "$DIR/notes.txt"
# shellcheck disable=SC2016  # literal $ characters are part of the test string
printf '%s' 'X5O!P%@AP[4\PZX54(P^)7CC)7}$EICAR-STANDARD-ANTIVIRUS-TEST-FILE!$H+H*' > "$DIR/invoice.pdf"
echo "Sample files written to $DIR"
