import mqtt, { MqttClient } from "mqtt";
import {
  DeviceService,
  SensorReading,
  SwitchCommandPort,
} from "../domain/DeviceService";
import { DeviceConfig, SwitchConfig } from "../domain/devices";
import { sensorPayloadSchema, switchPayloadSchema } from "./payloads";
import logger from "../logger";

export type BrokerSettings = {
  url: string;
  username: string;
  password: string;
};

/**
 * Reads the broker settings from the environment. A username and password are
 * required even for an anonymous broker (docs/configuration.md).
 */
export function readBrokerSettings(env: NodeJS.ProcessEnv): BrokerSettings {
  if (!env.MQTT_USERNAME || !env.MQTT_PASSWORD) {
    throw new Error("Broker username and password are required");
  }
  return {
    url: env.MQTT_URL as string,
    username: env.MQTT_USERNAME,
    password: env.MQTT_PASSWORD,
  };
}

/**
 * The MQTT adapter: owns the broker connection, parses inbound device payloads
 * into readings, and turns outbound switch commands into published messages.
 *
 * mqtt.js does the connection bookkeeping: a subscribe or publish made while
 * offline is queued and sent once the broker connects, and every subscription
 * is restored after a reconnect. So `start` subscribes straight away, whether
 * or not the broker is up yet.
 */
export class MqttDeviceGateway implements SwitchCommandPort {
  private client?: MqttClient;

  constructor(
    private settings: BrokerSettings,
    private config: DeviceConfig,
  ) {}

  /**
   * Connects and subscribes to every configured device topic. Separate from the
   * constructor because the DeviceService needs this gateway as its command
   * port before the gateway can deliver readings to it.
   */
  public start(deviceService: DeviceService): void {
    if (this.client) {
      // A second client would subscribe twice and leak the first connection.
      throw new Error("MqttDeviceGateway is already started");
    }
    const handlers = this.buildHandlers(deviceService);

    const client = mqtt.connect(this.settings.url, {
      username: this.settings.username,
      password: this.settings.password,
    });
    this.client = client;
    client.on("connect", () => logger.info("connected to MQTT broker"));
    client.on("error", (error) =>
      logger.error(`MQTT connection error: ${error}`),
    );
    client.on("message", (topic, payload) => {
      const handle = handlers.get(topic);
      if (handle) {
        const message = payload.toString();
        logger.info(`Received message on topic ${topic}: ${message}`);
        handle(message);
      }
    });

    handlers.forEach((_handle, topic) => {
      logger.info(`Subscribing to topic ${topic}`);
      client.subscribe(topic, (err) => {
        if (err) {
          logger.error(`Failed to subscribe to topic ${topic}: ${err}`);
        } else {
          logger.info(`Successfully subscribed to topic ${topic}`);
        }
      });
    });
  }

  public sendSwitchCommand(switchConfig: SwitchConfig, state: boolean): void {
    const topic = switchConfig.commandTopic;
    const message = state ? "on" : "off";
    if (!this.client) {
      logger.error(
        `Cannot publish to topic ${topic}: MQTT client is not initialized`,
      );
      return;
    }
    logger.info(`Publishing message to topic ${topic}: ${message}`);
    this.client.publish(topic, message, (err) => {
      if (err) {
        logger.error(`Failed to publish to topic ${topic}: ${err}`);
      }
    });
  }

  /** Ends the broker connection; queued messages are dropped. */
  public async close(): Promise<void> {
    await this.client?.endAsync(true);
  }

  /** One handler per device topic, turning its payload into domain calls. */
  private buildHandlers(
    deviceService: DeviceService,
  ): Map<string, (message: string) => void> {
    const handlers = new Map<string, (message: string) => void>();
    this.config.sensors.forEach((sensor) =>
      handlers.set(sensor.readingTopic, (message) => {
        const reading = this.parseSensorPayload(sensor.readingTopic, message);
        if (reading) {
          deviceService.applySensorReading(sensor.id, reading);
        }
      }),
    );
    this.config.switches.forEach((switchConfig) =>
      handlers.set(switchConfig.stateTopic, (message) => {
        const payload = switchPayloadSchema.safeParse(message);
        if (!payload.success) {
          logger.error(
            `Ignoring unexpected state on topic ${switchConfig.stateTopic}: ${message}`,
          );
          return;
        }
        deviceService.applySwitchState(switchConfig.id, payload.data === "on");
      }),
    );
    return handlers;
  }

  private parseSensorPayload(
    topic: string,
    message: string,
  ): SensorReading | undefined {
    let json: unknown;
    try {
      json = JSON.parse(message);
    } catch {
      logger.error(`Ignoring malformed JSON on topic ${topic}: ${message}`);
      return undefined;
    }
    const payload = sensorPayloadSchema.safeParse(json);
    if (!payload.success) {
      logger.error(
        `Ignoring payload without numeric temperature/humidity on topic ${topic}: ${message}`,
      );
      return undefined;
    }
    const { temperature, humidity, device_id } = payload.data;
    // A device that sends no id in its payload is known by its topic instead, so
    // the topic serves as its Hardware id.
    return { temperature, humidity, hardwareId: device_id ?? topic };
  }
}
