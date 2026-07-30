const path = require("path");
const { getDefaultConfig } = require("expo/metro-config");

const projectRoot = __dirname;
const repoRoot = path.resolve(projectRoot, "../..");
const sharedPackageRoot = path.resolve(repoRoot, "packages/shared");

const config = getDefaultConfig(projectRoot);

config.watchFolders = Array.from(
  new Set([...(config.watchFolders || []), repoRoot, sharedPackageRoot])
);

config.resolver = {
  ...config.resolver,
  extraNodeModules: {
    ...(config.resolver.extraNodeModules || {}),
    "@assist/shared": sharedPackageRoot
  },
  nodeModulesPaths: [
    path.resolve(projectRoot, "node_modules"),
    path.resolve(repoRoot, "node_modules")
  ]
};

module.exports = config;
