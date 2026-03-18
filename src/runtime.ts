import { ensureDirectories, resolveConfig } from "./config.js";
import { BrowserSessionManager } from "./automation/browser.js";
import { XiaohongshuClient } from "./automation/xhs-client.js";
import { ToolService } from "./services/tool-service.js";
import { XhsDatabase } from "./storage/database.js";

export interface RuntimeContext {
  service: ToolService;
  db: XhsDatabase;
  close(): void;
}

export function createRuntime(cwd = process.cwd()): RuntimeContext {
  const config = resolveConfig(cwd);
  ensureDirectories(config);
  const db = new XhsDatabase(config.dbPath);
  const sessions = new BrowserSessionManager(config, db);
  const client = new XiaohongshuClient(sessions, config);
  const service = new ToolService(db, client, { tempDir: config.tempDir });

  return {
    service,
    db,
    close() {
      db.close();
    },
  };
}
