import { cpSync, existsSync, mkdirSync, readFileSync, readdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { createRequire } from "node:module";

const standaloneRoot = join(process.cwd(), ".next/standalone/node_modules");

const packages = [
  "ws",
  "next-auth",
  "bcryptjs",
  "nodemailer",
  "zod",
  "clsx",
  "tailwind-merge",
  "@auth/core",
  "@panva/hkdf",
  "jose",
  "oauth4webapi",
  "preact",
  "preact-render-to-string",
  "@aws-sdk/client-s3",
  "@aws-sdk/s3-request-presigner",
];

const requireRoots = [
  join(process.cwd(), "package.json"),
  join(process.cwd(), "node_modules/next-auth/package.json"),
];

function resolvePackageDir(spec) {
  for (const rootFile of requireRoots) {
    if (!existsSync(rootFile)) {
      continue;
    }
    const require = createRequire(rootFile);
    try {
      const entry = require.resolve(spec);
      let dir = dirname(entry);
      const root = process.cwd();
      while (dir.startsWith(root) && dir !== root) {
        const pkgPath = join(dir, "package.json");
        if (existsSync(pkgPath)) {
          const pkg = JSON.parse(readFileSync(pkgPath, "utf8"));
          if (pkg.name === spec) {
            return dir;
          }
        }
        dir = dirname(dir);
      }
    } catch {
      // try next require root
    }
  }
  const fromPnpm = findPackageInPnpmStore(spec);
  if (fromPnpm) {
    return fromPnpm;
  }
  throw new Error(`Could not resolve package directory for ${spec}`);
}

function findPackageInPnpmStore(spec) {
  const pnpmDir = join(process.cwd(), "node_modules/.pnpm");
  if (!existsSync(pnpmDir)) {
    return null;
  }
  const prefix = `${spec.replace("/", "+")}@`;
  for (const entry of readdirSync(pnpmDir)) {
    if (!entry.startsWith(prefix)) {
      continue;
    }
    const candidate = join(pnpmDir, entry, "node_modules", ...spec.split("/"));
    if (existsSync(join(candidate, "package.json"))) {
      return candidate;
    }
  }
  return null;
}

for (const spec of packages) {
  let src;
  try {
    src = resolvePackageDir(spec);
  } catch (error) {
    console.warn(`[sync-standalone-runtime-deps] skip ${spec}: ${error.message}`);
    continue;
  }
  const dest = join(standaloneRoot, ...spec.split("/"));
  if (existsSync(dest)) {
    continue;
  }
  mkdirSync(dirname(dest), { recursive: true });
  cpSync(src, dest, { recursive: true });
  console.info(`[sync-standalone-runtime-deps] copied ${spec}`);
}
