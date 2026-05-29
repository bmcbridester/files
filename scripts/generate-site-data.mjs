import { readdir, writeFile } from 'node:fs/promises';
import path from 'node:path';

const root = process.cwd();
const outputFile = 'site-data.js';
const ignoredDirectories = new Set([
  '.git',
  '.github',
  '.netlify',
  'node_modules',
  'scripts'
]);
const ignoredFiles = new Set([
  'index.html',
  outputFile
]);

function toUrlPath(filePath) {
  return filePath.split(path.sep).map(encodeURIComponent).join('/');
}

function prettifyName(name) {
  return name
    .replace(/\.html$/i, '')
    .replace(/[-_]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

async function collectHtmlFiles(directory = '') {
  const absoluteDirectory = path.join(root, directory);
  const entries = await readdir(absoluteDirectory, { withFileTypes: true });
  const files = [];

  for (const entry of entries) {
    const relativePath = path.join(directory, entry.name);

    if (entry.isDirectory()) {
      if (ignoredDirectories.has(entry.name) || entry.name.startsWith('.')) {
        continue;
      }

      files.push(...await collectHtmlFiles(relativePath));
      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    if (!entry.name.toLowerCase().endsWith('.html')) {
      continue;
    }

    if (!directory && ignoredFiles.has(entry.name)) {
      continue;
    }

    files.push({
      name: entry.name,
      title: prettifyName(entry.name),
      folder: directory || '.',
      path: toUrlPath(relativePath),
      url: `/${toUrlPath(relativePath)}`
    });
  }

  return files.sort((first, second) => first.path.localeCompare(second.path));
}

function buildFolderTree(files) {
  const rootFolder = {
    name: 'Home',
    path: '',
    folders: [],
    files: []
  };
  const foldersByPath = new Map([['', rootFolder]]);

  for (const file of files) {
    const folderPath = file.folder === '.' ? '' : file.folder;
    const parts = folderPath ? folderPath.split(path.sep) : [];
    let currentPath = '';
    let currentFolder = rootFolder;

    for (const part of parts) {
      currentPath = currentPath ? `${currentPath}/${part}` : part;

      if (!foldersByPath.has(currentPath)) {
        const folder = {
          name: part,
          path: currentPath,
          folders: [],
          files: []
        };
        foldersByPath.set(currentPath, folder);
        currentFolder.folders.push(folder);
      }

      currentFolder = foldersByPath.get(currentPath);
    }

    currentFolder.files.push(file);
  }

  for (const folder of foldersByPath.values()) {
    folder.folders.sort((first, second) => first.name.localeCompare(second.name));
    folder.files.sort((first, second) => first.name.localeCompare(second.name));
  }

  return rootFolder;
}

const files = await collectHtmlFiles();
const siteData = {
  files,
  tree: buildFolderTree(files)
};
const contents = `window.SITE_DATA = ${JSON.stringify(siteData, null, 2)};\n`;

await writeFile(path.join(root, outputFile), contents);
console.log(`Generated ${outputFile} with ${files.length} HTML file${files.length === 1 ? '' : 's'}.`);
