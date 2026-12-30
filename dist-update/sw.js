/**
 * Copyright 2018 Google Inc. All Rights Reserved.
 * Licensed under the Apache License, Version 2.0 (the "License");
 * you may not use this file except in compliance with the License.
 * You may obtain a copy of the License at
 *     http://www.apache.org/licenses/LICENSE-2.0
 * Unless required by applicable law or agreed to in writing, software
 * distributed under the License is distributed on an "AS IS" BASIS,
 * WITHOUT WARRANTIES OR CONDITIONS OF ANY KIND, either express or implied.
 * See the License for the specific language governing permissions and
 * limitations under the License.
 */

// If the loader is already loaded, just stop.
if (!self.define) {
  let registry = {};

  // Used for `eval` and `importScripts` where we can't get script URL by other means.
  // In both cases, it's safe to use a global var because those functions are synchronous.
  let nextDefineUri;

  const singleRequire = (uri, parentUri) => {
    uri = new URL(uri + ".js", parentUri).href;
    return registry[uri] || (
      
        new Promise(resolve => {
          if ("document" in self) {
            const script = document.createElement("script");
            script.src = uri;
            script.onload = resolve;
            document.head.appendChild(script);
          } else {
            nextDefineUri = uri;
            importScripts(uri);
            resolve();
          }
        })
      
      .then(() => {
        let promise = registry[uri];
        if (!promise) {
          throw new Error(`Module ${uri} didn’t register its module`);
        }
        return promise;
      })
    );
  };

  self.define = (depsNames, factory) => {
    const uri = nextDefineUri || ("document" in self ? document.currentScript.src : "") || location.href;
    if (registry[uri]) {
      // Module is already loading or loaded.
      return;
    }
    let exports = {};
    const require = depUri => singleRequire(depUri, uri);
    const specialDeps = {
      module: { uri },
      exports,
      require
    };
    registry[uri] = Promise.all(depsNames.map(
      depName => specialDeps[depName] || require(depName)
    )).then(deps => {
      factory(...deps);
      return exports;
    });
  };
}
define(['./workbox-1f4dc2c1'], (function (workbox) { 'use strict';

  importScripts("/sw-notifications.js");
  self.addEventListener('message', event => {
    if (event.data && event.data.type === 'SKIP_WAITING') {
      self.skipWaiting();
    }
  });

  /**
   * The precacheAndRoute() method efficiently caches and responds to
   * requests for URLs in the manifest.
   * See https://goo.gl/S9QRab
   */
  workbox.precacheAndRoute([{
    "url": "sw-notifications.js",
    "revision": "a2f50ab5cda710495de033a214feb8e0"
  }, {
    "url": "screenshot-mobile.png",
    "revision": "dfc68e451a174dae95e5b3df8c2a0ac1"
  }, {
    "url": "screenshot-desktop.png",
    "revision": "8d24823060316b1f06607d94204d0b5a"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "55262d6cce1c2b6baff7f3f0a6cdc08d"
  }, {
    "url": "pwa-512x512.png",
    "revision": "1248e53a0a944d6387e8fc9bb5aa53ef"
  }, {
    "url": "pwa-192x192.png",
    "revision": "a34c555c39dec3e63b9f702cbe9aef59"
  }, {
    "url": "og-image.jpg",
    "revision": "ba989242779365e99296505f371b1b9d"
  }, {
    "url": "manifest.json",
    "revision": "c3d5ef2ed34323d7c7d32bb71568d60e"
  }, {
    "url": "index.html",
    "revision": "2fa8408adc97499ce6ca601421a940d7"
  }, {
    "url": "icon.svg",
    "revision": "be439512a3438cf5c38715d89fa5ae26"
  }, {
    "url": "apple-touch-icon.png",
    "revision": "7aa36679d6da5f0ab7e5eb19d36cd98a"
  }, {
    "url": "assets/workbox-window.prod.es5-X279BU3z.js",
    "revision": null
  }, {
    "url": "assets/vendor-react-DKEyIe1s.js",
    "revision": null
  }, {
    "url": "assets/vendor-leaflet-CIGW-MKW.css",
    "revision": null
  }, {
    "url": "assets/vendor-leaflet-BWojR85l.js",
    "revision": null
  }, {
    "url": "assets/vendor-icons-C5Sbq1Sl.js",
    "revision": null
  }, {
    "url": "assets/vendor-firebase-bikPVVjV.js",
    "revision": null
  }, {
    "url": "assets/vendor-export-b2k0gzhz.js",
    "revision": null
  }, {
    "url": "assets/vendor-charts-BGTc14bm.js",
    "revision": null
  }, {
    "url": "assets/vazirmatn-latin-wght-normal-BFexNX-K.woff2",
    "revision": null
  }, {
    "url": "assets/vazirmatn-latin-ext-wght-normal-tDTa1Fj6.woff2",
    "revision": null
  }, {
    "url": "assets/vazirmatn-arabic-wght-normal-Cafbb7Zc.woff2",
    "revision": null
  }, {
    "url": "assets/purify.es-D1xBkTLe.js",
    "revision": null
  }, {
    "url": "assets/pdf.worker.min-SzY6Yteu.js",
    "revision": null
  }, {
    "url": "assets/jspdf.es.min-DHiuIUsd.js",
    "revision": null
  }, {
    "url": "assets/initial_data-DZ7e1eIr.js",
    "revision": null
  }, {
    "url": "assets/index.es-DHpZ2T5f.js",
    "revision": null
  }, {
    "url": "assets/index-Lh6Yi5x0.js",
    "revision": null
  }, {
    "url": "assets/index-JO9WJBu1.css",
    "revision": null
  }, {
    "url": "assets/documentHelper-Ccx820cP.js",
    "revision": null
  }, {
    "url": "assets/WednesdayGatheringModal-BlY1BgDZ.js",
    "revision": null
  }, {
    "url": "assets/VideoPlayerWidget-CvRHLaj1.js",
    "revision": null
  }, {
    "url": "assets/VideoCaptureModal-1maqvP3O.js",
    "revision": null
  }, {
    "url": "assets/TraditionalLeafTreeModal-BXFZyznP.js",
    "revision": null
  }, {
    "url": "assets/ThemeSettingsModal-UQc2F7_N.js",
    "revision": null
  }, {
    "url": "assets/ShafiiInheritanceModal-CSNYBkSQ.js",
    "revision": null
  }, {
    "url": "assets/ReportsView-BNNcUGCN.js",
    "revision": null
  }, {
    "url": "assets/RegionalBranchBar-Dam2mir9.js",
    "revision": null
  }, {
    "url": "assets/QuranGatheringModal-BVJZHgKX.js",
    "revision": null
  }, {
    "url": "assets/QuickShortcutsModal-DBDSfCWQ.js",
    "revision": null
  }, {
    "url": "assets/PrintSetupModal-CLkcw3LL.js",
    "revision": null
  }, {
    "url": "assets/PhotoRestorationModal-BE5lkLo8.js",
    "revision": null
  }, {
    "url": "assets/PdfCanvasViewer-bDAcueir.js",
    "revision": null
  }, {
    "url": "assets/PWAInstallModal-C4pbRa3o.js",
    "revision": null
  }, {
    "url": "assets/OfflineUpdateModal-y9N5ZPsG.js",
    "revision": null
  }, {
    "url": "assets/MemberDetailModal-Dc28BgHm.js",
    "revision": null
  }, {
    "url": "assets/ManagementView-BA14ecuY.js",
    "revision": null
  }, {
    "url": "assets/LiveTreeSchematicPreview-DENPvo0R.js",
    "revision": null
  }, {
    "url": "assets/ListView-BF0wBvcV.js",
    "revision": null
  }, {
    "url": "assets/LineageStoryModal-Cf76IlyL.js",
    "revision": null
  }, {
    "url": "assets/KinshipCalculatorModal-DF5RHA2r.js",
    "revision": null
  }, {
    "url": "assets/KarianCemeteryModal-exCsG98I.js",
    "revision": null
  }, {
    "url": "assets/HeritageOverviewModal-CX4nUuPn.js",
    "revision": null
  }, {
    "url": "assets/GuestContributionModal-BytzGmM2.js",
    "revision": null
  }, {
    "url": "assets/FamilyReunionModal-ogGd98Rl.js",
    "revision": null
  }, {
    "url": "assets/FamilyChatModal-COea9jL0.js",
    "revision": null
  }, {
    "url": "assets/FacialResemblanceModal-DNMl9TbK.js",
    "revision": null
  }, {
    "url": "assets/DocumentCaptureModal-3LJ1lD2M.js",
    "revision": null
  }, {
    "url": "assets/DigitalHeritageCardModal-BxLJOrdL.js",
    "revision": null
  }, {
    "url": "assets/CommunityAdsModal-B3jWzGOA.js",
    "revision": null
  }, {
    "url": "assets/CommandPaletteModal-DsYFX_5w.js",
    "revision": null
  }, {
    "url": "assets/CharityFundModal-BNs6z478.js",
    "revision": null
  }, {
    "url": "assets/AudioPlayerWidget-BNnRdsne.js",
    "revision": null
  }, {
    "url": "assets/AdvancedSearchModal-BqF5jqj0.js",
    "revision": null
  }, {
    "url": "assets/AdminAuthModal-BhTbPtyU.js",
    "revision": null
  }, {
    "url": "assets/AddEditMemberModal-BpLPZBcW.js",
    "revision": null
  }, {
    "url": "assets/AccessibilityModal-etk2r35u.js",
    "revision": null
  }, {
    "url": "assets/AboutView-DtGHIJPK.js",
    "revision": null
  }, {
    "url": "assets/aistudio/____-___-____-_____-99-_____-212x300_ad10bbdf.jpg",
    "revision": null
  }, {
    "url": "assets/aistudio/2-5-768x543_1d02b346.jpg",
    "revision": null
  }, {
    "url": "apple-touch-icon.png",
    "revision": "7aa36679d6da5f0ab7e5eb19d36cd98a"
  }, {
    "url": "icon.svg",
    "revision": "be439512a3438cf5c38715d89fa5ae26"
  }, {
    "url": "og-image.jpg",
    "revision": "ba989242779365e99296505f371b1b9d"
  }, {
    "url": "pwa-192x192.png",
    "revision": "a34c555c39dec3e63b9f702cbe9aef59"
  }, {
    "url": "pwa-512x512.png",
    "revision": "1248e53a0a944d6387e8fc9bb5aa53ef"
  }, {
    "url": "pwa-maskable-512x512.png",
    "revision": "55262d6cce1c2b6baff7f3f0a6cdc08d"
  }, {
    "url": "screenshot-desktop.png",
    "revision": "8d24823060316b1f06607d94204d0b5a"
  }, {
    "url": "screenshot-mobile.png",
    "revision": "dfc68e451a174dae95e5b3df8c2a0ac1"
  }, {
    "url": "sw-notifications.js",
    "revision": "a2f50ab5cda710495de033a214feb8e0"
  }, {
    "url": "manifest.webmanifest",
    "revision": "4ebc3b4ce560bb8c061c942ec0ea4c10"
  }], {});
  workbox.cleanupOutdatedCaches();
  workbox.registerRoute(new workbox.NavigationRoute(workbox.createHandlerBoundToURL("/index.html"), {
    denylist: [/^\/api\//, /^\/\.well-known\//, /^\/downloads\//, /^\/assets\//, /^\/src\//, /^\/node_modules\//, /^\/@/, /^\/sw\.js$/, /^\/sw-notifications\.js$/, /^\/workbox-/, /^\/sitemap\.xml$/, /^\/robots\.txt$/]
  }));
  workbox.registerRoute(/^https:\/\/fonts\.googleapis\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "google-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 15,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/fonts\.gstatic\.com\/.*/i, new workbox.CacheFirst({
    "cacheName": "gstatic-fonts-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 25,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/\/initial_data\.json(\?.*)?$/i, new workbox.NetworkFirst({
    "cacheName": "family-seed-data-cache",
    "networkTimeoutSeconds": 4,
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 4,
      maxAgeSeconds: 31536000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');
  workbox.registerRoute(/^https:\/\/.*\.(?:png|jpg|jpeg|webp|gif|svg)(\?.*)?$/i, new workbox.StaleWhileRevalidate({
    "cacheName": "external-media-cache",
    plugins: [new workbox.ExpirationPlugin({
      maxEntries: 150,
      maxAgeSeconds: 7776000
    }), new workbox.CacheableResponsePlugin({
      statuses: [0, 200]
    })]
  }), 'GET');

}));
