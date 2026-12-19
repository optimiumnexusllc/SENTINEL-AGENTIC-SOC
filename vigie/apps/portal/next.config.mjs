/** @type {import('next').NextConfig} */
const nextConfig = {
  reactStrictMode: true,
  poweredByHeader: false,
  // L'URL de l'API (interne au cluster) est lue côté serveur à l'exécution.
  // Aucune donnée tenant ne transite par la configuration de build.
  output: 'standalone',
};

export default nextConfig;
