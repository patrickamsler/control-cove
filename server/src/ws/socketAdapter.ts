import { Server as SocketIOServer } from "socket.io";
import { Server as HttpServer } from "http";
import {
  ClientToServerEvents,
  switchCommandSchema,
  ServerToClientEvents,
} from "@control-cove/shared";
import { DeviceService } from "../domain/DeviceService";
import logger from "../logger";

/**
 * The socket adapter: a full snapshot on connect, one event per change, and
 * validated inbound switch commands. The event maps come from the shared
 * package, so event names and payload shapes are checked against the client at
 * compile time.
 */
export type SocketAdapter = {
  /**
   * Disconnects every client, stops listening to DeviceService and closes the
   * socket.io server. socket.io also closes the HTTP server it was attached to,
   * so call this only when the whole server is shutting down.
   */
  close(): Promise<void>;
};

export function startSocketAdapter(
  httpServer: HttpServer,
  deviceService: DeviceService,
): SocketAdapter {
  const io = new SocketIOServer<ClientToServerEvents, ServerToClientEvents>(
    httpServer,
    { cors: { origin: "*" } },
  );

  io.on("connection", (socket) => {
    logger.info(`A client connected with ID: ${socket.id}`);
    socket.on("disconnect", () => {
      logger.info(`Client disconnected: ${socket.id}`);
    });

    socket.emit("initial", {
      switches: deviceService.getSwitches(),
      sensors: deviceService.getSensors(),
    });

    socket.on("switchCommand", (payload) => {
      const command = switchCommandSchema.safeParse(payload);
      if (!command.success) {
        logger.error(
          `Ignoring malformed switchCommand payload: ${JSON.stringify(payload)}`,
        );
        return;
      }
      logger.info("Received switch command", command.data);
      // The dashboard shows the Switch's own report when it arrives, so nothing here
      // waits for the outcome; DeviceService logs an unconfirmed Command.
      void deviceService.commandSwitch(command.data.id, command.data.state);
    });
  });

  const disposers = [
    deviceService.onSwitchChanged((data) => io.emit("switch", data)),
    deviceService.onSensorChanged((data) => io.emit("sensor", data)),
  ];

  return {
    close: () => {
      disposers.forEach((dispose) => dispose());
      return new Promise<void>((resolve) => io.close(() => resolve()));
    },
  };
}
