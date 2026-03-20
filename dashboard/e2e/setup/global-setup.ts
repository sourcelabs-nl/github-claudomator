import fs from "fs";
import path from "path";

const TEST_DATA_DIR = path.join(__dirname, "..", ".test-data");

export default function globalSetup() {
  // Create fresh test data directory
  if (fs.existsSync(TEST_DATA_DIR)) {
    fs.rmSync(TEST_DATA_DIR, { recursive: true });
  }
  fs.mkdirSync(TEST_DATA_DIR, { recursive: true });

  console.log(`[test setup] Created test data directory: ${TEST_DATA_DIR}`);
}
