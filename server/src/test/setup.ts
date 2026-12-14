import { vi } from "vitest";

// Importing any service pulls in src/logger.ts, which builds a DailyRotateFile
// transport at import time. Mock it globally so tests never touch the filesystem.
vi.mock("../logger", () => ({
  default: {
    info: vi.fn(),
    warn: vi.fn(),
    error: vi.fn(),
    debug: vi.fn(),
  },
}));
