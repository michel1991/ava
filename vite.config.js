import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

// base './' : le site fonctionne aussi bien à la racine d'un domaine que dans un sous-dossier.
export default defineConfig({
  base: './',
  plugins: [react(), tailwindcss()],
  // Ne pas calculer la taille gzip de chaque fichier (dont le moteur IA de 15 Mo) : build plus rapide et moins gourmand en mémoire.
  // Cartes de source : les erreurs signalées désignent la vraie ligne de code (le projet est libre, rien à cacher).
  build: { reportCompressedSize: false, sourcemap: true },
  test: { include: ['tests/*.test.js'] },
})
