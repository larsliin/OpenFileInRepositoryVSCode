# Open File in Repository

A **Visual Studio Code** extension (not the Visual Studio IDE). Right-click a
file in the Explorer or an open editor tab to find a separated group:

- **Open Current Branch in Repository** opens the checked-out branch in the repository.
- **Open Current Branch File in Repository** opens that file on the checked-out branch.
- **Compare Branches in Repository** opens the website's
  repository-wide base-to-current-branch comparison, without a file anchor.
  Every invocation asks you to choose or type the base branch. A list below the
  input suggests `main` and `develop` (configurable, see below); type any other
  branch name (without `origin/`) to use it. Confirm to open the comparison; Escape
  cancels without opening a browser. Empty values and the current branch are rejected.
- **Compare File Locally** opens a VS Code diff for the selected file:
  the prompted branch's committed version on the left, your current working file
  on the right, including saved and unsaved local edits. Enter a local branch name
  or a locally available remote-tracking branch such as `origin/develop`.
  No remote or network access is required. Missing branches/files and binary files
  produce errors; renamed files are not matched automatically. Escape cancels.
- **Create Pull Request** opens GitHub's pull request creation page for the
  current branch. Choose or type the target (base) branch using the same picker
  as the comparison commands. Escape cancels. Review and submit the pull request
  on GitHub; the command does not create it automatically. GitHub and GitHub
  Enterprise (with the `github` provider override) are supported; other providers
  show an error.

Commands also work from the Command Palette using the active saved file.
The selected file determines the repository, including nested repositories,
submodules, worktrees and multi-root workspaces. Git operations are read-only;
the extension never fetches, pushes, changes branches or modifies files.

## Providers and configuration

GitHub, GitLab, Bitbucket Cloud and Azure DevOps are detected from their public
hostnames. HTTPS, HTTP and SSH remotes (including `git@host:owner/repo.git`) are
converted to credential-free HTTPS browser links.

Settings are resource-scoped, so workspace/folder overrides can differ:

- `openFileInRepository.remote`: optional remote override. Otherwise the branch's
  upstream remote wins, then `origin`, then the sole remote; ambiguous choices prompt.
- `openFileInRepository.suggestedBranches`: branches listed below the input in the
  comparison prompt. Defaults to `["main", "develop"]`; the current branch is hidden.
  You can always type a different branch.
- `openFileInRepository.baseBranch`: optional extra suggestion in the prompt,
  without remote prefix. Compare always prompts, even when this setting is configured.
  The chosen value is not saved automatically.
  No branch-origin detection or remote-default fallback is performed.
- `openFileInRepository.provider`: `auto`, `github`, `gitlab`, `bitbucket`, or
  `azure`. Use an explicit provider for compatible self-hosted installations.
- `openFileInRepository.urlTemplates`: provider-agnostic overrides for
  `repository`, `file`, and `compare`. The `repository` template controls the
  current-branch action; existing overrides remain unchanged. Unknown hosts require
  a provider override or a template for the requested action.

For example, a different Git web frontend:

```json
{
  "openFileInRepository.urlTemplates": {
    "repository": "{repository}/src/branch/{branch}",
    "file": "{repository}/src/branch/{branch}/{path}",
    "compare": "{repository}/compare/{base}...{branch}"
  }
}
```

Templates must produce HTTPS URLs without credentials. References are encoded as
single values; `{path}` encodes each file-path segment, preserving `/` separators.
`{repository}` is the normalized HTTPS remote URL.

Git must be installed (the VS Code `git.path` setting is respected). Only saved,
local filesystem files in trusted workspaces are supported. All commands require
a checked-out branch. Online file and comparison commands reject untracked files;
opening the branch itself or creating a pull request does not require the selected
file to be tracked.
Commit **and push** local files/branches first:
browser pages show remote content, not uncommitted edits. The extension does not
check remote existence or infer pull-request target branches. GitHub's
three-dot comparison shows changes since the merge base.
GitHub's "There isn't anything to compare" can also mean that the head
or base reference does not exist on the selected remote: push the feature branch
and check that the selected remote contains the base branch.

## Development

The extension icon is `media/icon.png` (256 x 256), with editable vector artwork
in `media/icon.svg`. It appears in the extension header and extension list;
the README does not duplicate it.

The npm/script workflow follows the local AppConfigVSCode project:

```powershell
npm ci
npm run build
npm run lint
npm test
npm run test:extension
npm run package
```

`build` cleans and compiles TypeScript into `out`; `test` builds and runs Node unit
tests. `test:extension` builds and runs an isolated VS Code Extension Development
Host smoke test; it downloads VS Code unless `VSCODE_EXECUTABLE` points to an
existing executable. Press F5 to debug and manually inspect both context menus.
`package` runs lint/tests through `vscode:prepublish` and creates
`dist/open-file-in-repository-1.0.11.vsix`. Install it with **Extensions: Install
from VSIX…**, then reload the window if VS Code requests it so the menu and running
commands use the same version. No script publishes to the Marketplace.
