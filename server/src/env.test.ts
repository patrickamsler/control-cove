import dotenv from "dotenv";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { parseEnv } from "./env";

vi.mock("dotenv", () => ({ default: { config: vi.fn() } }));

const required = {
  MQTT_URL: "mqtt://broker:1883",
  MQTT_USERNAME: "cove",
  MQTT_PASSWORD: "secret",
};

describe("parseEnv", () => {
  it("applies every documented default when only the required keys are set", () => {
    expect(parseEnv(required)).toEqual({
      MQTT_URL: "mqtt://broker:1883",
      MQTT_USERNAME: "cove",
      MQTT_PASSWORD: "secret",
      COMMAND_TIMEOUT_MS: 5000,
      HTTP_PORT: 8080,
      LOG_PATH: "logs",
      LOG_LEVEL: "info",
      MCP_ALLOWED_ORIGINS: [],
    });
  });

  describe.each(["MQTT_URL", "MQTT_USERNAME", "MQTT_PASSWORD"])(
    "when %s is missing",
    (key) => {
      it("refuses an unset value, naming the key", () => {
        expect(() => parseEnv({ ...required, [key]: undefined })).toThrow(
          new RegExp(`${key}: required`),
        );
      });

      it("refuses an empty value, naming the key", () => {
        expect(() => parseEnv({ ...required, [key]: "" })).toThrow(
          new RegExp(`${key}: required`),
        );
      });
    },
  );

  it.each([
    ["HTTP_PORT", "abc"],
    ["HTTP_PORT", "3001.5"],
    ["HTTP_PORT", "70000"],
    ["COMMAND_TIMEOUT_MS", "soon"],
    ["COMMAND_TIMEOUT_MS", "-1"],
    ["LOG_LEVEL", "verbose"],
  ])("refuses %s=%s, naming the key", (key, value) => {
    expect(() => parseEnv({ ...required, [key]: value })).toThrow(
      new RegExp(`^  ${key}: `, "m"),
    );
  });

  it("names every bad key in one message", () => {
    expect(() =>
      parseEnv({
        MQTT_USERNAME: "cove",
        MQTT_PASSWORD: "secret",
        HTTP_PORT: "abc",
      }),
    ).toThrow(/MQTT_URL: required[\s\S]*HTTP_PORT: /);
  });

  it("reads set values and splits the MCP origins into a list", () => {
    expect(
      parseEnv({
        ...required,
        COMMAND_TIMEOUT_MS: "2500",
        HTTP_PORT: "3001",
        LOG_PATH: "/var/log/control-cove",
        LOG_LEVEL: "debug",
        MCP_ALLOWED_ORIGINS: " cove.lan, ,192.168.1.5 ",
      }),
    ).toMatchObject({
      COMMAND_TIMEOUT_MS: 2500,
      HTTP_PORT: 3001,
      LOG_PATH: "/var/log/control-cove",
      LOG_LEVEL: "debug",
      MCP_ALLOWED_ORIGINS: ["cove.lan", "192.168.1.5"],
    });
  });
});

describe("loadEnv", () => {
  const originalEnv = process.env;

  // env.ts caches its result at module level, so each case imports a fresh copy.
  const freshLoadEnv = async () => {
    vi.resetModules();
    return (await import("./env.js")).loadEnv;
  };

  beforeEach(() => {
    process.env = { ...required };
    vi.mocked(dotenv.config).mockClear();
  });

  afterEach(() => {
    process.env = originalEnv;
    vi.restoreAllMocks();
  });

  it("loads dotenv once and returns the same frozen object on every call", async () => {
    const loadEnv = await freshLoadEnv();

    const first = loadEnv();
    const second = loadEnv();

    expect(second).toBe(first);
    expect(Object.isFrozen(first)).toBe(true);
    expect(dotenv.config).toHaveBeenCalledTimes(1);
  });

  it("validates what dotenv put into process.env", async () => {
    vi.mocked(dotenv.config).mockImplementationOnce(() => {
      process.env.HTTP_PORT = "3001";
      return { parsed: {} };
    });
    const loadEnv = await freshLoadEnv();

    expect(loadEnv()).toMatchObject({ HTTP_PORT: 3001, MQTT_USERNAME: "cove" });
  });

  it("reports every bad key and exits with code 1", async () => {
    process.env = { ...required, MQTT_URL: "", HTTP_PORT: "abc" };
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const exit = vi
      .spyOn(process, "exit")
      .mockImplementation((() => undefined) as never);
    const loadEnv = await freshLoadEnv();

    loadEnv();

    expect(error).toHaveBeenCalledTimes(1);
    const message = String(error.mock.calls[0][0]);
    expect(message).toMatch(/Invalid environment:/);
    expect(message).toMatch(/MQTT_URL: required/);
    expect(message).toMatch(/HTTP_PORT: /);
    expect(message).toMatch(/See docs\/configuration\.md\./);
    expect(exit).toHaveBeenCalledWith(1);
  });

  it("rethrows an unexpected error instead of exiting", async () => {
    vi.mocked(dotenv.config).mockImplementationOnce(() => {
      throw new Error("disk on fire");
    });
    const exit = vi
      .spyOn(process, "exit")
      .mockImplementation((() => undefined) as never);
    const loadEnv = await freshLoadEnv();

    expect(() => loadEnv()).toThrow("disk on fire");
    expect(exit).not.toHaveBeenCalled();
  });
});
