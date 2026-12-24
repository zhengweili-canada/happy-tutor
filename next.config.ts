import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Produces a self-contained server bundle for the Docker image / App Runner.
  output: "standalone",
  // These packages ship native or worker code that should not be bundled.
  serverExternalPackages: ["unpdf", "mammoth", "bcryptjs"],
};

export default nextConfig;
