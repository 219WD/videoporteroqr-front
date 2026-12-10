import test from 'node:test';
import assert from 'node:assert/strict';
import {
  compareSemanticVersions,
  APP_VERSION_CACHE_MAX_AGE_MS,
  getOptionalUpdate,
  getRequiredUpdate,
  isVersionPolicyCacheFresh,
  isAppVersionPolicy,
  resolveAppVersionDecision,
  type AppVersionPolicy,
} from '../utils/appVersionPolicy.ts';

const policy: AppVersionPolicy = {
  android: {
    minimumVersion: '1.0.2', latestVersion: '1.0.10', minimumBuild: 8, latestBuild: 16,
    storeUrl: 'https://play.google.com/store/apps/details?id=com.albieroseguridad.porteroqr', updateMessage: '',
  },
  ios: {
    minimumVersion: '1.0.2', latestVersion: '1.0.3', minimumBuild: 4, latestBuild: 5,
    storeUrl: 'https://apps.apple.com/app/id6820197095', updateMessage: '',
  },
  maintenance: { enabled: false, title: 'Mantenimiento', message: 'Volvé pronto.' },
};

test('compares semantic versions numerically, including 1.0.9 versus 1.0.10', () => {
  assert.equal(compareSemanticVersions('1.0.9', '1.0.10'), -1);
  assert.equal(compareSemanticVersions('1.0.10', '1.0.9'), 1);
  assert.equal(compareSemanticVersions('1.0.10', '1.0.10'), 0);
  assert.equal(compareSemanticVersions('1.0.0-beta', '1.0.0'), null);
});

test('minimum and latest version/build checks distinguish required and optional updates', () => {
  assert.equal(getRequiredUpdate(policy.ios, '1.0.1', 99), true);
  assert.equal(getRequiredUpdate(policy.ios, '1.0.2', 3), true);
  assert.equal(getRequiredUpdate(policy.ios, '1.0.2', 4), false);
  assert.equal(getOptionalUpdate(policy.ios, '1.0.2', 4), true);
  assert.equal(getOptionalUpdate(policy.ios, '1.0.3', 5), false);
  assert.equal(getRequiredUpdate(policy.ios, 'invalid', 4), null);
  assert.equal(getRequiredUpdate(policy.ios, '1.0.2', -1), null);
});

test('Android and iOS policies remain independent', () => {
  assert.equal(getRequiredUpdate(policy.android, '1.0.2', 8), false);
  assert.equal(getOptionalUpdate(policy.android, '1.0.2', 8), true);
  assert.equal(getRequiredUpdate(policy.ios, '1.0.2', 3), true);
});

test('gate decision handles maintenance and leaves unknown installation details fail-open', () => {
  assert.equal(resolveAppVersionDecision(policy, 'ios', null, null).kind, 'unavailable');
  assert.equal(resolveAppVersionDecision(policy, 'ios', '1.0.2', -1).kind, 'unavailable');
  assert.deepEqual(resolveAppVersionDecision({ ...policy, maintenance: { ...policy.maintenance, enabled: true } }, 'ios', '1.0.3', 5), {
    kind: 'maintenance', title: 'Mantenimiento', message: 'Volvé pronto.',
  });
  assert.equal(resolveAppVersionDecision(policy, 'ios', '1.0.3', 5).kind, 'current');
});

test('only valid official-store policies can be applied', () => {
  assert.equal(isAppVersionPolicy(policy), true);
  assert.equal(isAppVersionPolicy({ ...policy, android: { ...policy.android, storeUrl: 'https://example.test' } }), false);
  assert.equal(isAppVersionPolicy({ ...policy, maintenance: { enabled: 'yes', title: 'x', message: 'y' } }), false);
});

test('a previously confirmed policy remains valid offline only through its explicit cache lifetime', () => {
  const savedAt = 1_000_000;
  assert.equal(isVersionPolicyCacheFresh(savedAt, savedAt + APP_VERSION_CACHE_MAX_AGE_MS), true);
  assert.equal(isVersionPolicyCacheFresh(savedAt, savedAt + APP_VERSION_CACHE_MAX_AGE_MS + 1), false);
  assert.equal(isVersionPolicyCacheFresh(savedAt, savedAt - 1), false);
});
