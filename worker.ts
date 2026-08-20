// OpenNext owns the HTTP application. This thin entrypoint keeps the generated
// worker isolated from the project source without modifying `.open-next`.
// @ts-ignore OpenNext generates this module during the Cloudflare build.
import nextWorker from './.open-next/worker.js';

type AppWorker = {
  fetch(request: Request, env: CloudflareEnv, ctx: ExecutionContext): Response | Promise<Response>;
};

const app = nextWorker as AppWorker;

const worker = {
  fetch(request: Request, env: CloudflareEnv, ctx: ExecutionContext) {
    return app.fetch(request, env, ctx);
  },
};

export default worker;
