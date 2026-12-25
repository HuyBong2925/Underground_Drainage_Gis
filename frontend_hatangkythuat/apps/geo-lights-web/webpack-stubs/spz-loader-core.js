// Build-time stub for @spz-loader/core.
//
// Cesium's @cesium/engine statically imports { loadSpz } from "@spz-loader/core"
// (Source/Scene/GltfSpzLoader.js). That package ships its SPZ WASM decoder as a
// ~250KB inline JS string full of octal/hex escapes. When webpack pulls it into
// the app bundle, Next's production minifier re-emits those bytes as octal escape
// sequences inside a template literal, which is a hard parse error:
//   "Octal escape sequences are not allowed in template strings"
// The whole chunk then fails to load → ChunkLoadError → blank /maps page.
//
// This app only renders IFC / glTF streetlight models; it never loads SPZ
// (Gaussian-splat) content, so GltfSpzLoader never runs. We alias the package to
// this stub so the octal blob never enters the bundle. loadSpz stays a defined
// function (safer than aliasing to `false`, which would make the named import
// undefined) and throws a clear error only if SPZ content is ever loaded.
export function loadSpz() {
  throw new Error(
    '[geo-lights-web] @spz-loader/core is stubbed out at build time; ' +
      'SPZ / Gaussian-splat models are not supported in this app.',
  )
}

export default { loadSpz }
