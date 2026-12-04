import { defineConfig, loadEnv, type Plugin } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';
import { fileURLToPath } from 'node:url';

/** حقن سياسة CSP في index.html مقيدة بعنوان مشروع Supabase */
function cspPlugin(supabaseUrl: string): Plugin {
  return {
    name: 'inject-csp',
    transformIndexHtml(html, ctx) {
      if (ctx.server) return html; // بيئة التطوير تحتاج HMR
      const sb = supabaseUrl ? new URL(supabaseUrl).origin : '';
      const ws = sb.replace(/^http/, 'ws');
      const csp = [
        "default-src 'self'",
        "script-src 'self'",
        "style-src 'self' 'unsafe-inline'",
        `img-src 'self' data: blob: ${sb}`,
        `media-src 'self' blob: ${sb}`,
        "font-src 'self' data:",
        `connect-src 'self' ${sb} ${ws}`,
        `frame-src 'self' blob: ${sb}`,
        "object-src 'none'",
        "base-uri 'self'",
        "form-action 'self'",
      ].join('; ');
      return html.replace('<!--CSP-->', `<meta http-equiv="Content-Security-Policy" content="${csp}" />`);
    },
  };
}

export default defineConfig(({ mode }) => {
  const env = loadEnv(mode, process.cwd(), '');
  // نفس متغيرات Render للخادم والواجهة: SUPABASE_URL و SUPABASE_ANON_KEY (المفتاح العام فقط)
  const supabaseUrl = env.VITE_SUPABASE_URL || env.SUPABASE_URL || '';
  const anonKey = env.VITE_SUPABASE_ANON_KEY || env.SUPABASE_ANON_KEY || '';
  return {
    plugins: [react(), tailwindcss(), cspPlugin(supabaseUrl)],
    define: {
      'import.meta.env.VITE_SUPABASE_URL': JSON.stringify(supabaseUrl),
      'import.meta.env.VITE_SUPABASE_ANON_KEY': JSON.stringify(anonKey),
    },
    server: { proxy: { '/api': 'http://localhost:3000' } },
    resolve: { alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) } },
    build: {
      target: 'es2022',
      sourcemap: false,
      // التقسيم التلقائي: مكتبات PDF وExcel والرسوم تُحمّل عند الحاجة فقط (dynamic import)
      chunkSizeWarningLimit: 1000,
    },
  };
});
