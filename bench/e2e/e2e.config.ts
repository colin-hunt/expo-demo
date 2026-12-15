import type { E2EConfig } from "e2e";
import { mobile } from "@e2e-dev/mobile";

// No agents block: the test uses locators and expect only, so no model is called.
export default {
  tests: "tests/**/*.e2e.ts",
  workers: 1,
  retries: 0,
  cache: "off",
  targets: [
    {
      name: "ios",
      engine: mobile({
        platform: "ios",
        device: process.env.SIM_UDID,
        session: "bench-e2e",
        transition: 1000,
      }),
      app: { bundleId: "lol.cloin.expodemo.preview" },
    },
  ],
} satisfies E2EConfig;
