#!/bin/bash
# Format and type check TypeScript/TSX files after Write/Edit operations (run from project root via lfc.sh)

file_path="$1"

# Only process TypeScript/TSX files
if [[ ! "$file_path" =~ \.(ts|tsx)$ ]]; then
    exit 0
fi

project_root="$(cd "$(dirname "$0")/.." && pwd)"

cd "$project_root" && ./lfc.sh "$file_path" || exit 2
