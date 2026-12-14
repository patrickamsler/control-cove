import dotenv from "dotenv";
import { z } from "zod";

// Messages name the key, so "required" is enough for an unset one.
const required = () =>
  z.string({
    error: (issue) => (issue.input === undefined ? "required" : undefined),
  });

/**
 * Every setting in docs/configuration.md's server table; keep the two in step.
 *
 * This module imports nothing from the server: the logger loads it at import, so an
 * import of, say, DeviceService (which imports the logger) would be a cycle. That is
 * why the timeout default is a literal rather than DEFAULT_COMMAND_TIMEOUT_MS.
 */
const envSchema = z.object({
  MQTT_URL: required(),
  // Required even for an anonymous broker: set any value then.
  MQTT_USERNAME: required(),
  MQTT_PASSWORD: required(),
  COMMAND_TIMEOUT_MS: z.coerce.number().int().positive().default(5000),
  HTTP_PORT: z.coerce.number().int().min(1).max(65535).default(8080),
  LOG_PATH: z.string().default("logs"),
  LOG_LEVEL: z.enum(["error", "warn", "info", "debug"]).default("info"),
  MCP_ALLOWED_ORIGINS: z
    .string()
    .default("")
    .transform((value) =>
      Object.freeze(
        value
          .split(",")
          .map((entry) => entry.trim())
          .filter((entry) => entry.length > 0),
      ),
    ),
});

export type Env = Readonly<z.infer<typeof envSchema>>;

/** Thrown with one line per bad key, so a single start-up reports them all. */
export class EnvError extends Error {}

/**
 * Validates an environment (normally process.env) against the documented settings.
 * An empty value counts as unset, as it did before validation existed: `KEY=` in a
 * compose file or .env falls back to the default, or is reported as required.
 */
export function parseEnv(source: Record<string, string | undefined>): Env {
  const present = Object.fromEntries(
    Object.entries(source).filter(([, value]) => value !== ""),
  );
  const result = envSchema.safeParse(present);
  if (!result.success) {
    const lines = result.error.issues.map(
      (issue) => `  ${issue.path.join(".")}: ${issue.message}`,
    );
    throw new EnvError(`Invalid environment:\n${lines.join("\n")}`);
  }
  return Object.freeze(result.data);
}

let loaded: Env | undefined;

/**
 * Loads server/.env (real environment variables win) and validates it, once per
 * process; every later call returns the same frozen object. On a bad environment it
 * prints every bad key and exits, before anything has started.
 *
 * The logger calls this at import, so it cannot report through the logger: this is
 * the one place the server writes to the console directly.
 */
export function loadEnv(): Env {
  if (!loaded) {
    dotenv.config();
    try {
      loaded = parseEnv(process.env);
    } catch (error) {
      if (!(error instanceof EnvError)) {
        throw error;
      }
      console.error(`${error.message}\nSee docs/configuration.md.`);
      process.exit(1);
    }
  }
  return loaded;
}
