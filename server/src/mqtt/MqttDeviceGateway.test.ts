import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DeviceService } from "../domain/DeviceService";
import { MqttDeviceGateway, readBrokerSettings } from "./MqttDeviceGateway";
import { testDeviceConfig, testFan, testLamp } from "../test/fixtures";
import {
  RECONNECT_TIMEOUT,
  startTestBroker,
  TestBroker,
} from "../test/mqttBroker";
import logger from "../logger";

const deviceTopics = [
  "devices/livingroom/sensors/status",
  "devices/bathroom/sensors/status",
  "shellies/lamp/relay/0",
  "shellies/fan/relay/0",
];

let broker: TestBroker;
let gateway: MqttDeviceGateway;
let deviceService: DeviceService;

const startGateway = () => {
  gateway = new MqttDeviceGateway(
    { url: broker.url, username: "cove", password: "secret" },
    testDeviceConfig,
  );
  deviceService = new DeviceService(testDeviceConfig, gateway);
  gateway.start(deviceService);
};

beforeEach(async () => {
  // logger is mocked once for the whole run (src/test/setup.ts), so clear the
  // calls earlier tests left on it.
  vi.clearAllMocks();
  broker = await startTestBroker();
  startGateway();
  await broker.untilSubscribed(deviceTopics);
});

afterEach(async () => {
  await gateway.close();
  await broker.stop();
});

// Leaves the broker down and starts a fresh gateway against it.
const restartGatewayWithBrokerDown = async () => {
  await gateway.close();
  await broker.stop();
  startGateway();
};

// Messages from one broker reach the gateway in order, so once a Reading sent
// afterwards on another topic has arrived, the message before it was handled.
const publishAndAwaitHandled = async (topic: string, message: string) => {
  await broker.publish(topic, message);
  await broker.publish(
    "devices/bathroom/sensors/status",
    '{"temperature":5,"humidity":5}',
  );
  await vi.waitFor(() =>
    expect(deviceService.getSensor(2)).toMatchObject({ temperature: 5 }),
  );
};

const untilPublished = (topic: string, message: string) =>
  vi.waitFor(
    () => expect(broker.published).toContainEqual({ topic, message }),
    RECONNECT_TIMEOUT,
  );

const untilSwitchState = (id: number, state: boolean) =>
  vi.waitFor(() =>
    expect(deviceService.getSwitch(id)).toMatchObject({ state }),
  );

const untilConnectionErrorLogged = () =>
  vi.waitFor(
    () =>
      expect(logger.error).toHaveBeenCalledWith(
        expect.stringMatching(/^MQTT connection error/),
      ),
    RECONNECT_TIMEOUT,
  );

describe("subscriptions", () => {
  it("subscribes to exactly the configured sensor and switch topics", () => {
    expect(broker.subscriptions().sort()).toEqual([...deviceTopics].sort());
  });

  it("ignores messages on topics no device is configured for", async () => {
    await publishAndAwaitHandled("devices/garage/sensors/status", "{}");

    expect(deviceService.getSensor(1)).toEqual({
      id: 1,
      name: "Test Livingroom",
    });
  });
});

describe("sensor payloads", () => {
  it("applies a valid Reading to the device service", async () => {
    await broker.publish(
      "devices/livingroom/sensors/status",
      '{"temperature":21.5,"humidity":48}',
    );

    await vi.waitFor(() =>
      expect(deviceService.getSensor(1)).toEqual({
        id: 1,
        name: "Test Livingroom",
        temperature: 21.5,
        humidity: 48,
      }),
    );
  });

  it("keeps the reported device_id server-internal, off the DTO", async () => {
    await publishAndAwaitHandled(
      "devices/livingroom/sensors/status",
      '{"device_id":"A001","temperature":20,"humidity":40}',
    );

    expect(deviceService.getSensorReading(1)).toEqual({
      temperature: 20,
      humidity: 40,
      hardwareId: "A001",
    });
    expect(deviceService.getSensor(1)).toEqual({
      id: 1,
      name: "Test Livingroom",
      temperature: 20,
      humidity: 40,
    });
  });

  it("falls back to the topic when the device reports no device_id", async () => {
    await publishAndAwaitHandled(
      "devices/livingroom/sensors/status",
      '{"temperature":20,"humidity":40}',
    );

    expect(deviceService.getSensorReading(1)?.hardwareId).toBe(
      "devices/livingroom/sensors/status",
    );
  });

  it("keeps a valid Reading when the device_id is not a string", async () => {
    await publishAndAwaitHandled(
      "devices/livingroom/sensors/status",
      '{"device_id":42,"temperature":20,"humidity":40}',
    );

    expect(deviceService.getSensorReading(1)).toEqual({
      temperature: 20,
      humidity: 40,
      hardwareId: "devices/livingroom/sensors/status",
    });
  });

  it.each([
    ["malformed JSON", "not json"],
    ["a non-object payload", "42"],
    ["a non-numeric temperature", '{"temperature":"warm","humidity":48}'],
    ["a missing humidity", '{"temperature":21.5}'],
  ])("drops %s and keeps the last good Reading", async (_label, message) => {
    await broker.publish(
      "devices/livingroom/sensors/status",
      '{"temperature":21.5,"humidity":48}',
    );
    await publishAndAwaitHandled("devices/livingroom/sensors/status", message);

    expect(deviceService.getSensor(1)).toEqual({
      id: 1,
      name: "Test Livingroom",
      temperature: 21.5,
      humidity: 48,
    });
  });
});

describe("switch payloads", () => {
  it.each([
    ["on", true],
    ["off", false],
  ])('maps the payload "%s" to State %s', async (message, expected) => {
    await publishAndAwaitHandled("shellies/lamp/relay/0", message);

    expect(deviceService.getSwitch(10)).toEqual({
      id: 10,
      name: "Test Lamp",
      state: expected,
    });
  });

  it("ignores an unexpected payload instead of treating it as off", async () => {
    await broker.publish("shellies/lamp/relay/0", "on");
    await publishAndAwaitHandled("shellies/lamp/relay/0", "toggle");

    expect(deviceService.getSwitch(10)).toEqual({
      id: 10,
      name: "Test Lamp",
      state: true,
    });
  });
});

describe("Commands", () => {
  it('publishes "on" to the command topic of the addressed Switch', async () => {
    gateway.sendSwitchCommand(testLamp, true);

    await untilPublished("shellies/lamp/relay/0/command", "on");
  });

  it('publishes "off" when the requested State is off', async () => {
    gateway.sendSwitchCommand(testFan, false);

    await untilPublished("shellies/fan/relay/0/command", "off");
    expect(broker.published).toEqual([
      { topic: "shellies/fan/relay/0/command", message: "off" },
    ]);
  });

  it("is reached through DeviceService.commandSwitch", async () => {
    void deviceService.commandSwitch(10, true);

    await untilPublished("shellies/lamp/relay/0/command", "on");
  });
});

describe("the broker connection", () => {
  it("refuses a second start", () => {
    expect(() => gateway.start(deviceService)).toThrow("already started");
  });

  it("connects with the configured username and password", () => {
    expect(broker.credentials).toEqual([
      { username: "cove", password: "secret" },
    ]);
  });

  it("restores every subscription after the broker restarts", async () => {
    await broker.stop();
    await broker.resume();
    await broker.untilSubscribed(deviceTopics);

    await broker.publish("shellies/fan/relay/0", "on");

    await untilSwitchState(20, true);
  });

  it("subscribes once a broker that was down at start comes up", async () => {
    await restartGatewayWithBrokerDown();

    await broker.resume();
    await broker.untilSubscribed(deviceTopics);
    await broker.publish("shellies/fan/relay/0", "on");

    await untilSwitchState(20, true);
  });

  it("logs a connection error instead of crashing", async () => {
    await restartGatewayWithBrokerDown();

    await untilConnectionErrorLogged();
  });

  it("delivers a Command sent during an outage once the broker is back", async () => {
    await broker.stop();
    // mqtt.js queues a Command only once it knows it is offline; a failed
    // reconnect shows it does. One sent before that goes to the dead socket.
    await untilConnectionErrorLogged();

    gateway.sendSwitchCommand(testLamp, true);
    await broker.resume();

    await untilPublished("shellies/lamp/relay/0/command", "on");
  });

  // A client that has never connected is known to be offline, so mqtt.js
  // queues the Command. (After an outage it only knows once the dropped
  // connection is detected; a Command sent before that is lost.)
  it("delivers a Command sent before the broker is up once it connects", async () => {
    await restartGatewayWithBrokerDown();

    gateway.sendSwitchCommand(testLamp, true);
    await broker.resume();

    await untilPublished("shellies/lamp/relay/0/command", "on");
  });
});

describe("readBrokerSettings", () => {
  const env = {
    MQTT_URL: "mqtt://broker:1883",
    MQTT_USERNAME: "cove",
    MQTT_PASSWORD: "secret",
  };

  it("reads the url and credentials", () => {
    expect(readBrokerSettings(env)).toEqual({
      url: "mqtt://broker:1883",
      username: "cove",
      password: "secret",
    });
  });

  it.each(["MQTT_USERNAME", "MQTT_PASSWORD"])(
    "refuses to start when %s is missing",
    (variable) => {
      expect(() => readBrokerSettings({ ...env, [variable]: "" })).toThrow(
        "Broker username and password are required",
      );
    },
  );
});
