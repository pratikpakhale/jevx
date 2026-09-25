import tailwindcss from '@tailwindcss/vite';
import { defineConfig } from 'wxt';

export default defineConfig({
  // Visible in the OS file picker, unlike the default .output (Load unpacked → dist/chrome-mv3).
  outDir: 'dist',
  modules: ['@wxt-dev/module-react', '@wxt-dev/auto-icons'],
  autoIcons: {
    baseIconPath: 'assets/icon.svg',
    sizes: [128, 96, 48, 32, 16],
  },
  vite: () => ({
    plugins: [tailwindcss()],
    // Extension pages load from the local package, so preloading gains nothing, and Chrome
    // rejects the preloads ("cross-world extension resource mismatch") and fetches twice.
    build: { modulePreload: false },
  }),
  manifest: {
    name: 'JevX',
    description: 'Hides what you don’t want on your X timeline, judged by TypeSafe’s Jev model with your own key.',
    permissions: ['storage', 'unlimitedStorage'],
    host_permissions: ['https://api.typesafe.ai/*'],
    action: { default_title: 'JevX' },
  },
});
