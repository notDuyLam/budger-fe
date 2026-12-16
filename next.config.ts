import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // dev:staging build vào thư mục riêng: build của test E2E không ghi đè lên app staging đang chạy.
  distDir: process.env.NEXT_DIST_DIR || ".next",
};

export default nextConfig;
