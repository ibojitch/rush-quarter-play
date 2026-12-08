// Only the generated file launch provides embedded media.
export function assetUrl(path, revision) {
  return globalThis.__rushQuarterOfflineAssets?.[path] ?? (revision ? path + '?v=' + revision : path);
}
