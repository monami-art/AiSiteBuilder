import 'dotenv/config'; // This must be the very first line
import { defineConfig, env } from 'prisma/config';

export default defineConfig({
  datasource: {
    // For Neon, the CLI (migrations) MUST use the Direct URL
    url: env('DIRECT_URL'),
  },
});