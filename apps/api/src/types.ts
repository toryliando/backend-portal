import type { SnapshotDb } from "./lib/snapshots";

export type Bindings = {
  APP_ENV?: string;
  ALLOWED_ORIGINS?: string;
  DB?: SnapshotDb;
};
