import { Directory, File, Paths } from 'expo-file-system';

const ROOT_FOLDER_NAME = 'komipad';

export function getRootDir(): Directory {
  const dir = new Directory(Paths.document, ROOT_FOLDER_NAME);
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

export function getCoversDir(): Directory {
  const dir = new Directory(getRootDir(), 'covers');
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

export function getIssuesRootDir(): Directory {
  const dir = new Directory(getRootDir(), 'issues');
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

export function getTempDir(): Directory {
  const dir = new Directory(Paths.cache, 'komipad_tmp');
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

export function getIssueDir(issueId: string): Directory {
  const dir = new Directory(getIssuesRootDir(), sanitizePathSegment(issueId));
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

export function getIssuePagesDir(issueId: string): Directory {
  const dir = new Directory(getIssueDir(issueId), 'pages');
  if (!dir.exists) {
    dir.create({ intermediates: true, idempotent: true });
  }
  return dir;
}

export function getIssuePanelsCacheFile(issueId: string): File {
  return new File(getIssueDir(issueId), 'panels.json');
}

export function getSeriesCoverFile(seriesId: string, ext = 'jpg'): File {
  return new File(getCoversDir(), `${sanitizePathSegment(seriesId)}.${ext}`);
}

export function sanitizePathSegment(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9._-]/g, '_');
}

export function stripFileScheme(uri: string): string {
  return uri.startsWith('file://') ? decodeURI(uri.slice(7)) : uri;
}

export function ensureFileScheme(pathOrUri: string): string {
  if (pathOrUri.startsWith('file://') || pathOrUri.startsWith('http://') || pathOrUri.startsWith('https://')) {
    return pathOrUri;
  }
  return `file://${pathOrUri}`;
}

export function listSortedFilesInDir(dir: Directory): File[] {
  if (!dir.exists) return [];
  const entries = dir.list();
  const files: File[] = [];
  for (const entry of entries) {
    if (entry instanceof File) {
      files.push(entry);
    }
  }
  return files;
}

export function calculateDirectorySize(dir: Directory): number {
  if (!dir.exists) return 0;
  let total = 0;
  for (const entry of dir.list()) {
    if (entry instanceof File) {
      total += entry.size ?? 0;
    } else if (entry instanceof Directory) {
      total += calculateDirectorySize(entry);
    }
  }
  return total;
}

export function deleteIssueLocalData(issueId: string): void {
  const dir = new Directory(getIssuesRootDir(), sanitizePathSegment(issueId));
  if (dir.exists) {
    dir.delete();
  }
}

export function clearAllPanelCaches(): number {
  const issuesDir = getIssuesRootDir();
  if (!issuesDir.exists) return 0;
  let removed = 0;
  for (const entry of issuesDir.list()) {
    if (entry instanceof Directory) {
      const panelFile = new File(entry, 'panels.json');
      if (panelFile.exists) {
        panelFile.delete();
        removed += 1;
      }
    }
  }
  return removed;
}

export function formatBytes(bytes: number): string {
  if (bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB', 'TB'];
  const exp = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), units.length - 1);
  const val = bytes / Math.pow(1024, exp);
  return `${val >= 100 ? val.toFixed(0) : val.toFixed(1)} ${units[exp]}`;
}
