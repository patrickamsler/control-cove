import { EventEmitter } from "events";
import { SensorDto, SwitchDto } from "@control-cove/shared";
import { DeviceConfig, SensorConfig, SwitchConfig } from "./devices";
import logger from "../logger";

/**
 * How the domain reaches the devices. Implemented by the MQTT layer so that
 * DeviceService itself stays free of any transport.
 */
export interface SwitchCommandPort {
  /** Receives the Switch's config, its id already checked, so the port needs no lookup of its own. */
  sendSwitchCommand(switchConfig: SwitchConfig, state: boolean): void;
}

export interface SensorReading {
  temperature: number;
  humidity: number;
  /**
   * The Hardware id: the identifier the device uses for itself, from its payload
   * or, failing that, its topic (see MqttDeviceGateway). Server-internal: it is
   * stored for logging and for the MCP get_sensor tool, but is not part of
   * SensorDto and never reaches the browser.
   */
  hardwareId?: string;
}

/**
 * The layer the HTTP, WebSocket and MCP adapters all sit on top of.
 *
 * Device identity and names come from the config it is given; the live values are
 * kept in memory only, so they are empty after a restart until devices publish
 * again. Unknown values stay *absent* from the DTOs rather than being nulled.
 */
export class DeviceService {
  private switchStates = new Map<number, boolean>();
  private sensorReadings = new Map<number, SensorReading>();
  private events = new EventEmitter();
  // The only place a Switch id or Sensor id is checked against the config.
  private switchConfigs: Map<number, SwitchConfig>;
  private sensorConfigs: Map<number, SensorConfig>;

  /** Trusts `config` to be valid: parseDeviceConfig is where it is checked. */
  constructor(
    config: DeviceConfig,
    private commands: SwitchCommandPort,
  ) {
    this.switchConfigs = new Map(config.switches.map((s) => [s.id, s]));
    this.sensorConfigs = new Map(config.sensors.map((s) => [s.id, s]));
    // The MCP layer adds a short-lived listener per in-flight set_switch call, so
    // the default cap of 10 would produce spurious leak warnings under concurrency.
    this.events.setMaxListeners(0);
  }

  public getSwitches(): SwitchDto[] {
    return [...this.switchConfigs.values()].map((config) =>
      this.toSwitchDto(config.id, config.name),
    );
  }

  public getSensors(): SensorDto[] {
    return [...this.sensorConfigs.values()].map((config) =>
      this.toSensorDto(config.id, config.name),
    );
  }

  public getSwitch(id: number): SwitchDto | undefined {
    const config = this.switchConfigs.get(id);
    return config && this.toSwitchDto(config.id, config.name);
  }

  public getSensor(id: number): SensorDto | undefined {
    const config = this.sensorConfigs.get(id);
    return config && this.toSensorDto(config.id, config.name);
  }

  /** The full internal reading, including the fields kept off the DTO. */
  public getSensorReading(id: number): SensorReading | undefined {
    return this.sensorReadings.get(id);
  }

  /** Requests a new state for a switch. The state map is only updated once the device reports back. */
  public setSwitch(id: number, state: boolean): void {
    const config = this.switchConfigs.get(id);
    if (!config) {
      logger.error(`Ignoring command for unknown switch id ${id}`);
      return;
    }
    this.commands.sendSwitchCommand(config, state);
  }

  /** Inbound: a switch reported its state. */
  public applySwitchState(id: number, state: boolean): void {
    const config = this.switchConfigs.get(id);
    if (!config) {
      logger.error(`Ignoring state report for unknown switch id ${id}`);
      return;
    }
    this.switchStates.set(id, state);
    this.events.emit("switch", this.toSwitchDto(config.id, config.name));
  }

  /** Inbound: a sensor reported a reading. */
  public applySensorReading(id: number, reading: SensorReading): void {
    const config = this.sensorConfigs.get(id);
    if (!config) {
      logger.error(`Ignoring reading for unknown sensor id ${id}`);
      return;
    }
    this.sensorReadings.set(id, reading);
    this.events.emit("sensor", this.toSensorDto(config.id, config.name));
  }

  /** Returns a disposer; callers that subscribe for the lifetime of the process can ignore it. */
  public onSwitchChanged(callback: (data: SwitchDto) => void): () => void {
    this.events.on("switch", callback);
    return () => {
      this.events.off("switch", callback);
    };
  }

  /** Returns a disposer; callers that subscribe for the lifetime of the process can ignore it. */
  public onSensorChanged(callback: (data: SensorDto) => void): () => void {
    this.events.on("sensor", callback);
    return () => {
      this.events.off("sensor", callback);
    };
  }

  private toSwitchDto(id: number, name: string): SwitchDto {
    const state = this.switchStates.get(id);
    return state === undefined ? { id, name } : { id, name, state };
  }

  private toSensorDto(id: number, name: string): SensorDto {
    const reading = this.sensorReadings.get(id);
    if (reading === undefined) {
      return { id, name };
    }
    // hardwareId is intentionally dropped here — it stays server-internal.
    return {
      id,
      name,
      temperature: reading.temperature,
      humidity: reading.humidity,
    };
  }
}
