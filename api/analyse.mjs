/* Vercel entry point for the screenshot auto analysis.
   The handler itself lives in netlify/functions/analyse.mjs so the same
   code runs on either host. Served at /api/analyse. */
import handler from "../netlify/functions/analyse.mjs";

export default { fetch: handler };
