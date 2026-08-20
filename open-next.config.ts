import { defineCloudflareConfig } from "@opennextjs/cloudflare";

// Keep the runtime adapter deliberately minimal. Bindings are declared in
// wrangler.jsonc and will be consumed as each Node-only service is migrated.
export default defineCloudflareConfig({});
