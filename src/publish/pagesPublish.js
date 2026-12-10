function repoParts(repository) {
  const parts = String(repository || '').trim().split('/');
  if (parts.length !== 2 || parts.some((part) => !/^[A-Za-z0-9_.-]+$/.test(part))) throw new Error('Enter the repository as owner/name.');
  return parts.map(encodeURIComponent);
}

/** Commit staged static Pages files through the GitHub API; no local Git or force push. */
export async function publishToGitHubPages({ api, repository, branch, files, message }) {
  if (typeof api !== 'function') throw new Error('GitHub is not connected.');
  if (!Array.isArray(files) || !files.length) throw new Error('Preview the Pages files before publishing.');
  const safeFiles = files.map((file) => {
    const path = String(file?.path || '');
    if (!path.startsWith('sites/') || path.split('/').some((part) => !part || part === '.' || part === '..' || part.includes('\\'))) {
      throw new Error('Pages files must stay inside a safe sites/ folder.');
    }
    if (typeof file.content !== 'string') throw new Error('A Pages file is missing its text content.');
    return { path, content: file.content };
  });
  const [owner, repo] = repoParts(repository);
  const target = await api(`/repos/${owner}/${repo}`);
  const ref = String(branch || target.default_branch || '').trim();
  if (!ref) throw new Error('The repository has no default branch.');
  const branchInfo = await api(`/repos/${owner}/${repo}/branches/${encodeURIComponent(ref)}`);
  const parent = branchInfo?.commit?.sha;
  const baseTree = branchInfo?.commit?.commit?.tree?.sha;
  if (!parent || !baseTree) throw new Error('Could not read the selected branch tree.');
  const treeEntries = [];
  for (const file of safeFiles) {
    const blob = await api(`/repos/${owner}/${repo}/git/blobs`, {
      method: 'POST', body: JSON.stringify({ content: file.content, encoding: 'utf-8' }),
    });
    treeEntries.push({ path: file.path, mode: '100644', type: 'blob', sha: blob.sha });
  }
  const tree = await api(`/repos/${owner}/${repo}/git/trees`, {
    method: 'POST', body: JSON.stringify({ base_tree: baseTree, tree: treeEntries }),
  });
  const commit = await api(`/repos/${owner}/${repo}/git/commits`, {
    method: 'POST', body: JSON.stringify({ message, tree: tree.sha, parents: [parent] }),
  });
  const refPath = ref.split('/').map(encodeURIComponent).join('/');
  await api(`/repos/${owner}/${repo}/git/refs/heads/${refPath}`, {
    method: 'PATCH', body: JSON.stringify({ sha: commit.sha, force: false }),
  });
  return { owner: decodeURIComponent(owner), repo: decodeURIComponent(repo), branch: ref, commitSha: commit.sha };
}
