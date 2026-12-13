import { switchCommandSchema } from "@control-cove/shared";
import { DeviceService } from "../domain/DeviceService";
import { WebSocketService } from "./WebSocketService";
import logger from "../logger";

/**
 * Bridges the domain to the socket: a full snapshot on connect, one event per
 * change, and validated inbound switch commands.
 */
export function registerWebSocketHandlers(
  webSocketService: WebSocketService,
  deviceService: DeviceService,
): void {
  webSocketService.onConnection((socket) => {
    socket.emit("initial", {
      switches: deviceService.getSwitches(),
      sensors: deviceService.getSensors(),
    });
  });

  deviceService.onSwitchChanged((data) =>
    webSocketService.emit("switch", data),
  );
  deviceService.onSensorChanged((data) =>
    webSocketService.emit("sensor", data),
  );

  webSocketService.onEvent("switchCommand", (payload) => {
    const command = switchCommandSchema.safeParse(payload);
    if (!command.success) {
      logger.error(
        `Ignoring malformed switchCommand payload: ${JSON.stringify(payload)}`,
      );
      return;
    }
    logger.info("Received switch command", command.data);
    deviceService.setSwitch(command.data.id, command.data.state);
  });
}
