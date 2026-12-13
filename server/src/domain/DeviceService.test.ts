import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { DeviceService, SwitchCommandPort } from "./DeviceService";
import { testDeviceConfig, testFan } from "../test/fixtures";
import logger from "../logger";

const setup = () => {
  const commands: SwitchCommandPort = { sendSwitchCommand: vi.fn() };
  return {
    commands,
    deviceService: new DeviceService(testDeviceConfig, commands),
  };
};

let ctx: ReturnType<typeof setup>;

beforeEach(() => {
  ctx = setup();
});

describe("DeviceService reads", () => {
  it("lists every configured switch and sensor", () => {
    expect(ctx.deviceService.getSwitches()).toEqual([
      { id: 10, name: "Test Lamp" },
      { id: 20, name: "Test Fan" },
    ]);
    expect(ctx.deviceService.getSensors()).toEqual([
      { id: 1, name: "Test Livingroom" },
      { id: 2, name: "Test Bathroom" },
    ]);
  });

  it("omits the state keys entirely while no device has reported", () => {
    const [lamp] = ctx.deviceService.getSwitches();
    const [livingroom] = ctx.deviceService.getSensors();

    expect(lamp).not.toHaveProperty("state");
    expect(livingroom).not.toHaveProperty("temperature");
    expect(livingroom).not.toHaveProperty("humidity");
  });

  it("overlays live state onto the reporting devices only", () => {
    ctx.deviceService.applySwitchState(10, true);
    ctx.deviceService.applySensorReading(1, {
      temperature: 21.5,
      humidity: 48,
    });

    expect(ctx.deviceService.getSwitches()).toEqual([
      { id: 10, name: "Test Lamp", state: true },
      { id: 20, name: "Test Fan" },
    ]);
    expect(ctx.deviceService.getSensors()).toEqual([
      { id: 1, name: "Test Livingroom", temperature: 21.5, humidity: 48 },
      { id: 2, name: "Test Bathroom" },
    ]);
  });

  it("preserves a reported state of false rather than treating it as unknown", () => {
    ctx.deviceService.applySwitchState(10, false);

    expect(ctx.deviceService.getSwitch(10)).toEqual({
      id: 10,
      name: "Test Lamp",
      state: false,
    });
  });

  it("replaces the previous reading of a device", () => {
    ctx.deviceService.applySensorReading(1, {
      temperature: 21.5,
      humidity: 48,
    });
    ctx.deviceService.applySensorReading(1, { temperature: 22, humidity: 50 });

    expect(ctx.deviceService.getSensor(1)).toEqual({
      id: 1,
      name: "Test Livingroom",
      temperature: 22,
      humidity: 50,
    });
  });

  it("keeps hardwareId out of the sensor DTO but available internally", () => {
    ctx.deviceService.applySensorReading(1, {
      temperature: 21.5,
      humidity: 48,
      hardwareId: "A001",
    });

    expect(ctx.deviceService.getSensor(1)).toEqual({
      id: 1,
      name: "Test Livingroom",
      temperature: 21.5,
      humidity: 48,
    });
    expect(ctx.deviceService.getSensorReading(1)).toEqual({
      temperature: 21.5,
      humidity: 48,
      hardwareId: "A001",
    });
  });

  it("does not leak hardwareId through a change notification either", () => {
    const onSensor = vi.fn();
    ctx.deviceService.onSensorChanged(onSensor);

    ctx.deviceService.applySensorReading(1, {
      temperature: 21.5,
      humidity: 48,
      hardwareId: "A001",
    });

    expect(onSensor).toHaveBeenCalledExactlyOnceWith({
      id: 1,
      name: "Test Livingroom",
      temperature: 21.5,
      humidity: 48,
    });
  });

  it("returns undefined for an unknown id", () => {
    expect(ctx.deviceService.getSwitch(999)).toBeUndefined();
    expect(ctx.deviceService.getSensor(999)).toBeUndefined();
    expect(ctx.deviceService.getSensorReading(999)).toBeUndefined();
  });
});

describe("DeviceService.commandSwitch", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    vi.mocked(logger.warn).mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  const fan = { id: 20, name: "Test Fan" };

  it("sends the Command through the port exactly once", () => {
    void ctx.deviceService.commandSwitch(20, true);

    expect(ctx.commands.sendSwitchCommand).toHaveBeenCalledExactlyOnceWith(
      testFan,
      true,
    );
  });

  it("does not change the stored state until the device reports back", () => {
    void ctx.deviceService.commandSwitch(20, true);

    expect(ctx.deviceService.getSwitch(20)).toEqual(fan);
  });

  it("is confirmed by the Switch reporting the commanded State", async () => {
    const outcome = ctx.deviceService.commandSwitch(20, true);
    ctx.deviceService.applySwitchState(20, true);

    await expect(outcome).resolves.toEqual({
      status: "confirmed",
      switch: { ...fan, state: true },
    });
    expect(vi.getTimerCount()).toBe(0);
  });

  it("is unconfirmed when no report arrives in time, and warns", async () => {
    const outcome = ctx.deviceService.commandSwitch(20, true);
    await vi.advanceTimersByTimeAsync(5000);

    await expect(outcome).resolves.toEqual({
      status: "unconfirmed",
      switch: fan,
    });
    expect(logger.warn).toHaveBeenCalledOnce();
  });

  it("waits for the timeout it was given", async () => {
    const deviceService = new DeviceService(testDeviceConfig, ctx.commands, {
      commandTimeoutMs: 250,
    });
    const outcome = deviceService.commandSwitch(20, true);
    await vi.advanceTimersByTimeAsync(250);

    await expect(outcome).resolves.toMatchObject({ status: "unconfirmed" });
  });

  it("ignores a report of the opposite State", async () => {
    const outcome = ctx.deviceService.commandSwitch(20, true);
    ctx.deviceService.applySwitchState(20, false);
    await vi.advanceTimersByTimeAsync(5000);

    await expect(outcome).resolves.toMatchObject({ status: "unconfirmed" });
  });

  it("ignores a report from a different Switch", async () => {
    const outcome = ctx.deviceService.commandSwitch(20, true);
    ctx.deviceService.applySwitchState(10, true);
    await vi.advanceTimersByTimeAsync(5000);

    await expect(outcome).resolves.toMatchObject({ status: "unconfirmed" });
  });

  it("does not count a report from before the Command", async () => {
    ctx.deviceService.applySwitchState(20, true);
    const outcome = ctx.deviceService.commandSwitch(20, true);
    await vi.advanceTimersByTimeAsync(5000);

    await expect(outcome).resolves.toMatchObject({ status: "unconfirmed" });
  });

  it("confirms every pending Command for the reported State with one report", async () => {
    const first = ctx.deviceService.commandSwitch(20, true);
    const second = ctx.deviceService.commandSwitch(20, true);
    const off = ctx.deviceService.commandSwitch(20, false);
    ctx.deviceService.applySwitchState(20, true);

    await expect(first).resolves.toMatchObject({ status: "confirmed" });
    await expect(second).resolves.toMatchObject({ status: "confirmed" });
    await vi.advanceTimersByTimeAsync(5000);
    await expect(off).resolves.toMatchObject({ status: "unconfirmed" });
  });

  it("refuses an unknown Switch id without commanding or waiting", async () => {
    const outcome = ctx.deviceService.commandSwitch(999, true);

    await expect(outcome).resolves.toEqual({ status: "unknown-switch" });
    expect(ctx.commands.sendSwitchCommand).not.toHaveBeenCalled();
    expect(vi.getTimerCount()).toBe(0);
  });
});

describe("DeviceService change notifications", () => {
  it("notifies subscribers with the updated switch DTO", () => {
    const onSwitch = vi.fn();
    ctx.deviceService.onSwitchChanged(onSwitch);

    ctx.deviceService.applySwitchState(10, true);

    expect(onSwitch).toHaveBeenCalledExactlyOnceWith({
      id: 10,
      name: "Test Lamp",
      state: true,
    });
  });

  it("notifies subscribers with the updated sensor DTO", () => {
    const onSensor = vi.fn();
    ctx.deviceService.onSensorChanged(onSensor);

    ctx.deviceService.applySensorReading(2, { temperature: 19, humidity: 60 });

    expect(onSensor).toHaveBeenCalledExactlyOnceWith({
      id: 2,
      name: "Test Bathroom",
      temperature: 19,
      humidity: 60,
    });
  });

  it("does not notify for an unknown device id", () => {
    const onSwitch = vi.fn();
    const onSensor = vi.fn();
    ctx.deviceService.onSwitchChanged(onSwitch);
    ctx.deviceService.onSensorChanged(onSensor);

    ctx.deviceService.applySwitchState(999, true);
    ctx.deviceService.applySensorReading(999, { temperature: 1, humidity: 2 });

    expect(onSwitch).not.toHaveBeenCalled();
    expect(onSensor).not.toHaveBeenCalled();
  });
});
