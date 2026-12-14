import { AddressInfo, createServer, Server } from "net";
import { expect, vi } from "vitest";
import type { Aedes } from "aedes" with { "resolution-mode": "import" };

export type PublishedMessage = { topic: string; message: string };

/**
 * mqtt.js waits reconnectPeriod (1 s) before reconnecting after an outage, so a
 * wait that spans a reconnect needs longer than vi.waitFor's 1 s default.
 */
export const RECONNECT_TIMEOUT = { timeout: 3000 };

/**
 * An in-process MQTT broker for tests. `publish` plays a device; `published`
 * records what clients (the adapter) sent. `stop` then `resume` takes the broker
 * down and brings a fresh one up on the same port, so a client sees an outage
 * and reconnects.
 */
export type TestBroker = {
  url: string;
  published: PublishedMessage[];
  credentials: { username?: string; password?: string }[];
  publish(topic: string, message: string): Promise<void>;
  /** The topics clients hold a subscription to on the running broker. */
  subscriptions(): string[];
  /** Resolves once a client holds a subscription to every given topic. */
  untilSubscribed(topics: string[]): Promise<void>;
  stop(): Promise<void>;
  resume(): Promise<void>;
};

// aedes ships as an ES module only; this package compiles to CommonJS, where
// a dynamic import() is the one way to load it.
const createAedes = async (): Promise<Aedes> => {
  const { Aedes } = await import("aedes");
  return Aedes.createBroker();
};

export async function startTestBroker(): Promise<TestBroker> {
  const published: PublishedMessage[] = [];
  const credentials: TestBroker["credentials"] = [];
  let subscribed = new Set<string>();
  let broker: Aedes;
  let server: Server;
  let running = false;

  const resume = async (port: number) => {
    broker = await createAedes();
    subscribed = new Set();
    broker.authenticate = (_client, username, password, done) => {
      credentials.push({ username, password: password?.toString() });
      done(null, true);
    };
    broker.on("subscribe", (subscriptions) =>
      subscriptions.forEach(({ topic }) => subscribed.add(topic)),
    );
    broker.on("publish", (packet, client) => {
      if (client) {
        published.push({
          topic: packet.topic,
          message: packet.payload.toString(),
        });
      }
    });
    server = createServer(broker.handle);
    await new Promise<void>((resolve) => server.listen(port, resolve));
    running = true;
    return (server.address() as AddressInfo).port;
  };

  // Safe to call twice, so a test may leave the broker down for afterEach.
  const stop = async () => {
    if (!running) {
      return;
    }
    running = false;
    await new Promise<void>((resolve) => broker.close(() => resolve()));
    await new Promise<void>((resolve) => server.close(() => resolve()));
  };

  const port = await resume(0);

  return {
    url: `mqtt://localhost:${port}`,
    published,
    credentials,
    publish: (topic, message) =>
      new Promise<void>((resolve, reject) =>
        broker.publish(
          {
            cmd: "publish",
            topic,
            payload: Buffer.from(message),
            qos: 0,
            retain: false,
            dup: false,
          },
          (error) => (error ? reject(error) : resolve()),
        ),
      ),
    subscriptions: () => [...subscribed],
    untilSubscribed: (topics) =>
      vi.waitFor(() => {
        expect([...subscribed]).toEqual(expect.arrayContaining(topics));
      }, RECONNECT_TIMEOUT),
    stop,
    resume: async () => {
      await resume(port);
    },
  };
}
