#!/bin/bash

# Script to run formatting and type checks on files/folders
# Usage: ./lfc.sh [--staged|-s] [--all|-a] [--name-only|-n] [--targets|-t] [--help|-h] [path1] [path2] [path3] ...
# If no arguments provided, automatically processes unstaged files
# Use --staged or -s to process staged files instead
# Use --all or -a to process all tracked files
# Use --name-only or -n to only show file names with issues (suppresses detailed output)
# Use --targets or -t to show which files would be checked (without running checks)
# Use --help or -h to show this help message

# Don't exit on error - we want to collect all issues
set +e

LFC_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
OXFMT="$LFC_ROOT/node_modules/.bin/oxfmt"
OXLINT="$LFC_ROOT/node_modules/.bin/oxlint"
TSC="$LFC_ROOT/node_modules/.bin/tsc"

FORMAT_EXTENSIONS_REGEX='\.(ts|tsx|js|mjs|cjs|json|css|html|ya?ml)$'
TYPECHECK_EXTENSIONS_REGEX='\.(ts|tsx)$'
LINT_EXTENSIONS_REGEX='\.(ts|tsx|js|mjs|cjs)$'
# Dot-prefixed files/folders are local editor/agent config, not project code
DOTPATH_REGEX='(^|/)\.[^./]'

show_help() {
    cat << EOF
lfc.sh - Lint, Format, and Check

DESCRIPTION:
    Formats files with oxfmt (in place), lints with oxlint, and type checks with tsc.
    Oxlint warnings are reported but do not fail the check.

    tsc always checks the whole project (per tsconfig.json), but only errors
    in the target files are reported.

USAGE:
    ./lfc.sh [OPTIONS] [path1] [path2] [path3] ...

OPTIONS:
    -h, --help          Show this help message and exit
    -t, --targets       Show which files would be checked (without running checks)
    -s, --staged        Check staged files instead of unstaged files
    -a, --all           Check all tracked files in the repository
    -n, --name-only     Only show file names with issues (suppress detailed output)

BEHAVIOR:
    - If no paths are provided, automatically determines files to check based on flags
    - Default (no flags): Checks unstaged modified and untracked files
    - With --staged: Checks staged files
    - With --all: Checks all tracked files in the repository
    - If paths are provided: each path may be a file or a directory. Directories are
      expanded to all matching (non-gitignored) files within them. Only those files are checked.
    - Paths with a dot-prefixed segment (e.g. .claude/, .mcp.json) are always skipped
    - File types: oxfmt formats .ts/.tsx/.js/.mjs/.cjs/.json/.css/.html/.yaml/.yml;
      oxlint checks JS/TS files; tsc errors are reported for .ts/.tsx

EXAMPLES:
    ./lfc.sh                           # Check unstaged files
    ./lfc.sh --staged                  # Check staged files
    ./lfc.sh --all                     # Check all tracked files
    ./lfc.sh --targets                 # Show which unstaged files would be checked
    ./lfc.sh packages/simulation       # Check all files under packages/simulation/
    ./lfc.sh --name-only               # Show only file names with issues

EXIT CODES:
    0 - All checks passed
    1 - Issues found or error occurred
EOF
    exit 0
}

CHECK_STAGED=0
CHECK_ALL=0
NAME_ONLY=0
SHOW_TARGETS=0
FILES_WITH_ISSUES=()

ARGS=()
for arg in "$@"; do
    case "$arg" in
        --help|-h) show_help ;;
        --targets|-t) SHOW_TARGETS=1 ;;
        --staged|-s) CHECK_STAGED=1 ;;
        --all|-a) CHECK_ALL=1 ;;
        --name-only|-n) NAME_ONLY=1 ;;
        -*)
            echo "Error: Unknown flag '$arg'"
            echo "Use --help or -h for usage information"
            exit 1
            ;;
        *) ARGS+=("$arg") ;;
    esac
done

# Resolve user-supplied paths before moving to the repo root, so they work from any cwd
ABS_ARGS=()
for path in "${ARGS[@]}"; do
    if [ ! -e "$path" ]; then
        echo "Error: Path '$path' does not exist"
        exit 1
    fi
    ABS_ARGS+=("$(realpath "$path")")
done

cd "$LFC_ROOT" || exit 1

if [ ! -x "$OXFMT" ] || [ ! -x "$OXLINT" ] || [ ! -x "$TSC" ]; then
    echo "Error: oxfmt/oxlint/tsc not found in node_modules. Run 'npm install' first."
    exit 1
fi

if [ ${#ABS_ARGS[@]} -eq 0 ]; then
    if [ $CHECK_ALL -eq 1 ]; then
        files=$(git ls-files)
        source_desc="tracked"
    elif [ $CHECK_STAGED -eq 1 ]; then
        files=$(git diff --cached --name-only --diff-filter=d)
        source_desc="staged"
    else
        files=$(printf '%s\n%s\n' "$(git diff --name-only --diff-filter=d)" "$(git ls-files --others --exclude-standard)" | sort -u)
        source_desc="unstaged"
    fi
else
    files=$(
        for abs_path in "${ABS_ARGS[@]}"; do
            rel_path=$(realpath --relative-to="$LFC_ROOT" "$abs_path")
            if [ -d "$abs_path" ]; then
                git ls-files --cached --others --exclude-standard -- "$rel_path"
            else
                echo "$rel_path"
            fi
        done | sort -u
    )
    source_desc="matching"
fi

TARGETS=()
while IFS= read -r file; do
    [ -n "$file" ] && [ -f "$file" ] && TARGETS+=("$file")
done < <(echo "$files" | grep -E "$FORMAT_EXTENSIONS_REGEX" | grep -vE "$DOTPATH_REGEX")

if [ ${#TARGETS[@]} -eq 0 ]; then
    echo "No $source_desc files to check."
    exit 0
fi

if [ $SHOW_TARGETS -eq 1 ]; then
    echo "Target files:"
    printf '  %s\n' "${TARGETS[@]}"
    exit 0
fi

if [ $NAME_ONLY -eq 0 ]; then
    echo "Checking: ${TARGETS[*]}"
    echo ""
fi

add_issue_file() {
    local file="$1"
    [[ " ${FILES_WITH_ISSUES[*]} " =~ " ${file} " ]] || FILES_WITH_ISSUES+=("$file")
}

run_oxfmt() {
    local output exit_code
    output=$("$OXFMT" --write --no-error-on-unmatched-pattern "${TARGETS[@]}" 2>&1)
    exit_code=$?

    if [ $NAME_ONLY -eq 0 ] && [ -n "$output" ]; then
        echo "oxfmt:"
        echo "$output" | sed 's/^/  /'
        echo ""
    fi
    if [ $exit_code -ne 0 ]; then
        local file found_file=0
        for file in "${TARGETS[@]}"; do
            if [[ "$output" == *"[$file:"* ]]; then
                add_issue_file "$file"
                found_file=1
            fi
        done
        [ $found_file -eq 0 ] && add_issue_file "oxfmt"
    fi
}

run_oxlint() {
    local lint_targets=() file output exit_code
    for file in "${TARGETS[@]}"; do
        [[ "$file" =~ $LINT_EXTENSIONS_REGEX ]] && lint_targets+=("$file")
    done
    [ ${#lint_targets[@]} -eq 0 ] && return

    output=$("$OXLINT" --format unix --no-error-on-unmatched-pattern "${lint_targets[@]}" 2>&1)
    exit_code=$?
    if [ $NAME_ONLY -eq 0 ] && [ -n "$output" ]; then
        echo "oxlint:"
        echo "$output" | sed 's/^/  /'
        echo ""
    fi
    if [ $exit_code -ne 0 ]; then
        local error_files
        error_files=$(printf '%s\n' "$output" | sed -nE 's/^(.+):[0-9]+:[0-9]+: .*\[Error\/.*/\1/p' | sort -u)
        while IFS= read -r file; do
            [ -n "$file" ] && add_issue_file "$file"
        done <<< "$error_files"
        [ -z "$error_files" ] && add_issue_file "oxlint"
    fi
}

# Prints the tsc diagnostics (including indented continuation lines) whose file is one of the targets
filter_tsc_output_to_targets() {
    local targets_file="$1"
    awk -v targets_file="$targets_file" '
        BEGIN { while ((getline line < targets_file) > 0) targets[line] = 1 }
        /^[^ \t].*\([0-9]+,[0-9]+\): / {
            file = $0
            sub(/\([0-9]+,[0-9]+\): .*/, "", file)
            keep = (file in targets)
        }
        /^[^ \t]/ && !/\([0-9]+,[0-9]+\): / { keep = 0 }
        keep { print }
    '
}

run_tsc() {
    local ts_targets
    ts_targets=$(printf '%s\n' "${TARGETS[@]}" | grep -E "$TYPECHECK_EXTENSIONS_REGEX" || true)
    [ -z "$ts_targets" ] && return

    local targets_file="$(mktemp)"
    echo "$ts_targets" > "$targets_file"

    local tsc_output target_errors tsc_exit_code
    tsc_output=$("$TSC" --noEmit --pretty false 2>&1)
    tsc_exit_code=$?
    target_errors=$(echo "$tsc_output" | filter_tsc_output_to_targets "$targets_file")
    rm -f "$targets_file"

    if [ $tsc_exit_code -ne 0 ] && [ -z "$target_errors" ] && ! echo "$tsc_output" | grep -qE '^[^[:space:]].*\([0-9]+,[0-9]+\): '; then
        [ $NAME_ONLY -eq 0 ] && printf 'tsc:\n  %s\n\n' "$tsc_output"
        add_issue_file "tsc"
        return
    fi
    [ -z "$target_errors" ] && return

    if [ $NAME_ONLY -eq 0 ]; then
        echo "tsc:"
        echo "$target_errors" | sed 's/^/  /'
        echo ""
    fi
    local error_file
    while IFS= read -r error_file; do
        add_issue_file "$error_file"
    done < <(echo "$target_errors" | sed -nE 's/^([^ \t].*)\([0-9]+,[0-9]+\): .*/\1/p' | sort -u)
}

run_oxfmt
run_oxlint
run_tsc

if [ ${#FILES_WITH_ISSUES[@]} -eq 0 ]; then
    echo "✓ All checks passed"
    exit 0
else
    echo "Issues found with ${FILES_WITH_ISSUES[*]}"
    exit 1
fi
