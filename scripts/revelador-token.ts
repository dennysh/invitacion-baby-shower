import { randomBytes, createHash } from "node:crypto";
const slug = process.argv[2];
if (!slug || !/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) { console.error("Uso: npm run revelador:token -- <slug>"); process.exit(1); }
const token = randomBytes(32).toString("hex");
console.log(`REVEAL_TOKEN_HASH_${slug.replaceAll("-","_").toUpperCase()}=${createHash("sha256").update(token).digest("hex")}`);
console.log(`/es/${slug}/revelar#${token}`);
