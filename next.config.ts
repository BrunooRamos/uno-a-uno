import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  cacheComponents: true,
  partialPrefetching: true,
  // Ir y venir entre pestañas es inmediato. Toda acción propia vacía esta memoria (ver `alDia` en acciones.ts).
  experimental: { staleTimes: { dynamic: 30 } },
};

export default nextConfig;
