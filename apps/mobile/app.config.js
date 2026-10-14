// app.json plus extra.appVersion: the workspace version from the root
// package.json (the single source of truth), shown in Akun and served by the
// web build at /health.json. Without a root version, app.json's version is used.
const { readFileSync } = require('node:fs');
const { join } = require('node:path');

const ROOT_PACKAGE = join(__dirname, '..', '..', 'package.json');

const workspaceVersion = () => {
  const { version } = JSON.parse(readFileSync(ROOT_PACKAGE, 'utf8'));
  return typeof version === 'string' && version !== '' ? version : undefined;
};

module.exports = ({ config }) => ({
  ...config,
  extra: { ...config.extra, appVersion: workspaceVersion() ?? config.version },
});
