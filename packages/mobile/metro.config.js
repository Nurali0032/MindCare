const { getDefaultConfig } = require('expo/metro-config');
const path = require('path');

const projectRoot = __dirname;
const workspaceRoot = path.resolve(projectRoot, '..', '..');

const config = getDefaultConfig(projectRoot);

// MindCare is an npm-workspaces monorepo: most dependencies (including
// `expo` itself) are hoisted to the workspace-root `node_modules`, while
// `packages/mobile/node_modules` only contains a partial set. Metro must
// be told to resolve modules from the workspace root as well, otherwise
// it cannot find the `expo/AppEntry.js` entry / hoisted packages.
// (We only extend `nodeModulesPaths` — not `watchFolders` — to avoid
// making the file watcher crawl the entire workspace.)
config.resolver.nodeModulesPaths = [
  path.resolve(projectRoot, 'node_modules'),
  path.resolve(workspaceRoot, 'node_modules'),
];

module.exports = config;
