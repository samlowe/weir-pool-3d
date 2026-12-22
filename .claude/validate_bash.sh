#!/bin/bash
# Validate Bash commands before execution

# Print one ls operand per line; use '.' when listing the current directory.
# Tokens that look like shell redirections (e.g. 2>/dev/null, >&2) are skipped
# unless they appear after 'ls --' (operands only).
_collect_ls_operands_from_args() {
    local args="$1"
    local -a toks
    read -ra toks <<< "$args"
    local endopts=false
    local seen_op=false
    local -a ops=()
    local tok
    # EREs in variables so '>' is not parsed as shell redirection inside [[ =~ ... ]]
    local re_fd_out='^[[:digit:]]*>'
    local re_fd_in='^[[:digit:]]*<'
    local re_amp='^&>'

    for tok in "${toks[@]}"; do
        if $endopts; then
            ops+=("$tok")
            continue
        fi
        if [[ "$tok" =~ $re_fd_out ]] || [[ "$tok" =~ $re_fd_in ]] || [[ "$tok" =~ $re_amp ]]; then
            continue
        fi
        if [[ "$tok" == "--" ]]; then
            endopts=true
            continue
        fi
        if ! $seen_op; then
            if [[ "$tok" == -* ]]; then
                continue
            fi
            seen_op=true
        elif [[ "$tok" == -* ]] && { [[ "$tok" == -[[:alnum:]]+ ]] || [[ "$tok" == --* ]]; }; then
            continue
        fi
        ops+=("$tok")
    done

    if [ ${#ops[@]} -eq 0 ]; then
        printf '%s\n' '.'
    else
        printf '%s\n' "${ops[@]}"
    fi
}

# Print the path an operand refers to (expanding ~ and ~/), resolving relative operands against base_dir.
_resolve_operand_path() {
    local operand="$1"
    local base_dir="$2"

    if [[ "$operand" == "~" ]]; then
        operand="$HOME"
    elif [[ "$operand" == '~/'* ]]; then
        operand="${HOME}/${operand:2}"
    fi
    if [ "${operand#/}" != "$operand" ]; then
        printf '%s\n' "$operand"
    else
        printf '%s\n' "${base_dir%/}/$operand"
    fi
}

# Return 0 if operand resolves to a path under PROJECT_ROOT; else print to stderr and return 2.
# Glob operands (e.g. subdir/*/) are expanded; each match must be under PROJECT_ROOT. As in bash,
# a glob with no matches falls back to the literal path (e.g. an existing app/[id]/ folder).
_validate_ls_operand_under_project_root() {
    local operand="$1"
    local current_dir="$2"
    local project_root="$3"
    local project_root_norm="$4"
    local rel_display target_path target_norm

    local -a target_paths=()

    target_path=$(_resolve_operand_path "$operand" "$current_dir")
    rel_display=$(realpath --relative-to="$project_root" "$current_dir" 2>/dev/null || echo "$current_dir")
    if [ "$current_dir" = "$project_root" ]; then
        rel_display="."
    fi

    if [[ "$target_path" == *[\*\?\[]* ]]; then
        mapfile -t target_paths < <(compgen -G "$target_path")
    fi
    if [ ${#target_paths[@]} -eq 0 ] && [ -e "$target_path" ]; then
        target_paths=("$target_path")
    fi
    if [ ${#target_paths[@]} -eq 0 ]; then
        echo "ls target does not exist: $operand (you are in: $rel_display relative to project root)" >&2
        return 2
    fi

    for target_path in "${target_paths[@]}"; do
        target_norm=$(realpath "$target_path")
        if [ "$target_norm" != "$project_root_norm" ] && [ "${target_norm#$project_root_norm/}" = "$target_norm" ]; then
            echo "ls outside the project tree is not allowed: $target_norm (you are in: $rel_display relative to project root)" >&2
            return 2
        fi
    done
    return 0
}

# Relative path from project root for error messages; prints "." at project root.
_rel_display_under_project() {
    local project_root="$1"
    local current_dir="$2"
    local rel_display

    rel_display=$(realpath --relative-to="$project_root" "$current_dir" 2>/dev/null || echo "$current_dir")
    if [ "$current_dir" = "$project_root" ]; then
        rel_display="."
    fi
    echo "$rel_display"
}

# Return 0 when target_norm is project root or a path under it.
_is_under_project_root() {
    local target_norm="$1"
    local project_root_norm="$2"

    [ "$target_norm" = "$project_root_norm" ] || [ "${target_norm#$project_root_norm/}" != "$target_norm" ]
}

# Strip quotes, comments, and trailing redirections from a cd operand.
_normalize_cd_operand() {
    local raw="$1"

    echo "$raw" | sed -E 's/[[:space:]]*#.*$//' | sed -E 's/[[:space:]]*(2>|>|>>|&>).*$//' | sed -E "s/^['\"]|['\"]$//g" | xargs
}

# Split a command on &&, ||, ;, and |.
_split_command_segments() {
    local cmd="$1"

    echo "$cmd" | sed -E 's/[[:space:]]*(&&|\|\||;|\|)[[:space:]]*/\n/g'
}

# Split a command like _split_command_segments, prefixing each segment with the operator that preceded it
# (empty for the first segment) followed by a \x1f delimiter.
_split_command_segments_with_operators() {
    local cmd="$1"
    local delim=$'\x1f'

    echo "$cmd" | sed -E "s/^/${delim}/; s/[[:space:]]*(&&|\|\||;|\|)[[:space:]]*/\n\1${delim}/g"
}

# Trim leading and trailing whitespace.
_trim_segment() {
    local segment="$1"

    segment="${segment#"${segment%%[![:space:]]*}"}"
    segment="${segment%"${segment##*[![:space:]]}"}"
    echo "$segment"
}

# Return 0 when segment is cd <path>; print the normalized operand on stdout.
_parse_cd_segment_operand() {
    local segment="$1"
    local trimmed operand

    trimmed=$(_trim_segment "$segment")
    if [[ "$trimmed" =~ ^cd[[:space:]]*(.+)$ ]]; then
        operand=$(_normalize_cd_operand "${BASH_REMATCH[1]}")
        if [ -n "$operand" ]; then
            echo "$operand"
            return 0
        fi
    fi
    return 1
}

# Return 0 when a short-option token includes ripgrep's replace flag (-r).
_rg_short_flag_has_replace() {
    local flag="${1#-}"

    [[ "$flag" == *r* ]]
}

# Return 0 when a command segment invokes rg with -r/--replace.
_segment_rg_uses_replace_flag() {
    local segment="$1"
    local trimmed in_rg=false after_dd=false tok
    local -a toks

    trimmed=$(_trim_segment "$segment")
    read -ra toks <<< "$trimmed"
    for tok in "${toks[@]}"; do
        if [[ "$tok" =~ ^RG_REPLACE= ]]; then
            continue
        fi
        if $after_dd; then
            return 1
        fi
        if ! $in_rg; then
            if [[ "$tok" == "rg" ]] || [[ "$tok" == */rg ]]; then
                in_rg=true
            fi
            continue
        fi
        if [[ "$tok" == "--" ]]; then
            after_dd=true
            continue
        fi
        if [[ "$tok" == --replace ]] || [[ "$tok" == --replace=* ]]; then
            return 0
        fi
        if [[ "$tok" == -* ]] && [[ "$tok" != --* ]]; then
            if _rg_short_flag_has_replace "$tok"; then
                return 0
            fi
        fi
    done
    return 1
}

# Block rg -r/--replace unless RG_REPLACE is set (inline or in the environment).
_validate_rg_replace_flag() {
    local cmd="$1"
    local segment trimmed

    if [ -n "${RG_REPLACE:-}" ]; then
        return 0
    fi

    while IFS= read -r segment; do
        [ -n "$segment" ] || continue
        trimmed=$(_trim_segment "$segment")
        if [[ "$trimmed" =~ (^|[[:space:]])RG_REPLACE= ]]; then
            continue
        fi
        if _segment_rg_uses_replace_flag "$trimmed"; then
            echo "with rg the -r flag means replace, not recursive. rg (unlike grep) recurses by default. Do not use rg -r for searches. If you really want the replace flag use \`RG_REPLACE=1 rg -r ...\`" >&2
            return 2
        fi
    done < <(_split_command_segments "$cmd")

    return 0
}

# Join non-cd command segments so Check 10 can still block ../ in other commands.
_cmd_remaining_after_removing_cd_segments() {
    local cmd="$1"
    local -a remaining=()
    local segment operand

    while IFS= read -r segment; do
        [ -n "$segment" ] || continue
        if _parse_cd_segment_operand "$segment" >/dev/null; then
            continue
        fi
        remaining+=("$(_trim_segment "$segment")")
    done < <(_split_command_segments "$cmd")

    if [ ${#remaining[@]} -eq 0 ]; then
        echo ""
    else
        local IFS=' '
        echo "${remaining[*]}"
    fi
}

# Validate every cd segment in a command chain; simulate cwd across segments.
_validate_cd_in_command() {
    local cmd="$1"
    local script_dir project_root project_root_norm simulated_cwd segment operand
    local target_path target_norm rel_display

    script_dir=$(dirname "$(readlink -f "$0")")
    project_root=$(dirname "$script_dir")
    project_root_norm=$(realpath "$project_root")
    simulated_cwd=$(realpath "$PWD")

    while IFS= read -r segment; do
        [ -n "$segment" ] || continue
        if ! operand=$(_parse_cd_segment_operand "$segment"); then
            continue
        fi

        target_path=$(_resolve_operand_path "$operand" "$simulated_cwd")

        rel_display=$(_rel_display_under_project "$project_root" "$simulated_cwd")

        if [ "$simulated_cwd" = "$project_root_norm" ] && [[ "$operand" =~ ^\.\.(/|$) ]]; then
            echo "cd .. is not allowed - you are in the project root" >&2
            return 2
        fi

        if [ ! -d "$target_path" ]; then
            echo "cd failed - folder does not exist: $operand (you are in: $rel_display relative to project root)" >&2
            return 2
        fi

        target_norm=$(realpath "$target_path")
        if [ "$target_norm" = "$simulated_cwd" ]; then
            echo "no need to cd (you are in that folder already)" >&2
            return 2
        fi
        if ! _is_under_project_root "$target_norm" "$project_root_norm"; then
            echo "cd outside the project tree is not allowed (you are in: $rel_display relative to project root)" >&2
            return 2
        fi

        simulated_cwd="$target_norm"
    done < <(_split_command_segments "$cmd")

    return 0
}

# Return 0 when a segment mentions ls anywhere other than as a git ls-* subcommand.
_segment_mentions_ls() {
    local segment="$1"

    echo "$segment" | sed -E 's/\bgit[[:space:]]+ls(-[[:alnum:]-]+)?\b//g' | grep -q '\bls\b'
}

# Return 0 when a (non plain cd) segment may change directory in a way the cd simulation cannot follow,
# e.g. pushd/popd, a bare cd, or a cd inside a group or subshell.
_segment_changes_dir_untrackably() {
    local segment="$1"

    echo "$segment" | grep -qE '\b(cd|pushd|popd)\b'
}

# Validate every ls in a command chain: each must start the command or follow ;, && or || (never a pipe,
# xargs or substitution) and list only paths under the project root. The working directory is simulated
# across plain cd segments (already validated by Check 4).
_validate_ls_in_command() {
    local cmd="$1"
    local script_dir project_root project_root_norm simulated_cwd rel_display
    local operator segment cd_operand operand
    local cwd_is_tracked=true

    script_dir=$(dirname "$(readlink -f "$0")")
    project_root=$(dirname "$script_dir")
    project_root_norm=$(realpath "$project_root")
    simulated_cwd=$(realpath "$PWD")

    while IFS=$'\x1f' read -r operator segment; do
        segment=$(_trim_segment "$segment")
        [ -n "$segment" ] || continue
        if cd_operand=$(_parse_cd_segment_operand "$segment"); then
            simulated_cwd=$(realpath "$(_resolve_operand_path "$cd_operand" "$simulated_cwd")")
        elif [[ "$segment" =~ ^ls([[:space:]]|$) ]] && [ "$operator" != "|" ]; then
            if ! $cwd_is_tracked; then
                echo "ls is not allowed after pushd/popd or a bare or grouped cd (the folder it would list cannot be checked)" >&2
                return 2
            fi
            while IFS= read -r operand; do
                [ -n "$operand" ] || continue
                if ! _validate_ls_operand_under_project_root "$operand" "$simulated_cwd" "$project_root" "$project_root_norm"; then
                    return 2
                fi
            done < <(_collect_ls_operands_from_args "${segment#ls}")
        elif _segment_mentions_ls "$segment"; then
            rel_display=$(_rel_display_under_project "$project_root" "$(realpath "$PWD")")
            echo "ls is only allowed at the start of a command or after ;, && or || (not piped, via xargs or in a substitution), or use git ls-*. You are in: $rel_display relative to project root" >&2
            return 2
        elif _segment_changes_dir_untrackably "$segment"; then
            cwd_is_tracked=false
        fi
    done < <(_split_command_segments_with_operators "$cmd")
    return 0
}

# Print each .env* path-like token referenced in a command (one per line).
_list_env_file_tokens() {
    local cmd="$1"
    local env_token_re="(^|[^[:alnum:]_])\\.env[^[:space:]\"'\`;|&<>(){}]*"

    echo "$cmd" | grep -oE "$env_token_re" | sed -E 's/^[^.]//'
}

# Block any reference to a .env* file unless it ends in .example (real ones hold secrets).
_validate_no_env_file_access() {
    local cmd="$1"
    local token

    while IFS= read -r token; do
        [ -n "$token" ] || continue
        if [[ "$token" != *.example ]]; then
            echo "accessing .env* files is not allowed (they hold real secrets): $token. Only *.example env files may be used - ask the user for anything else" >&2
            return 2
        fi
    done < <(_list_env_file_tokens "$cmd")
    return 0
}

# Strip wrapping quotes, subshell/substitution brackets and backticks from a token.
_strip_token_wrappers() {
    local tok="$1"

    tok="${tok#\$(}"
    tok="${tok#(}"
    tok="${tok#[\`\"\']}"
    tok="${tok%)}"
    tok="${tok%[\`\"\']}"
    echo "$tok"
}

# Return 0 when git stash args are read-only (stash list / stash show).
_git_stash_args_are_read_only() {
    local action

    action=$(_strip_token_wrappers "${1:-}")
    [[ "$action" == "list" || "$action" == "show" ]]
}

# Return 0 when git clean args include a dry-run flag (-n, or a short-flag cluster containing n, or --dry-run).
_git_clean_args_are_dry_run() {
    local arg

    for arg in "$@"; do
        if [[ "$arg" == "--dry-run" ]] || { [[ "$arg" == -[!-]* ]] && [[ "$arg" == *n* ]]; }; then
            return 0
        fi
    done
    return 1
}

# Return 0 when a git subcommand (given its args) writes to the repo or discards work.
_git_subcommand_is_blocked() {
    local subcommand="$1"
    shift

    case "$subcommand" in
        add | checkout | commit | merge | push | rebase | reset | restore) return 0 ;;
        stash) ! _git_stash_args_are_read_only "$@" ;;
        clean) ! _git_clean_args_are_dry_run "$@" ;;
        *) return 1 ;;
    esac
}

# Return 0 when git push args can overwrite or delete remote refs: force (--force*, -f, +refspec),
# deletion (--delete, -d, :refspec, --prune) or mirroring (--mirror).
_git_push_args_are_destructive() {
    local arg

    for arg in "$@"; do
        arg=$(_strip_token_wrappers "$arg")
        case "$arg" in
            --force* | --delete | --prune | --mirror | +* | :*) return 0 ;;
            -[!-]*[fd]* | -[fd]*) return 0 ;;
        esac
    done
    return 1
}

# Print each git invocation in a command segment, one per line: the subcommand followed by its args.
# Git's own options before the subcommand (e.g. git -C dir, git -c k=v, git --no-pager) are skipped.
_segment_git_invocations() {
    local segment="$1"
    local global_options_with_value=" -C -c --git-dir --work-tree --namespace --config-env "
    local -a toks
    local i tok subcommand

    read -ra toks <<< "$segment"
    for ((i = 0; i < ${#toks[@]}; i++)); do
        tok=$(_strip_token_wrappers "${toks[i]}")
        [[ "$tok" == "git" || "$tok" == */git ]] || continue

        subcommand=""
        for ((i = i + 1; i < ${#toks[@]}; i++)); do
            tok="${toks[i]}"
            if [[ "$global_options_with_value" == *" $tok "* ]]; then
                ((i++))
            elif [[ "$tok" != -* ]]; then
                subcommand=$(_strip_token_wrappers "$tok")
                break
            fi
        done

        if [ -n "$subcommand" ]; then
            echo "$subcommand ${toks[*]:i+1}"
        fi
    done
}

# Block destructive git pushes (force/delete/mirror/prune) always, and (outside remote Claude Code sessions) git commands that write to the repo or discard work.
_validate_git_commands() {
    local cmd="$1"
    local segment subcommand args_line
    local -a args

    while IFS= read -r segment; do
        [ -n "$segment" ] || continue
        while read -r subcommand args_line; do
            read -ra args <<< "$args_line"
            if [ "$subcommand" = "push" ] && _git_push_args_are_destructive "${args[@]}"; then
                echo "git force/delete/mirror/prune pushes are never allowed (including --force-with-lease, +refspecs and :refspecs) - ask the user to do it" >&2
                return 2
            fi
            if [ -z "${CLAUDE_CODE_REMOTE:-}" ] && _git_subcommand_is_blocked "$subcommand" "${args[@]}"; then
                echo "git $subcommand is not allowed (git commands that write to the repo or discard work are blocked - ask the user)" >&2
                return 2
            fi
        done < <(_segment_git_invocations "$segment")
    done < <(_split_command_segments "$cmd")
    return 0
}

read -r cmd
cmd_with_all_lines=$(printf '%s\n%s' "$cmd" "$(cat)")

# Check 2: Check to not use run commands using bash
if echo "$cmd" | grep -qE "^\s*bash\s+[a-zA-Z0-9_-]+\.sh"; then
    echo "Run the script without the bash prefix" >&2
    exit 2
fi


# Check 3: Prevent grep usage (use ripgrep instead)
if echo "$cmd" | grep -q "^grep "; then
    echo "use ripgrep (rg) instead of grep (but no rg -r for searching - see AGENTS.md)" >&2
    exit 2
fi

# Check 3b: Block rg -r/--replace unless RG_REPLACE is set (agents confuse it with grep -r).
if echo "$cmd" | grep -qE '\brg\b'; then
    if ! _validate_rg_replace_flag "$cmd"; then
        exit 2
    fi
fi

# Check 4: Validate cd segments (including chains and .. paths) stay within the project tree.
if echo "$cmd" | grep -qE '\bcd\b'; then
    if ! _validate_cd_in_command "$cmd"; then
        exit 2
    fi
fi

# Check 5: Prevent access to .env* files other than *.example ones (checks every line of the command).
if echo "$cmd_with_all_lines" | grep -q '\.env'; then
    if ! _validate_no_env_file_access "$cmd_with_all_lines"; then
        exit 2
    fi
fi

# Check 6: ls — allowed at the start of the command or after ;, && or || when its operands resolve under the project root
# (following any cd earlier in the chain); blocked when piped, via xargs or in a substitution. git ls-* is always allowed.
if echo "$cmd" | grep -q "\bls\b"; then
    if ! _validate_ls_in_command "$cmd"; then
        exit 2
    fi
fi

# Check 8: Prevent absolute home directory paths
if echo "$cmd" | grep -qE "/home/[A-Za-z]+/"; then
    echo "use relative paths" >&2
    exit 2
fi

# Check 9: Prevent pwd command
if echo "$cmd" | grep -qE "^\s*pwd\s*$|^\s*pwd\s+"; then
    # Get project root (parent of .claude directory where this script is located)
    SCRIPT_DIR=$(dirname "$(readlink -f "$0")")
    PROJECT_ROOT=$(dirname "$SCRIPT_DIR")
    
    # Get current directory and calculate relative path
    CURRENT_DIR="$PWD"
    RELATIVE_PATH=$(realpath --relative-to="$PROJECT_ROOT" "$CURRENT_DIR" 2>/dev/null || echo "$CURRENT_DIR")
    
    # If we're at the project root, show "."
    if [ "$CURRENT_DIR" = "$PROJECT_ROOT" ]; then
        RELATIVE_PATH="."
    fi
    
    echo "pwd command is not allowed. Use relative paths - you are in: $RELATIVE_PATH (relative to project root)" >&2
    exit 2
fi

# Check 10: Prevent ../ in non-cd command segments (cd ../ paths are validated in Check 4).
if echo "$cmd" | grep -q '\.\./'; then
    remaining=$(_cmd_remaining_after_removing_cd_segments "$cmd")
    if echo "$remaining" | grep -q '\.\./'; then
        SCRIPT_DIR=$(dirname "$(readlink -f "$0")")
        PROJECT_ROOT=$(dirname "$SCRIPT_DIR")
        CURRENT_DIR="$PWD"
        RELATIVE_PATH=$(_rel_display_under_project "$PROJECT_ROOT" "$CURRENT_DIR")
        echo "cd to the correct folder first - you are in: $RELATIVE_PATH (relative to project root)" >&2
        exit 2
    fi
fi

# Check 11: Prevent destructive git pushes (force/delete/mirror/prune) always, and git commands that write to the repo or discard work
# (the latter are allowed in remote Claude Code sessions)
if echo "$cmd_with_all_lines" | grep -qE '\bgit\b'; then
    if ! _validate_git_commands "$cmd_with_all_lines"; then
        exit 2
    fi
fi

exit 0
