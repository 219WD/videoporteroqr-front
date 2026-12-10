export type AppPlatformVersion = {
  minimumVersion: string;
  latestVersion: string;
  minimumBuild: number;
  latestBuild: number;
  storeUrl: string;
  updateMessage: string;
};

export type AppVersionPolicy = {
  android: AppPlatformVersion;
  ios: AppPlatformVersion;
  maintenance: { enabled: boolean; title: string; message: string };
  updatedAt?: string | null;
};

export type VersionGateDecision =
  | { kind: 'maintenance'; title: string; message: string }
  | { kind: 'required'; platform: AppPlatformVersion }
  | { kind: 'optional'; platform: AppPlatformVersion }
  | { kind: 'current' }
  | { kind: 'unavailable' };

const SEMVER = /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/;
const ANDROID_STORE_URL = 'https://play.google.com/store/apps/details?id=com.albieroseguridad.porteroqr';
const IOS_STORE_URL = 'https://apps.apple.com/app/id6820197095';
export const APP_VERSION_CACHE_MAX_AGE_MS = 24 * 60 * 60 * 1000;

export function compareSemanticVersions(left: string, right: string): number | null {
  if (!SEMVER.test(left) || !SEMVER.test(right)) return null;
  const a = left.split('.').map(Number);
  const b = right.split('.').map(Number);
  if (a.some((part) => !Number.isSafeInteger(part)) || b.some((part) => !Number.isSafeInteger(part))) return null;
  for (let index = 0; index < 3; index += 1) {
    if (a[index] !== b[index]) return a[index] < b[index] ? -1 : 1;
  }
  return 0;
}

function isPlatformConfig(value: unknown, platform: 'android' | 'ios'): value is AppPlatformVersion {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as AppPlatformVersion;
  const storeUrl = platform === 'android' ? ANDROID_STORE_URL : IOS_STORE_URL;
  return Boolean(
    compareSemanticVersions(candidate.minimumVersion, candidate.minimumVersion) === 0
    && compareSemanticVersions(candidate.latestVersion, candidate.latestVersion) === 0
    && Number.isSafeInteger(candidate.minimumBuild) && candidate.minimumBuild >= 0
    && Number.isSafeInteger(candidate.latestBuild) && candidate.latestBuild >= candidate.minimumBuild
    && candidate.storeUrl === storeUrl
    && typeof candidate.updateMessage === 'string' && candidate.updateMessage.length <= 500,
  ) && (() => {
    const order = compareSemanticVersions(candidate.minimumVersion, candidate.latestVersion);
    return order !== null && order <= 0;
  })();
}

export function isAppVersionPolicy(value: unknown): value is AppVersionPolicy {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as AppVersionPolicy;
  return isPlatformConfig(candidate.android, 'android')
    && isPlatformConfig(candidate.ios, 'ios')
    && Boolean(candidate.maintenance && typeof candidate.maintenance.enabled === 'boolean'
      && typeof candidate.maintenance.title === 'string' && candidate.maintenance.title.trim().length > 0
      && candidate.maintenance.title.length <= 120
      && typeof candidate.maintenance.message === 'string' && candidate.maintenance.message.trim().length > 0
      && candidate.maintenance.message.length <= 1000);
}

export function getRequiredUpdate(platform: AppPlatformVersion, version: string, build: number): boolean | null {
  const versionOrder = compareSemanticVersions(version, platform.minimumVersion);
  if (versionOrder === null || !Number.isSafeInteger(build) || build < 0) return null;
  return versionOrder < 0 || (versionOrder === 0 && build < platform.minimumBuild);
}

export function getOptionalUpdate(platform: AppPlatformVersion, version: string, build: number): boolean | null {
  const versionOrder = compareSemanticVersions(version, platform.latestVersion);
  if (versionOrder === null || !Number.isSafeInteger(build) || build < 0) return null;
  return versionOrder < 0 || (versionOrder === 0 && build < platform.latestBuild);
}

export function resolveAppVersionDecision(
  policy: AppVersionPolicy,
  platform: 'android' | 'ios',
  version: string | null,
  build: number | null,
): VersionGateDecision {
  if (policy.maintenance.enabled) {
    return { kind: 'maintenance', title: policy.maintenance.title, message: policy.maintenance.message };
  }
  if (!version || build === null) return { kind: 'unavailable' };
  const currentPlatform = policy[platform];
  const required = getRequiredUpdate(currentPlatform, version, build);
  if (required === null) return { kind: 'unavailable' };
  if (required) return { kind: 'required', platform: currentPlatform };
  const optional = getOptionalUpdate(currentPlatform, version, build);
  if (optional === null) return { kind: 'unavailable' };
  return optional ? { kind: 'optional', platform: currentPlatform } : { kind: 'current' };
}

export function appVersionCacheKey(): string {
  return '@albiero/app-version-policy-v1';
}

export function isVersionPolicyCacheFresh(savedAt: number, now = Date.now()): boolean {
  const age = now - savedAt;
  return Number.isSafeInteger(savedAt) && Number.isFinite(now) && age >= 0 && age <= APP_VERSION_CACHE_MAX_AGE_MS;
}
