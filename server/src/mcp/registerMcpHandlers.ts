import { McpServer, ResourceTemplate } from "@modelcontextprotocol/server";
import { DeviceService } from "../domain/DeviceService";
import {
  emptyInput,
  sensorIdInput,
  setSwitchInput,
  switchIdInput,
} from "./schemas";
import logger from "../logger";

/** A tool result carrying JSON, in both the text and structured forms clients expect. */
const ok = (payload: unknown) => ({
  content: [
    {
      type: "text" as const,
      text: JSON.stringify(payload, null, 2),
    },
  ],
  structuredContent: payload as Record<string, unknown>,
});

/** An error result for a problem the domain has already logged. */
const failQuietly = (message: string) => ({
  isError: true as const,
  content: [
    {
      type: "text" as const,
      text: message,
    },
  ],
});

/**
 * Unlike the WebSocket adapter, which logs a bad payload and drops it, an MCP tool
 * has a caller waiting for an answer — so problems come back as errors the agent can
 * act on, and the log line is kept as well.
 */
const fail = (message: string) => {
  logger.error(`[MCP] ${message}`);
  return failQuietly(message);
};

/**
 * Bridges the domain to an MCP server: read tools over the device lists, a write tool
 * that waits for the device to confirm, and read-only resources for the same state.
 *
 * Takes McpServer rather than a transport, so it is registered once per server
 * instance and stays testable against a fake.
 */
export function registerMcpHandlers(
  server: McpServer,
  deviceService: DeviceService,
): void {
  server.registerTool(
    "list_switches",
    {
      title: "List switches",
      description:
        "Lists every configured switch with its id, name and latest known state. " +
        'Today every switch drives a light, so "the kitchen light" means a switch. ' +
        'A switch with no "state" field has not reported since the server started.',
      inputSchema: emptyInput,
    },
    async () => ok({ switches: deviceService.getSwitches() }),
  );

  server.registerTool(
    "get_switch",
    {
      title: "Get one switch",
      description: "Reads the current state of a single switch by id.",
      inputSchema: switchIdInput,
    },
    async ({ id }) => {
      const found = deviceService.getSwitch(id);
      return found
        ? ok(found)
        : fail(
            `No switch with id ${id}. Call list_switches to see the available ids.`,
          );
    },
  );

  server.registerTool(
    "set_switch",
    {
      title: "Turn a switch on or off",
      description:
        "Turns a switch on or off and waits for the device to confirm. " +
        "Returns the confirmed state, or an error if the device does not report back.",
      inputSchema: setSwitchInput,
      annotations: {
        destructiveHint: false,
        idempotentHint: true,
        openWorldHint: true,
      },
    },
    async ({ id, state }) => {
      const outcome = await deviceService.commandSwitch(id, state);
      switch (outcome.status) {
        // DeviceService has already logged both of these, so fail() would log twice.
        case "unknown-switch":
          return failQuietly(
            `No switch with id ${id}. Call list_switches to see the available ids.`,
          );
        case "unconfirmed":
          return failQuietly(
            `Commanded switch ${id} (${outcome.switch.name}) to ${state ? "on" : "off"}, but it did not ` +
              `report back in time — it may be offline. The command was published.`,
          );
        case "confirmed":
          return ok(outcome.switch);
      }
    },
  );

  server.registerTool(
    "list_sensors",
    {
      title: "List sensors",
      description:
        "Lists every configured environment sensor with its id, name and latest temperature " +
        "(degrees Celsius) and humidity (percent). A sensor with no readings has not published yet.",
      inputSchema: emptyInput,
    },
    async () => ok({ sensors: deviceService.getSensors() }),
  );

  server.registerTool(
    "get_sensor",
    {
      title: "Get one sensor",
      description:
        "Reads the latest temperature (degrees Celsius) and humidity (percent) from a single sensor by id.",
      inputSchema: sensorIdInput,
    },
    async ({ id }) => {
      const found = deviceService.getSensor(id);
      if (!found) {
        return fail(
          `No sensor with id ${id}. Call list_sensors to see the available ids.`,
        );
      }
      // getSensorReading is the accessor that keeps hardwareId off SensorDto; this layer
      // is server-side, so it is the one consumer allowed to see it.
      const hardwareId = deviceService.getSensorReading(id)?.hardwareId;
      return ok(hardwareId === undefined ? found : { ...found, hardwareId });
    },
  );

  server.registerResource(
    "devices",
    "devices://all",
    {
      title: "All devices",
      description:
        "Every configured switch and sensor with its latest known state, as one document.",
      mimeType: "application/json",
    },
    async (uri) => ({
      contents: [
        {
          uri: uri.href,
          mimeType: "application/json",
          text: JSON.stringify(
            {
              switches: deviceService.getSwitches(),
              sensors: deviceService.getSensors(),
            },
            null,
            2,
          ),
        },
      ],
    }),
  );

  server.registerResource(
    "switch",
    new ResourceTemplate("switch://{id}", {
      list: async () => ({
        resources: deviceService.getSwitches().map((item) => ({
          uri: `switch://${item.id}`,
          name: item.name,
          mimeType: "application/json",
        })),
      }),
    }),
    {
      title: "Switch",
      description: "One switch and its latest known state.",
      mimeType: "application/json",
    },
    async (uri, { id }) => {
      const found = deviceService.getSwitch(Number(id));
      if (!found) {
        throw new Error(`No switch with id ${String(id)}`);
      }
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(found, null, 2),
          },
        ],
      };
    },
  );

  server.registerResource(
    "sensor",
    new ResourceTemplate("sensor://{id}", {
      list: async () => ({
        resources: deviceService.getSensors().map((item) => ({
          uri: `sensor://${item.id}`,
          name: item.name,
          mimeType: "application/json",
        })),
      }),
    }),
    {
      title: "Sensor",
      description: "One environment sensor and its latest reading.",
      mimeType: "application/json",
    },
    async (uri, { id }) => {
      const found = deviceService.getSensor(Number(id));
      if (!found) {
        throw new Error(`No sensor with id ${String(id)}`);
      }
      return {
        contents: [
          {
            uri: uri.href,
            mimeType: "application/json",
            text: JSON.stringify(found, null, 2),
          },
        ],
      };
    },
  );
}
