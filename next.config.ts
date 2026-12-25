import { securityHeaders } from "./src/lib/security-headers";
import type { NextConfig } from "next";

const cors = [
  { key: "Access-Control-Allow-Origin", value: "*" },
  { key: "Access-Control-Allow-Methods", value: "GET, OPTIONS" },
  { key: "Access-Control-Allow-Headers", value: "Content-Type" },
];

const nextConfig: NextConfig = {
  async rewrites() {
    // Partner-network URLs published in links.json and agent-manifest.json resolve to the network files.
    return [
      { source: "/caretaker_checkin", destination: "/caretaker_checkin.network.json" },
      { source: "/care_glossary", destination: "/care_glossary.network.json" },
    ];
  },
  async headers() {
    return [
      { source: "/:path*", headers: securityHeaders },
      { source: "/agent-manifest.json", headers: cors },
      { source: "/links.json", headers: cors },
      { source: "/agent-mcp.json", headers: cors },
      { source: "/caretaker_checkin.network.json", headers: cors },
      { source: "/care_glossary.network.json", headers: cors },
      { source: "/caretaker_checkin", headers: cors },
      { source: "/care_glossary", headers: cors },
    ];
  },
};

export default nextConfig;
