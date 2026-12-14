import { describe, expect, it } from "vitest";
import { parseEnv } from "./env";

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
