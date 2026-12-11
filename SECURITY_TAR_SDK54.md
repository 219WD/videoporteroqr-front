# Riesgo residual de tar 7.x — Expo SDK 54

Fecha: 2026-12-10. Repo: `C:\videoporteroqr-front`, rama `staging`, base `04e7a06f1156d7fb8101d61ad1a42f49909bba81`.

## Cambio de compatibilidad

Se retiró únicamente el override raíz `tar: 8.0.2`. La resolución se regeneró mediante npm y fija `tar@7.5.24` anidado bajo `@expo/cli@54.0.28`; Expo continúa en `54.0.38`. No se actualizaron Expo, React Native, Expo CLI ni otros overrides. El diff del lock cambia tar 8.0.2 por tar 7.5.24 y añade únicamente sus cuatro dependencias (`@isaacs/fs-minipass`, `chownr`, `minizlib`, `yallist`).

## npm audit y deuda aceptada

Comparación de los manifiestos/lockfiles base y corregido, con la misma versión de npm y fuentes de auditoría:

| Estado | `npm audit` | `npm audit --omit=dev` |
|---|---:|---:|
| Antes (tar 8.0.2 forzado) | 18: 1 alta, 17 moderadas | 18: 1 alta, 17 moderadas |
| Después (tar 7.5.24) | 18: 2 altas, 16 moderadas | 18: 2 altas, 16 moderadas |

El audit corregido incluye 22 advisory records asociados a `tar` (21 altas, 1 moderada). npm clasifica el paquete como transitivo y de severidad alta; `--omit=dev` no lo excluye porque Expo aparece en `dependencies`. No se suprimieron avisos ni se ejecutó `npm audit fix`.

### Advisory records del resultado corregido

| GHSA | Severidad | Rango afectado | Resumen |
|---|---|---|---|
| [GHSA-25mm-r35j-6hgm](https://github.com/advisories/GHSA-25mm-r35j-6hgm) | high | `>=7.5.22 <8.0.0` | node-tar UnpackSync never completes sync-stream extraction after any failing entry (PEND/UNPEND imbalance) |
| [GHSA-mhqm-9wj8-w7r4](https://github.com/advisories/GHSA-mhqm-9wj8-w7r4) | high | `<8.0.0` | node-tar: Symlink containment bypass via nested symlink + '..' (lexical linkpath check) |
| [GHSA-jmj2-9c5q-vw73](https://github.com/advisories/GHSA-jmj2-9c5q-vw73) | high | `>=7.5.5 <8.0.0` | node-tar: Symlink linkpath containment bypass via entry paths ending in '/.' |
| [GHSA-hqgx-p3r3-2cfg](https://github.com/advisories/GHSA-hqgx-p3r3-2cfg) | high | `<8.0.0` | node-tar: SymbolicLink extraction escapes the extraction directory on non-Windows hosts via a backslash separator differential |
| [GHSA-gvrf-jx37-rjv5](https://github.com/advisories/GHSA-gvrf-jx37-rjv5) | high | `<8.0.0` | node-tar: Symlink linkpath escape check is lexical: '..' after an in-archive symlink creates symlinks outside the extraction directory |
| [GHSA-6wwr-g865-f46r](https://github.com/advisories/GHSA-6wwr-g865-f46r) | high | `>=7.5.22 <8.0.0` | node-tar: Nested symlink target can escape node-tar extraction root |
| [GHSA-4pf9-5fpx-xmr6](https://github.com/advisories/GHSA-4pf9-5fpx-xmr6) | high | `>=7.5.5 <8.0.0` | node-tar: Symlink target escapes the extraction directory through an in-archive symlink chain |
| [GHSA-3wwj-8j6r-q339](https://github.com/advisories/GHSA-3wwj-8j6r-q339) | high | `>=7.5.5 <8.0.0` | node-tar: Symlink containment bypass via chained symlinks lets tar.x() create links that resolve outside the extraction directory (regression since 7.5.5) |
| [GHSA-98v3-7xjr-fg83](https://github.com/advisories/GHSA-98v3-7xjr-fg83) | high | `>=7.5.22 <8.0.0` | node-tar async extraction deadlocks permanently when an entry's linkpath is a hierarchical relative of its own path |
| [GHSA-wpwg-r92p-fjjh](https://github.com/advisories/GHSA-wpwg-r92p-fjjh) | high | `<8.0.0` | node-tar: Incomplete NUL-byte truncation in ustar, GNU, and PAX names causes name differentials and async crashes |
| [GHSA-rgjp-p5j7-w36x](https://github.com/advisories/GHSA-rgjp-p5j7-w36x) | high | `>=7.5.0 <8.0.0` | node-tar parses PAX extended headers by newline-splitting instead of length-delimiting, causing record dropping and forged-field injection |
| [GHSA-qv2w-fc3h-pm27](https://github.com/advisories/GHSA-qv2w-fc3h-pm27) | high | `<8.0.0` | node-tar: Archive framing differential from PAX size still being applied to GNU/PAX meta entries via ReadEntry and related size/precedence inconsistencies |
| [GHSA-p96f-8xj2-g85p](https://github.com/advisories/GHSA-p96f-8xj2-g85p) | moderate | `>=7.0.0 <8.0.0` | node-tar: ReadEntry pending PAX size reapplication permits metadata-body file smuggling  |
| [GHSA-mpg7-vg3p-wc3m](https://github.com/advisories/GHSA-mpg7-vg3p-wc3m) | high | `<8.0.0` | node-tar: Newline injection in PAX extended-header records enables entry-attribute forgery (path overwrite → npm postinstall RCE on Windows) |
| [GHSA-ffhw-4r4q-5cwv](https://github.com/advisories/GHSA-ffhw-4r4q-5cwv) | high | `<8.0.0` | node-tar: Global PAX extended header injects attacker-controlled linkpath into tar.Parser entries, bypassing strict-mode validation |
| [GHSA-7c32-79xj-j3jp](https://github.com/advisories/GHSA-7c32-79xj-j3jp) | high | `<8.0.2` | node-tar: A small archive exhausts memory or CPU through path-reservation bookkeeping |
| [GHSA-72fp-85cc-g945](https://github.com/advisories/GHSA-72fp-85cc-g945) | high | `>=7.5.22 <8.0.0` | node-tar crashes the process with an uncaught exception on a 4-byte zstd magic header when the Node runtime lacks native zstd |
| [GHSA-xm6h-2993-3ch9](https://github.com/advisories/GHSA-xm6h-2993-3ch9) | high | `<8.0.0` | node-tar PathReservations.getDirs() quadratic memory amplification via unbounded symlink linkpath depth — uncatchable OOM process kill |
| [GHSA-9hmx-4f52-v64x](https://github.com/advisories/GHSA-9hmx-4f52-v64x) | high | `<8.0.0` | node-tar: Decompression within the ratio limit is buffered in memory without backpressure, and zero-size entries queue without bound |
| [GHSA-9239-v992-p74f](https://github.com/advisories/GHSA-9239-v992-p74f) | high | `<8.0.0` | node-tar: Denial of service via unbounded memory allocation bypassing maxDecompressionRatio |
| [GHSA-5qxq-cgm8-6j7r](https://github.com/advisories/GHSA-5qxq-cgm8-6j7r) | high | `<8.0.0` | node-tar async extract: deep symlink linkpath reaches quadratic getDirs, causing uncatchable heap-exhaustion DoS |
| [GHSA-343g-5v7x-x325](https://github.com/advisories/GHSA-343g-5v7x-x325) | high | `<8.0.0` | node-tar: Uncapped linkpath drives quadratic getDirs in async path reservation causing uncatchable OOM DoS |

## Exposición y condiciones

- `tar` solo aparece en la ruta `expo → @expo/cli → tar`; el código móvil no importa el paquete y no se identificó en el bundle JavaScript de Android/iOS.
- Expo CLI lo usa durante Prebuild para extraer la plantilla local incluida con Expo o una plantilla oficial `expo-template-bare-minimum@sdk-54` descargada desde npm como fallback.
- Para explotar los avisos de extracción, un atacante tendría que introducir un archivo tar manipulado en esa cadena de suministro (por ejemplo, paquete/plantilla comprometidos) y hacer que se procese durante el build. No se identificó una ruta desde QR, chat, visitantes o residentes hacia `tar`.
- Un archivo malicioso podría afectar archivos fuera del directorio de extracción dentro del workspace del builder o provocar DoS/fallo de compilación. Si el proceso puede leer secretos de build, el impacto podría extenderse a esos secretos.

## Aceptación temporal y mitigaciones

El propietario acepta temporalmente este riesgo limitado a la cadena de compilación. Mitigaciones acordadas: usar solo la plantilla oficial SDK 54; conservar el lockfile y evitar cambios sin revisión; limitar las variables/secretos disponibles al mínimo necesario; no introducir archivos tar de usuario ni plantillas de terceros; reevaluar cuando Expo publique una versión SDK 54 de CLI compatible con una versión tar corregida.

La aceptación no implica que los avisos estén corregidos. La recomendación automática de npm a una rama tar 8 no es aplicable mientras Expo CLI SDK 54 requiera la API compatible de tar 7.

## Validación y limitaciones

### Validación manual informada por el propietario

Con Node `20.19.4` y npm `10.8.2`: `npm ci` instaló 1.010 paquetes; Expo `54.0.38`, Expo CLI `54.0.28` y tar `7.5.24` quedaron resueltos; `expo install --check`, TypeScript, Prebuild Android desde cero, pruebas de endpoints (2/2) y exportaciones JavaScript Android/iOS fueron aprobados. No reapareció `extract needs input or file`. `npm audit` reportó 18 vulnerabilidades: 16 moderadas y 2 altas.

El lockfile resuelve `eslint-plugin-expo@1.2.1`, cuya declaración de `engines.node` es `^22.13.0 || ^24.3.0 || ^26.0.0 || >=27.0.0`. Esto excluye Node 20.19.4 según el metadato del paquete, aunque no impidió las instalaciones, Prebuild ni exportaciones manualmente confirmadas. Se registra como advertencia; no se actualizó la dependencia.

### Validación independiente en copia aislada

Expo Doctor pasó 18/18 en una copia limpia antes de crear carpetas nativas, con el `.gitignore` oficial, que incluye `.expo/`. Luego Prebuild Android se ejecutó desde cero usando el `google-services.json` real. El archivo generado bajo `android/app` tuvo el mismo SHA-256 que el archivo oficial. No se copió `.env` ni otro secreto.

`eas build:inspect --platform android --stage archive --profile production` inspeccionó solo el archivo local de carga y no inició un build. El archivo incluyó `google-services.json` con SHA-256 coincidente con el original, cero archivos `.env*` y cero directorios nativos preexistentes. `.easignore` no existe, así que EAS utiliza `.gitignore`; el Firebase config no está excluido, está versionado y `app.json` lo referencia como `./google-services.json`. El `.npmrc` versionado solo configura `legacy-peer-deps`; no contiene claves de autenticación.

Esta sesión local utilizó Node 22.14.0/npm 10.9.2 para Doctor, Prebuild Firebase y la inspección del archivo EAS. No se ejecutó Prebuild nativo iOS ni un build EAS. El bundle JS iOS se exportó correctamente durante la validación anterior en copia aislada.

La aceptación temporal de los avisos de tar 7.x sigue vigente. No se suprimieron avisos, no se actualizaron dependencias, no se ejecutó EAS Build/Submit y no se modificó producción.