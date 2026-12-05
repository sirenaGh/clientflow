import { randomBytes } from "node:crypto";
import { appendFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
if (
  process.env.CI !== "true" ||
  !process.env.GITHUB_ENV ||
  !process.env.MYSQL_CONTAINER
)
  throw new Error("This helper is only for the isolated CI MySQL service");
const random = () => randomBytes(32).toString("hex");
const password = random(),
  rootPassword = random();
const result = spawnSync(
  "docker",
  ["exec", "-i", process.env.MYSQL_CONTAINER, "mysql", "--user=root"],
  {
    input: `CREATE USER 'clientflow_ci'@'%' IDENTIFIED BY '${password}'; GRANT ALL ON clientflow_test.* TO 'clientflow_ci'@'%'; CREATE DATABASE clientflow_demo_pristine_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; GRANT ALL ON clientflow_demo_pristine_test.* TO 'clientflow_ci'@'%'; CREATE DATABASE clientflow_demo_format_test CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci; GRANT ALL ON clientflow_demo_format_test.* TO 'clientflow_ci'@'%'; DROP USER IF EXISTS 'root'@'%'; ALTER USER 'root'@'localhost' IDENTIFIED BY '${rootPassword}';`,
    encoding: "utf8",
  },
);
if (result.status !== 0)
  throw new Error("Isolated CI database provisioning failed");
// The new image check connects before other test migrations. Verify cold
// SHA-2 auth, then establish its cache over the container's secure Unix socket.
// Do not enable public-key retrieval on the plaintext loopback test link.
const { default: mariadb } = await import("mariadb");
const connectionOptions = {
  host: "127.0.0.1",
  port: 3306,
  user: "clientflow_ci",
  password,
  allowPublicKeyRetrieval: false,
};
async function closeConnection(connection) {
  if (!connection) return;
  try {
    await connection.end();
  } catch {
    throw new Error(
      "Isolated CI authentication disconnect failed; details suppressed",
    );
  }
}
let cold;
let coldFailed = false,
  expectedRsaFailure = false;
try {
  cold = await mariadb.createConnection(connectionOptions);
  console.log("Isolated CI account cold authentication already available.");
} catch (error) {
  coldFailed = true;
  expectedRsaFailure = error?.errno === 45044;
} finally {
  await closeConnection(cold);
}
if (coldFailed && !expectedRsaFailure)
  throw new Error(
    "Unexpected isolated CI authentication failure; details suppressed",
  );
if (expectedRsaFailure)
  console.log(
    "Isolated CI cold authentication requires RSA trust (45044); key retrieval remains disabled.",
  );
const socket = spawnSync(
  "docker",
  [
    "exec",
    "--env",
    "MYSQL_PWD",
    process.env.MYSQL_CONTAINER,
    "mysql",
    "--no-defaults",
    "--no-login-paths",
    "--protocol=SOCKET",
    "--user=clientflow_ci",
    "--batch",
    "--skip-column-names",
    "--execute=SELECT 1",
  ],
  { env: { ...process.env, MYSQL_PWD: password }, encoding: "utf8" },
);
if (socket.status !== 0 || socket.stdout.trim() !== "1")
  throw new Error(
    "Isolated CI Unix-socket authentication failed; details suppressed",
  );
let verified;
try {
  verified = await mariadb.createConnection(connectionOptions);
  const rows = await verified.query("SELECT 1 AS ready");
  if (rows[0]?.ready !== 1) throw new Error("Unexpected readiness result");
} catch {
  throw new Error(
    "Isolated CI loopback authentication failed; details suppressed",
  );
} finally {
  await closeConnection(verified);
}
console.log(
  "Isolated CI account authenticated over Unix socket and verified on loopback; no CRM data created.",
);
const env = {
  DATABASE_URL: `mysql://clientflow_ci:${password}@127.0.0.1:3306/clientflow_unused`,
  TEST_DATABASE_URL: `mysql://clientflow_ci:${password}@127.0.0.1:3306/clientflow_test`,
  DEMO_TEST_DATABASE_URL: `mysql://clientflow_ci:${password}@127.0.0.1:3306/clientflow_demo_pristine_test`,
  DEMO_FORMAT_DATABASE_URL: `mysql://clientflow_ci:${password}@127.0.0.1:3306/clientflow_demo_format_test`,
  SESSION_SECRET: random(),
  SEED_ADMIN_PASSWORD: random(),
  SEED_SALES_ONE_PASSWORD: random(),
  SEED_SALES_TWO_PASSWORD: random(),
};
for (const [key, value] of Object.entries(env)) {
  // GitHub's masking command registers secrets before subsequent steps can log them.
  process.stdout.write(`::add-mask::${value}\n`);
  appendFileSync(process.env.GITHUB_ENV, `${key}=${value}\n`);
}
process.stdout.write(`::add-mask::${password}\n`);
console.log(
  "Ephemeral CI credentials configured for the isolated test database.",
);
