import winston from "winston";
import DailyRotateFile from "winston-daily-rotate-file";
import { loadEnv } from "./env";

// Every server module imports this one, so this is where the environment is first
// loaded and validated.
const { LOG_PATH, LOG_LEVEL } = loadEnv();

const transports = [];

// Always on: in a container this is what `docker logs` reads.
transports.push(new winston.transports.Console());

transports.push(
  new DailyRotateFile({
    filename: `${LOG_PATH}/%DATE%.log`,
    datePattern: "YYYY-MM-DD",
    zippedArchive: false,
    maxSize: "20m",
    maxFiles: "10d",
  }),
);

const formatMeta = (meta: Record<string, unknown>): string => {
  const keys = Object.keys(meta);
  if (keys.length === 0) {
    return "";
  }
  try {
    return ` ${JSON.stringify(meta)}`;
  } catch {
    return ` [unserializable meta: ${keys.join(", ")}]`;
  }
};

const logger = winston.createLogger({
  level: LOG_LEVEL,
  format: winston.format.combine(
    winston.format.errors({ stack: true }),
    winston.format.splat(),
    winston.format.timestamp({ format: "YYYY-MM-DDTHH:mm:ss.SSSZ" }), // Custom timestamp format
    winston.format.printf(({ timestamp, level, message, ...meta }) => {
      return `[${timestamp}] ${level.toUpperCase()}: [Server] ${message}${formatMeta(meta)}`;
    }),
  ),
  transports,
});

export default logger;
