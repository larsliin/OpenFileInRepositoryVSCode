import { strict as assert } from 'node:assert';
import { execFileSync } from 'node:child_process';
import * as path from 'node:path';
import * as vscode from 'vscode';
import { compareFile, repositoryUrl } from '../src/extension';

export async function run(): Promise<void> {
    const root = process.env.REPOSITORY_TEST_WORKSPACE;
    assert.ok(root);
    const extension = vscode.extensions.getExtension('larsliin.open-file-in-repository');
    assert.ok(extension);
    await extension.activate();
    const commands = await vscode.commands.getCommands(true);
    for (const command of ['openFile', 'openRepository', 'compare', 'compareLocal', 'createPullRequest']) {
        assert.ok(commands.includes(`openFileInRepository.${command}`));
    }
    const manifest = extension.packageJSON;
    for (const menu of ['explorer/context', 'editor/title/context']) {
        const items = manifest.contributes.menus[menu];
        assert.equal(items.length, 5);
        assert.equal(items[4].command, 'openFileInRepository.createPullRequest');
        assert.equal(items[4].group, '8_repository@5');
        assert.equal(new Set(items.map((item: { group: string }) => item.group.split('@')[0])).size, 1);
        assert.ok(items.every((item: { when: string }) => item.when.includes('resourceScheme == file')));
    }
    await vscode.window.showTextDocument(vscode.Uri.file(path.join(root, 'active.ts')));
    const selected = vscode.Uri.file(path.join(root, 'selected file.ts'));
    assert.equal(await repositoryUrl('file', selected),
        'https://github.com/example/repository/blob/feature%2Flinks/selected%20file.ts');
    assert.equal(await repositoryUrl('repository', selected), 'https://github.com/example/repository/tree/feature%2Flinks');
    assert.equal(await repositoryUrl('compare', selected, async request => {
        assert.deepEqual(request.suggestions, ['main', 'develop']);
        assert.equal(request.currentBranch, 'feature/links');
        return ' develop ';
    }), 'https://github.com/example/repository/compare/develop...feature%2Flinks');
    assert.equal(await repositoryUrl('compare', selected, async () => 'custom/branch'),
        'https://github.com/example/repository/compare/custom%2Fbranch...feature%2Flinks');
    assert.equal(await repositoryUrl('pullRequest', selected, async request => {
        assert.equal(request.title, 'Create Pull Request');
        assert.deepEqual(request.suggestions, ['main', 'develop']);
        assert.equal(request.currentBranch, 'feature/links');
        return ' release/next ';
    }), 'https://github.com/example/repository/compare/release%2Fnext...feature%2Flinks?expand=1');
    assert.equal(await repositoryUrl('pullRequest', selected, async () => undefined), undefined);
    await assert.rejects(repositoryUrl('pullRequest', selected, async () => ' '), /Enter a base branch/);
    await assert.rejects(repositoryUrl('pullRequest', selected, async () => 'feature/links'), /same/);
    assert.equal(await repositoryUrl('pullRequest', vscode.Uri.file(path.join(root, 'untracked.ts')), async () => 'develop'),
        'https://github.com/example/repository/compare/develop...feature%2Flinks?expand=1');
    execFileSync('git', ['-C', root, 'remote', 'set-url', 'origin', 'git@gitlab.com:example/repository.git'], { stdio: 'pipe' });
    try {
        await assert.rejects(repositoryUrl('pullRequest', selected, async () => {
            assert.fail('Unsupported providers must be rejected before prompting.');
        }), /GitHub only/);
    } finally {
        execFileSync('git', ['-C', root, 'remote', 'set-url', 'origin', 'git@github.com:example/repository.git'], { stdio: 'pipe' });
    }
    const settings = vscode.workspace.getConfiguration('openFileInRepository', selected);
    await settings.update('baseBranch', 'release', vscode.ConfigurationTarget.Workspace);
    await settings.update('suggestedBranches', ['develop', 'feature/links', 'release'], vscode.ConfigurationTarget.Workspace);
    try {
        assert.equal(await repositoryUrl('compare', selected, async request => {
            assert.deepEqual(request.suggestions, ['develop', 'release']);
            return 'main';
        }), 'https://github.com/example/repository/compare/main...feature%2Flinks');
        assert.equal(await repositoryUrl('compare', selected, async () => undefined), undefined);
        await assert.rejects(repositoryUrl('compare', selected, async () => ' '), /Enter a base branch/);
        await assert.rejects(repositoryUrl('compare', selected, async () => 'feature/links'), /same/);
    } finally {
        await settings.update('baseBranch', undefined, vscode.ConfigurationTarget.Workspace);
        await settings.update('suggestedBranches', undefined, vscode.ConfigurationTarget.Workspace);
    }
    await assert.rejects(repositoryUrl('compare', vscode.Uri.file(path.join(root, 'untracked.ts'))), /not tracked/);
    await assert.rejects(repositoryUrl('file', vscode.Uri.file(path.join(root, 'untracked.ts'))), /not tracked/);
    await assert.rejects(repositoryUrl('file', vscode.Uri.parse('untitled:new')), /saved file/);
    const document = await vscode.workspace.openTextDocument(selected);
    const edit = new vscode.WorkspaceEdit();
    edit.insert(selected, new vscode.Position(0, 0), '// unsaved working edit\n');
    assert.ok(await vscode.workspace.applyEdit(edit));
    assert.ok(document.isDirty);
    await compareFile(selected, async () => 'develop');
    const tab = vscode.window.tabGroups.activeTabGroup.activeTab;
    assert.ok(tab?.input instanceof vscode.TabInputTextDiff);
    assert.equal(tab.input.modified.toString(), selected.toString());
    const original = await vscode.workspace.openTextDocument(tab.input.original);
    assert.equal(original.getText(), 'export const selected = true;\n');
    assert.ok(document.getText().startsWith('// unsaved working edit\n'));
    const beforeCancel = vscode.window.tabGroups.activeTabGroup.activeTab;
    await compareFile(selected, async () => undefined);
    assert.equal(vscode.window.tabGroups.activeTabGroup.activeTab, beforeCancel);
    await assert.rejects(compareFile(selected, async () => 'missing-branch'), /Branch not found/);
    await assert.rejects(compareFile(vscode.Uri.file(path.join(root, 'untracked.ts')), async () => 'develop'), /does not exist/);
    const nested = vscode.Uri.file(path.join(root, 'src', 'nested.ts'));
    await compareFile(nested, async () => 'develop');
    const nestedTab = vscode.window.tabGroups.activeTabGroup.activeTab;
    assert.ok(nestedTab?.input instanceof vscode.TabInputTextDiff);
    assert.equal(nestedTab.input.modified.toString(), nested.toString());
    assert.equal((await vscode.workspace.openTextDocument(nestedTab.input.original)).getText(), '  nested base\n\n');
    execFileSync('git', ['-C', root, 'checkout', '--detach'], { stdio: 'pipe' });
    try {
        await assert.rejects(repositoryUrl('repository', selected), /HEAD is detached/);
        await assert.rejects(repositoryUrl('pullRequest', selected), /HEAD is detached/);
    } finally {
        execFileSync('git', ['-C', root, 'checkout', 'feature/links'], { stdio: 'pipe' });
    }
    console.log('Extension Host: registration, menu contributions, selected-file URLs and failure cases passed.');
}
