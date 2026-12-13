import { describe, expect, it } from "vitest";
import { parseDeviceConfig } from "./devices";
import switchConfig from "./switch-config.json";
import sensorConfig from "./sensor-config.json";

const validSwitches = [
  {
    id: 1,
    name: "Kitchen",
    commandTopic: "shellies/kitchen/relay/0/command",
    stateTopic: "shellies/kitchen/relay/0",
  },
  {
    id: 2,
    name: "Bedroom",
    commandTopic: "shellies/bedroom/relay/0/command",
    stateTopic: "shellies/bedroom/relay/0",
  },
];

const validSensors = [
  {
    id: 1,
    name: "Livingroom",
    readingTopic: "devices/livingroom/sensors/status",
  },
  {
    id: 2,
    name: "Bathroom",
    readingTopic: "devices/bathroom/sensors/status",
  },
];

const parse =
  (rawSwitches: unknown = validSwitches, rawSensors: unknown = validSensors) =>
  () =>
    parseDeviceConfig(rawSwitches, rawSensors);

describe("parseDeviceConfig with a valid configuration", () => {
  it("returns the configured switches and sensors", () => {
    expect(parse()()).toEqual({
      switches: validSwitches,
      sensors: validSensors,
    });
  });

  it("accepts an empty device list", () => {
    expect(parse([], [])()).toEqual({ switches: [], sensors: [] });
  });
});

describe("parseDeviceConfig validation", () => {
  it("rejects duplicate switch ids", () => {
    expect(
      parse([...validSwitches, { ...validSwitches[0], name: "Clone" }]),
    ).toThrow("Duplicate switch id: 1");
  });

  it("rejects duplicate sensor ids", () => {
    expect(
      parse(validSwitches, [
        ...validSensors,
        { ...validSensors[0], name: "Clone" },
      ]),
    ).toThrow("Duplicate sensor id: 1");
  });

  it.each(["commandTopic", "stateTopic"])(
    "rejects a switch with an empty %s",
    (field) => {
      expect(parse([{ ...validSwitches[0], [field]: "" }])).toThrow(
        `switch "Kitchen" (id 1) ${field}`,
      );
    },
  );

  it.each(["commandTopic", "stateTopic"])(
    "rejects a switch with a whitespace-only %s",
    (field) => {
      expect(parse([{ ...validSwitches[0], [field]: "   " }])).toThrow(
        `switch "Kitchen" (id 1) ${field}`,
      );
    },
  );

  it.each(["commandTopic", "stateTopic"])(
    "rejects a switch with a missing %s",
    (field) => {
      const { [field]: _omitted, ...incomplete } = validSwitches[0] as Record<
        string,
        unknown
      >;

      expect(parse([incomplete])).toThrow(`switch "Kitchen" (id 1) ${field}`);
    },
  );

  it("rejects a sensor with an empty readingTopic", () => {
    expect(
      parse(validSwitches, [{ ...validSensors[0], readingTopic: "" }]),
    ).toThrow('sensor "Livingroom" (id 1) readingTopic');
  });

  it("rejects a sensor with a non-string readingTopic", () => {
    expect(
      parse(validSwitches, [{ ...validSensors[0], readingTopic: 42 }]),
    ).toThrow('sensor "Livingroom" (id 1) readingTopic');
  });

  it("rejects a switch with a non-integer id", () => {
    expect(parse([{ ...validSwitches[0], id: 1.5 }])).toThrow(
      'switch "Kitchen" (id 1.5) id',
    );
  });
});

describe("the real device configuration shipped in the repo", () => {
  it("parses without a validation error", () => {
    expect(parse(switchConfig, sensorConfig)).not.toThrow();
  });
});
