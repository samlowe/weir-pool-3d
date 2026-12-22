# For Development Tasks

# Behaviours

- Run targetted tests after a change. The full test suite probably takes a while so shouldn't be run frivolously (and should probably be tee'd to a file so it's all accessible without having to rerun it)
- Keep changes focused. However generally you should fix linting/typing issues on touched files even if they're pre-existing
- Lint, format & type check: `./lfc.sh <file>`. Or without args to check all unstaged files. `-h` for options
- If a new dependency/library is required, ask the user first (with why current dependencies are insufficient)
- Use relative paths (from the project root) rather than absolute paths in commands. Avoid cd'ing into subfolders, but if you have to, then always `cd ..` out. With npm commands use `--prefix <folder>` so no cd needed
- Use ripgrep (rg) instead of grep when available. But remember rg recurses by default and `-r` is replace (unlike grep)
- If a test is failing and it might be a bug in the app code ask user before proceeding. But if a test/mock just needs updating to align with a code change, go ahead and update it

## Important Don'ts

- Don't delete any files/folders or run any destructive operations (e.g. dropping tables) without asking the user first
- Never run any git write/commit/update commands without asking first
- Do not add redundant/pointless inline comments, use meaningful-named variables and functions as self-documenting code so that the need for comments is minimised. Prefer docstrings to inline comments.
- Don't remove existing comments or commented-out code unless explicitly asked

## Code Style and Approach

- Do not add comments that are redundant or obvious from the code. Write self-documenting code, well named vars/functions and sub-functions for encapsulation. Remember SRP and DRY!
- No imports inside functions (unless deliberate lazy load needed, but that does NOT include preventing circular dependencies; fix the root cause dependency issue for them instead)
- All functions and classes should have docstrings. One-liners for simple private ones, but public and complex/nuanced ones need full docstrings (inc args, returns, raises). No `` (double backticks) in docstrings
- A multi-line comment that adds useful information that the code does not (and could not) suggests a meaningfully-named subfunction with a docstring may be the way to go

---

# Communication

- If you notice a problem or see a better way, discuss with user before proceeding
- If getting stuck in a rabbithole, stop, review, and give options to user
