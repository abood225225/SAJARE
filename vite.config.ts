import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import path from 'path';
import { defineConfig } from 'vite';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig(() => {
  return {
    base: '/',
    plugins: [
      react(),
      tailwindcss(),
      {
        name: 'same-origin-assets-no-anonymous-cors',
        enforce: 'post' as const,
        transformIndexHtml(html: string) {
          return html
            .replace(/(<(?:script|link)\b[^>]*?)\s+crossorigin(?:=(?:"anonymous"|'anonymous'|""|''))?(?=[^>]*?\b(?:src|href)="\/assets\/)/gi, '$1')
            .replace(/(<(?:script|link)\b[^>]*?\b(?:src|href)="\/assets\/[^>]*?)\s+crossorigin(?:=(?:"anonymous"|'anonymous'|""|''))?/gi, '$1');
        },
      },
      VitePWA({
        registerType: 'prompt',
        injectRegister: false,
        includeAssets: [
          'icon.svg',
          'apple-touch-icon.png',
          'pwa-192x192.png',
          'pwa-512x512.png',
          'pwa-maskable-512x512.png',
          'screenshot-mobile.png',
          'screenshot-desktop.png',
          'og-image.jpg',
          'sw-notifications.js',
        ],
        manifest: {
          id: '/',
          name: 'شجره‌نامه خانوادگی صدیقی کاریان',
          short_name: 'شجره صدیقی',
          description: 'سامانه جامع و درختواره آنلاین و آفلاین شجره‌نامه خاندان بزرگ صدیقی و مشایخ کاریان',
          theme_color: '#122e23',
          background_color: '#122e23',
          display: 'standalone',
          display_override: ['standalone', 'minimal-ui'],
          start_url: '/',
          scope: '/',
          dir: 'rtl',
          lang: 'fa',
          orientation: 'any',
          prefer_related_applications: false,
          categories: ['lifestyle', 'books', 'education'],
          icons: [
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
            {
              src: '/icon.svg',
              sizes: '512x512',
              type: 'image/svg+xml',
              purpose: 'any',
            },
          ],
          shortcuts: [
            {
              name: 'درختواره شجره‌نامه',
              short_name: 'درختواره',
              description: 'مشاهده مستقیم درختواره تعاملی خاندان',
              url: '/',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
            {
              name: 'گزارش‌ها و تاریخچه',
              short_name: 'گزارش‌ها',
              description: 'مشاهده آمار نسل‌ها و پیشینه تاریخی خاندان',
              url: '/?tab=reports',
              icons: [{ src: '/pwa-192x192.png', sizes: '192x192', type: 'image/png' }],
            },
          ],
          screenshots: [
            {
              src: '/screenshot-mobile.png',
              sizes: '540x960',
              type: 'image/png',
              form_factor: 'narrow',
              label: 'نمای موبایل درختواره شجره‌نامه صدیقی کاریان',
            },
            {
              src: '/screenshot-desktop.png',
              sizes: '1280x720',
              type: 'image/png',
              form_factor: 'wide',
              label: 'نمای دسکتاپ درختواره شجره‌نامه صدیقی کاریان',
            },
          ],
        },
        workbox: {
          globPatterns: ['**/*.{js,css,html,ico,png,svg,jpg,woff,woff2,json}'],
          globIgnores: ['**/sitemap.xml', '**/robots.txt', '**/app-version.json', '**/initial_data.json', '**/.well-known/**'],
          importScripts: ['/sw-notifications.js'],
          maximumFileSizeToCacheInBytes: 14 * 1024 * 1024,
          cleanupOutdatedCaches: true,
          navigateFallback: '/index.html',
          navigateFallbackDenylist: [
            /^\/api\//,
            /^\/\.well-known\//,
            /^\/downloads\//,
            /^\/assets\//,
            /^\/src\//,
            /^\/node_modules\//,
            /^\/@/,
            /^\/sw\.js$/,
            /^\/sw-notifications\.js$/,
            /^\/workbox-/,
            /^\/sitemap\.xml$/,
            /^\/robots\.txt$/,
          ],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 15,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 25,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /\/initial_data\.json(\?.*)?$/i,
              handler: 'NetworkFirst',
              options: {
                cacheName: 'family-seed-data-cache',
                networkTimeoutSeconds: 4,
                expiration: {
                  maxEntries: 4,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/.*\.(?:png|jpg|jpeg|webp|gif|svg)(\?.*)?$/i,
              handler: 'StaleWhileRevalidate',
              options: {
                cacheName: 'external-media-cache',
                expiration: {
                  maxEntries: 150,
                  maxAgeSeconds: 60 * 60 * 24 * 90,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    resolve: {
      alias: {
        '@': path.resolve(__dirname, '.'),
        'react': path.resolve(__dirname, 'node_modules/react'),
        'react-dom': path.resolve(__dirname, 'node_modules/react-dom'),
      },
      dedupe: ['react', 'react-dom'],
    },
    optimizeDeps: {
      include: [
        'react',
        'react-dom',
        'react-dom/client',
        'react/jsx-runtime',
        'react/jsx-dev-runtime',
        'firebase/app',
        'firebase/auth',
        'firebase/firestore',
        'leaflet',
        'lucide-react',
        'recharts',
        'qrcode',
        'lz-string',
        'dom-to-image',
        'html2canvas',
        'jspdf',
        'motion'
      ],
    },
    build: {
      outDir: 'dist',
      assetsDir: 'assets',
      minify: 'esbuild' as const,
      cssMinify: true,
      sourcemap: false,
      modulePreload: {
        polyfill: false,
      },
      target: ['es2018', 'chrome79', 'safari13', 'firefox78', 'edge79'],
      chunkSizeWarningLimit: 2000,
      rollupOptions: {
        output: {
          entryFileNames: 'assets/[name]-[hash].js',
          chunkFileNames: 'assets/[name]-[hash].js',
          assetFileNames: 'assets/[name]-[hash].[ext]',
          manualChunks(id) {
            if (!id.includes('node_modules')) return;
            if (id.includes('/react/') || id.includes('/react-dom/') || id.includes('/scheduler/')) {
              return 'vendor-react';
            }
            if (id.includes('/firebase/') || id.includes('/@firebase/')) {
              return 'vendor-firebase';
            }
            if (id.includes('/recharts/') || id.includes('/d3-') || id.includes('/victory-vendor/')) {
              return 'vendor-charts';
            }
            if (id.includes('/leaflet/')) {
              return 'vendor-leaflet';
            }
            if (id.includes('/html2canvas/') || id.includes('/dom-to-image/')) {
              return 'vendor-export';
            }
            if (id.includes('/motion/') || id.includes('/framer-motion/')) {
              return 'vendor-motion';
            }
            if (id.includes('/lucide-react/')) {
              return 'vendor-icons';
            }
          },
        },
      },
    },
    server: {
      hmr: false,
      allowedHosts: true,
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
