import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Application from 'expo-application';
import * as SplashScreen from 'expo-splash-screen';
import { BACKEND_URL } from '../utils/backend';
import Ionicons from '@expo/vector-icons/Ionicons';
import React, { PropsWithChildren, useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, Image, Linking, Modal, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import {
  appVersionCacheKey,
  APP_VERSION_CACHE_MAX_AGE_MS,
  AppPlatformVersion,
  AppVersionPolicy,
  isVersionPolicyCacheFresh,
  isAppVersionPolicy,
  resolveAppVersionDecision,
} from '../utils/appVersionPolicy';

const MIN_CHECK_INTERVAL_MS = 2 * 60 * 1000;
const REFRESH_INTERVAL_MS = 15 * 60 * 1000;
const REQUEST_TIMEOUT_MS = 6000;
const shownOptionalUpdates = new Set<string>();

type CacheEntry = { savedAt: number; policy: AppVersionPolicy };
type BlockState = { kind: 'maintenance'; title: string; message: string } | { kind: 'required'; platform: AppPlatformVersion } | null;
type OptionalState = { platform: AppPlatformVersion; key: string } | null;

function installedVersion(): { version: string; build: number } | null {
  const version = Application.nativeApplicationVersion;
  const buildText = Application.nativeBuildVersion;
  if (!version || !buildText || !/^\d+$/.test(buildText)) return null;
  const build = Number(buildText);
  return Number.isSafeInteger(build) ? { version, build } : null;
}

export default function AppVersionGate({ children }: PropsWithChildren) {
  const [block, setBlock] = useState<BlockState>(null);
  const [optional, setOptional] = useState<OptionalState>(null);
  const [checking, setChecking] = useState(false);
  const [cacheReady, setCacheReady] = useState(false);
  const lastCheckAt = useRef(0);
  const storeOpened = useRef(false);
  const currentState = useRef(AppState.currentState);
  const policyExpiration = useRef<ReturnType<typeof setTimeout> | null>(null);
  const policyExpiresAt = useRef(0);
  const platformKey = Platform.OS === 'ios' ? 'ios' : 'android';
  const installed = installedVersion();

  const applyPolicy = useCallback((policy: AppVersionPolicy) => {
    const decision = resolveAppVersionDecision(policy, platformKey, installed?.version || null, installed?.build ?? null);
    if (decision.kind === 'maintenance') {
      setOptional(null);
      setBlock({ kind: 'maintenance', title: decision.title, message: decision.message });
      return;
    }
    setBlock(null);
    if (decision.kind === 'required') {
      setOptional(null);
      setBlock({ kind: 'required', platform: decision.platform });
      return;
    }
    if (decision.kind !== 'optional') { setOptional(null); return; }
    const key = `${platformKey}:${decision.platform.latestVersion}:${decision.platform.latestBuild}`;
    if (!shownOptionalUpdates.has(key)) setOptional({ platform: decision.platform, key });
    else setOptional(null);
  }, [installed?.build, installed?.version, platformKey]);

  const schedulePolicyExpiration = useCallback((remainingMs: number) => {
    if (policyExpiration.current) clearTimeout(policyExpiration.current);
    policyExpiresAt.current = Date.now() + remainingMs;
    policyExpiration.current = setTimeout(() => {
      policyExpiresAt.current = 0;
      setBlock(null);
      setOptional(null);
      void AsyncStorage.removeItem(appVersionCacheKey()).catch(() => {});
    }, Math.max(0, remainingMs));
  }, []);

  const checkPolicy = useCallback(async (force = false) => {
    const now = Date.now();
    if (policyExpiresAt.current && now >= policyExpiresAt.current) {
      policyExpiresAt.current = 0;
      setBlock(null);
      setOptional(null);
      void AsyncStorage.removeItem(appVersionCacheKey()).catch(() => {});
    }
    if (!force && now - lastCheckAt.current < MIN_CHECK_INTERVAL_MS) return;
    lastCheckAt.current = now;
    setChecking(true);
    let timeout: ReturnType<typeof setTimeout> | undefined;
    const controller = new AbortController();
    timeout = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);
    try {
      const base = BACKEND_URL.replace(/\/$/, '');
      const response = await fetch(`${base}/api/app/version`, { method: 'GET', signal: controller.signal });
      if (!response.ok) return;
      const candidate: unknown = await response.json();
      if (!isAppVersionPolicy(candidate)) return;
      applyPolicy(candidate);
      const entry: CacheEntry = { savedAt: Date.now(), policy: candidate };
      schedulePolicyExpiration(APP_VERSION_CACHE_MAX_AGE_MS);
      await AsyncStorage.setItem(appVersionCacheKey(), JSON.stringify(entry));
    } catch {
      // A network or service error never blocks sign-in or navigation.
    } finally {
      if (timeout) clearTimeout(timeout);
      setChecking(false);
    }
  }, [applyPolicy, schedulePolicyExpiration]);

  useEffect(() => {
    let mounted = true;
    let networkCheckStarted = false;
    const startNetworkCheck = () => {
      if (networkCheckStarted) return;
      networkCheckStarted = true;
      void checkPolicy(true);
    };
    const localReadTimeout = setTimeout(() => {
      if (!mounted) return;
      setCacheReady(true);
      startNetworkCheck();
    }, 500);
    void AsyncStorage.getItem(appVersionCacheKey()).then((raw) => {
      if (!mounted || !raw) return;
      try {
        const entry = JSON.parse(raw) as CacheEntry;
        const age = Date.now() - entry.savedAt;
        if (isVersionPolicyCacheFresh(entry.savedAt) && isAppVersionPolicy(entry.policy)) {
          applyPolicy(entry.policy);
          schedulePolicyExpiration(APP_VERSION_CACHE_MAX_AGE_MS - age);
        } else {
          void AsyncStorage.removeItem(appVersionCacheKey()).catch(() => {});
        }
      } catch {
        void AsyncStorage.removeItem(appVersionCacheKey()).catch(() => {});
      }
    }).catch(() => {}).finally(() => {
      clearTimeout(localReadTimeout);
      if (!mounted) return;
      setCacheReady(true);
      startNetworkCheck();
    });
    return () => { mounted = false; clearTimeout(localReadTimeout); };
  }, [applyPolicy, checkPolicy, schedulePolicyExpiration]);

  useEffect(() => {
    if (cacheReady && block) SplashScreen.hideAsync().catch(() => {});
  }, [block, cacheReady]);

  useEffect(() => {
    const subscription = AppState.addEventListener('change', (nextState) => {
      const wasBackground = currentState.current.match(/inactive|background/);
      currentState.current = nextState;
      if (nextState === 'active' && (wasBackground || storeOpened.current)) {
        const returnedFromStore = storeOpened.current;
        storeOpened.current = false;
        void checkPolicy(returnedFromStore);
      }
    });
    const interval = setInterval(() => {
      if (AppState.currentState === 'active') void checkPolicy();
    }, REFRESH_INTERVAL_MS);
    return () => {
      subscription.remove();
      clearInterval(interval);
      if (policyExpiration.current) clearTimeout(policyExpiration.current);
    };
  }, [checkPolicy]);

  const openStore = async (url: string) => {
    storeOpened.current = true;
    try { await Linking.openURL(url); } catch { storeOpened.current = false; }
  };

  const dismissOptional = () => {
    if (optional) shownOptionalUpdates.add(optional.key);
    setOptional(null);
  };

  const blocked = block !== null;
  return (
    <View style={styles.root}>
      {!cacheReady ? <View style={styles.startup} /> : !blocked ? children : null}
      {block ? (
        <Modal visible transparent animationType="fade" onRequestClose={() => {}} statusBarTranslucent={false}>
          <SafeAreaView style={styles.safeArea}>
            <View style={styles.card} accessibilityViewIsModal>
              <Image source={require('../assets/images/isologo-color.png')} style={styles.logo} resizeMode="contain" />
              <View style={styles.iconCircle}>
                <Ionicons name={block.kind === 'maintenance' ? 'construct-outline' : 'cloud-download-outline'} size={30} color="#D32F2F" />
              </View>
              <Text style={styles.title} accessibilityRole="header">
                {block.kind === 'maintenance' ? block.title : 'Actualización necesaria'}
              </Text>
              <Text style={styles.message}>
                {block.kind === 'maintenance'
                  ? block.message
                  : (block.platform.updateMessage || 'Instalá la última versión para seguir usando Albiero Video Portero.')}
              </Text>
              {block.kind === 'required' ? (
                <Pressable style={styles.primaryButton} onPress={() => void openStore(block.platform.storeUrl)} accessibilityRole="button">
                  <Text style={styles.primaryButtonText}>Actualizar aplicación</Text>
                </Pressable>
              ) : null}
              <Pressable style={styles.secondaryButton} onPress={() => void checkPolicy(true)} accessibilityRole="button">
                {checking ? <ActivityIndicator color="#D32F2F" /> : <Text style={styles.secondaryButtonText}>Volver a comprobar</Text>}
              </Pressable>
            </View>
          </SafeAreaView>
        </Modal>
      ) : null}
      <Modal visible={!blocked && optional !== null} transparent animationType="fade" onRequestClose={dismissOptional}>
        <View style={styles.optionalOverlay}>
          <View style={styles.card} accessibilityViewIsModal>
            <Image source={require('../assets/images/isologo-color.png')} style={styles.logo} resizeMode="contain" />
            <View style={styles.iconCircle}>
              <Ionicons name="arrow-up-circle-outline" size={30} color="#D32F2F" />
            </View>
            <Text style={styles.title} accessibilityRole="header">Hay una nueva versión</Text>
            <Text style={styles.message}>{optional?.platform.updateMessage || 'Actualizá Albiero Video Portero para acceder a las últimas mejoras.'}</Text>
            <View style={styles.optionalActions}>
              <Pressable style={[styles.secondaryButton, styles.optionalAction]} onPress={dismissOptional} accessibilityRole="button">
                <Text style={styles.secondaryButtonText}>Más tarde</Text>
              </Pressable>
              <Pressable style={[styles.primaryButton, styles.optionalAction]} onPress={() => optional && void openStore(optional.platform.storeUrl)} accessibilityRole="button">
                <Text style={styles.primaryButtonText}>Actualizar ahora</Text>
              </Pressable>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: '#FAFFFF' },
  startup: { flex: 1, backgroundColor: '#FAFFFF' },
  safeArea: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(12, 12, 12, 0.88)' },
  optionalOverlay: { flex: 1, justifyContent: 'center', padding: 24, backgroundColor: 'rgba(12, 12, 12, 0.5)' },
  card: { width: '100%', maxWidth: 420, alignSelf: 'center', alignItems: 'center', padding: 28, borderRadius: 24, backgroundColor: '#FAFFFF' },
  logo: { width: 128, height: 62, marginBottom: 16 },
  iconCircle: { width: 64, height: 64, borderRadius: 32, alignItems: 'center', justifyContent: 'center', backgroundColor: '#FFF1F1' },
  title: { marginTop: 18, color: '#171717', fontSize: 22, lineHeight: 28, textAlign: 'center', fontFamily: 'BaiJamjuree-Bold' },
  message: { marginTop: 10, marginBottom: 24, color: '#555', fontSize: 15, lineHeight: 23, textAlign: 'center', fontFamily: 'BaiJamjuree' },
  primaryButton: { minHeight: 48, flex: 1, width: '100%', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 18, borderRadius: 13, backgroundColor: '#D32F2F' },
  optionalAction: { width: undefined, marginTop: 0 },
  primaryButtonText: { color: '#FFF', fontSize: 15, fontFamily: 'BaiJamjuree-Bold' },
  secondaryButton: { minHeight: 48, width: '100%', alignItems: 'center', justifyContent: 'center', marginTop: 10, paddingHorizontal: 18, borderRadius: 13, backgroundColor: '#F1F1F1' },
  secondaryButtonText: { color: '#333', fontSize: 15, fontFamily: 'BaiJamjuree-Bold' },
  optionalActions: { flexDirection: 'row', alignSelf: 'stretch', gap: 10 },
});
