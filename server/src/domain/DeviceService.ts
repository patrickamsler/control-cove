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

/** How long a Command waits for its Confirmation unless the constructor is told otherwise. */
export const DEFAULT_COMMAND_TIMEOUT_MS = 5000;

export interface DeviceServiceOptions {
  /** How long commandSwitch waits for the Switch to report the commanded State. */
  commandTimeoutMs?: number;
}

/**
 * How a Command ended. Never a failure: an unconfirmed Command was still sent, and
 * the Switch may yet act on it or be offline.
 */
export type CommandOutcome =
  | { status: "confirmed"; switch: SwitchDto }
  | { status: "unconfirmed"; switch: SwitchDto }
  | { status: "unknown-switch" };

/** A Command still waiting for its Confirmation. */
interface PendingCommand {
  state: boolean;
  confirm(switchDto: SwitchDto): void;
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
  // Settled directly by applySwitchState rather than by event listeners, so any
  // number of Commands can wait at once.
  private pendingCommands = new Map<number, Set<PendingCommand>>();
  private commandTimeoutMs: number;
  // The only place a Switch id or Sensor id is checked against the config.
  private switchConfigs: Map<number, SwitchConfig>;
  private sensorConfigs: Map<number, SensorConfig>;

  /** Trusts `config` to be valid: parseDeviceConfig is where it is checked. */
  constructor(
    config: DeviceConfig,
    private commands: SwitchCommandPort,
    options: DeviceServiceOptions = {},
  ) {
    this.switchConfigs = new Map(config.switches.map((s) => [s.id, s]));
    this.sensorConfigs = new Map(config.sensors.map((s) => [s.id, s]));
    this.commandTimeoutMs =
      options.commandTimeoutMs ?? DEFAULT_COMMAND_TIMEOUT_MS;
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

  /**
   * Sends a Command and resolves with how it ended; never rejects. The stored State
   * does not change here: only the Switch's own report does. Callers that do not
   * care about the outcome may leave the promise unawaited.
   */
  public commandSwitch(id: number, state: boolean): Promise<CommandOutcome> {
    const config = this.switchConfigs.get(id);
    if (!config) {
      logger.error(`Ignoring command for unknown switch id ${id}`);
      return Promise.resolve({ status: "unknown-switch" });
    }

    return new Promise((resolve) => {
      const pending = this.pendingCommands.get(id) ?? new Set<PendingCommand>();
      this.pendingCommands.set(id, pending);

      const settle = (outcome: CommandOutcome) => {
        clearTimeout(timer);
        pending.delete(command);
        if (pending.size === 0) {
          this.pendingCommands.delete(id);
        }
        resolve(outcome);
      };
      const command: PendingCommand = {
        state,
        confirm: (switchDto) =>
          settle({ status: "confirmed", switch: switchDto }),
      };
      const timer = setTimeout(() => {
        logger.warn(
          `Switch ${id} (${config.name}) did not confirm ${state ? "on" : "off"} ` +
            `within ${this.commandTimeoutMs}ms`,
        );
        settle({
          status: "unconfirmed",
          switch: this.toSwitchDto(config.id, config.name),
        });
      }, this.commandTimeoutMs);

      // Registered before sending, so even a synchronous report confirms it.
      pending.add(command);
      this.commands.sendSwitchCommand(config, state);
    });
  }

  /** Inbound: a switch reported its state. */
  public applySwitchState(id: number, state: boolean): void {
    const config = this.switchConfigs.get(id);
    if (!config) {
      logger.error(`Ignoring state report for unknown switch id ${id}`);
      return;
    }
    this.switchStates.set(id, state);
    const switchDto = this.toSwitchDto(config.id, config.name);
    // Copied first: confirming removes the Command from the live set.
    [...(this.pendingCommands.get(id) ?? [])]
      .filter((command) => command.state === state)
      .forEach((command) => command.confirm(switchDto));
    this.events.emit("switch", switchDto);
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
