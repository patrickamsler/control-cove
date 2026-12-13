import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createServer, Server as HttpServer } from "http";
import { AddressInfo } from "net";
import { io as connectClient, Socket as ClientSocket } from "socket.io-client";
import {
  ClientToServerEvents,
  InitialState,
  ServerToClientEvents,
} from "@control-cove/shared";
import { DeviceService, SwitchCommandPort } from "../domain/DeviceService";
import { SocketAdapter, startSocketAdapter } from "./socketAdapter";
import { testDeviceConfig, testFan, testLamp } from "../test/fixtures";

type TestClient = ClientSocket<ServerToClientEvents, ClientToServerEvents>;

let httpServer: HttpServer;
let adapter: SocketAdapter;
let commands: SwitchCommandPort;
let deviceService: DeviceService;
let url: string;
const clients: TestClient[] = [];

beforeEach(async () => {
  httpServer = createServer();
  commands = { sendSwitchCommand: vi.fn() };
  deviceService = new DeviceService(testDeviceConfig, commands);
  adapter = startSocketAdapter(httpServer, deviceService);
  await new Promise<void>((resolve) => httpServer.listen(0, resolve));
  url = `http://localhost:${(httpServer.address() as AddressInfo).port}`;
});

afterEach(async () => {
  clients.splice(0).forEach((client) => client.disconnect());
  // Also closes httpServer: socket.io closes the server it is attached to.
  await adapter.close();
});

// Connects a client and resolves with it once its `initial` snapshot arrived.
const connect = async (): Promise<{
  client: TestClient;
  initial: InitialState;
}> => {
  const client: TestClient = connectClient(url, {
    transports: ["websocket"],
    forceNew: true,
  });
  clients.push(client);
  const initial = await new Promise<InitialState>((resolve) =>
    client.once("initial", resolve),
  );
  return { client, initial };
};

describe("the initial snapshot", () => {
  it("sends every configured device to a newly connected client", async () => {
    const { initial } = await connect();

    expect(initial).toEqual({
      switches: [
        { id: 10, name: "Test Lamp" },
        { id: 20, name: "Test Fan" },
      ],
      sensors: [
        { id: 1, name: "Test Livingroom" },
        { id: 2, name: "Test Bathroom" },
      ],
    });
  });

  it("includes the state known at connection time", async () => {
    deviceService.applySwitchState(10, true);
    deviceService.applySensorReading(1, { temperature: 21.5, humidity: 48 });

    const { initial } = await connect();

    expect(initial).toEqual({
      switches: [
        { id: 10, name: "Test Lamp", state: true },
        { id: 20, name: "Test Fan" },
      ],
      sensors: [
        { id: 1, name: "Test Livingroom", temperature: 21.5, humidity: 48 },
        { id: 2, name: "Test Bathroom" },
      ],
    });
  });
});

describe("broadcasting device changes", () => {
  it("broadcasts a switch change to every connected client", async () => {
    const { client: first } = await connect();
    const { client: second } = await connect();
    const received = Promise.all(
      [first, second].map(
        (client) => new Promise((resolve) => client.once("switch", resolve)),
      ),
    );

    deviceService.applySwitchState(20, false);

    expect(await received).toEqual([
      { id: 20, name: "Test Fan", state: false },
      { id: 20, name: "Test Fan", state: false },
    ]);
  });

  it("broadcasts a sensor change", async () => {
    const { client } = await connect();
    const received = new Promise((resolve) => client.once("sensor", resolve));

    deviceService.applySensorReading(2, { temperature: 19, humidity: 60 });

    expect(await received).toEqual({
      id: 2,
      name: "Test Bathroom",
      temperature: 19,
      humidity: 60,
    });
  });
});

describe("the switchCommand event", () => {
  it("commands the switch for a valid payload", async () => {
    const { client } = await connect();

    client.emit("switchCommand", { id: 10, state: true });

    await vi.waitFor(() =>
      expect(commands.sendSwitchCommand).toHaveBeenCalledExactlyOnceWith(
        testLamp,
        true,
      ),
    );
  });

  // Events on one socket are handled in order, so once a valid Command sent
  // afterwards has arrived, the one before it was handled too.
  const sendAndAwaitHandled = async (payload: unknown) => {
    const { client } = await connect();
    client.emit("switchCommand", payload as never);
    client.emit("switchCommand", { id: 20, state: false });
    await vi.waitFor(() =>
      expect(commands.sendSwitchCommand).toHaveBeenCalledWith(testFan, false),
    );
  };

  it.each([
    ["a missing state", { id: 10 }],
    ["a non-boolean state", { id: 10, state: "on" }],
    ["a missing id", { state: true }],
    ["a non-object payload", "on"],
    ["null", null],
  ])(
    "rejects %s without commanding or dropping the client",
    async (_label, payload) => {
      await sendAndAwaitHandled(payload);

      expect(commands.sendSwitchCommand).toHaveBeenCalledExactlyOnceWith(
        testFan,
        false,
      );
    },
  );

  it("ignores an unknown switch id", async () => {
    await sendAndAwaitHandled({ id: 999, state: true });

    expect(commands.sendSwitchCommand).toHaveBeenCalledExactlyOnceWith(
      testFan,
      false,
    );
  });
});
