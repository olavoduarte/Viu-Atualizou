import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { resolve } from "node:path";
import { createClient } from "@supabase/supabase-js";

function required(name) {
  const value = process.env[name]?.trim();
  if (!value) throw new Error(`Defina ${name} no ambiente do script.`);
  return value;
}

const input = process.argv[2];
if (!input) {
  throw new Error(
    "Uso: npm run import:legacy -- caminho/para/backup-localStorage.json",
  );
}

const absolutePath = resolve(input);
const serialized = await readFile(absolutePath, "utf8");
let payload;
try {
  payload = JSON.parse(serialized);
} catch {
  throw new Error("O arquivo informado não contém JSON válido.");
}

if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
  throw new Error("O backup precisa ser um objeto JSON do Viu? Atualizou.");
}

const idempotencyKey = createHash("sha256")
  .update(JSON.stringify(payload))
  .digest("hex");
const supabase = createClient(
  required("SUPABASE_URL"),
  required("SUPABASE_SERVICE_ROLE_KEY"),
  { auth: { autoRefreshToken: false, persistSession: false } },
);

const { data, error } = await supabase.rpc("import_legacy_state", {
  p_source: "admin-cli",
  p_idempotency_key: idempotencyKey,
  p_payload: payload,
  p_requested_by: null,
});
if (error) throw error;

process.stdout.write(
  `Importação idempotente concluída (${idempotencyKey}).\n${JSON.stringify(data, null, 2)}\n`,
);
