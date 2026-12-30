import { readFileSync } from 'node:fs'
import { defineConfig } from 'vite'

const library = JSON.parse(readFileSync('supabase/functions/api/deno.json', 'utf8')).imports['@supabase/supabase-js']

// The Edge Function in one short file, without the Supabase library. Two versions of the same code:
//   dist-functions/dashboard/index.js  to paste in the Supabase dashboard; Supabase downloads the library
//   dist-functions/api/                for Kubernetes: the library sits next to it, no Internet needed to start
export default defineConfig(({ mode }) => {
  const dashboard = mode === 'dashboard'
  return {
    publicDir: false,
    ssr: { noExternal: true, external: dashboard ? ['@supabase/supabase-js'] : [], target: 'webworker' },
    build: {
      ssr: 'supabase/functions/api/index.js',
      outDir: dashboard ? 'dist-functions/dashboard' : 'dist-functions/api',
      minify: false,
      target: 'es2022',
      rollupOptions: {
        output: {
          entryFileNames: 'index.js',
          chunkFileNames: '[name].js',
          ...(dashboard
            ? { codeSplitting: false, paths: { '@supabase/supabase-js': library } }
            : { codeSplitting: { groups: [{ name: 'supabase-js', test: /node_modules|rolldown.runtime/ }] } }),
        },
      },
    },
  }
})
