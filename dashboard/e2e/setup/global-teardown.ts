import fs from "fs";
import path from "path";

const TEST_DATA_DIR = path.join(__dirname, "..", ".test-data");

export default function globalTeardown() {
  if (fs.existsSync(TEST_DATA_DIR)) {
    fs.rmSync(TEST_DATA_DIR, { recursive: true });
    console.log(`[test teardown] Removed test data directory: ${TEST_DATA_DIR}`);
  }
}
