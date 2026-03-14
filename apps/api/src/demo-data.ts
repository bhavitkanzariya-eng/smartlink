import type { AppData } from "./types.js";

import { repository } from "./repository.js";

export async function getDemoData(): Promise<AppData> {
  return repository.getData();
}
