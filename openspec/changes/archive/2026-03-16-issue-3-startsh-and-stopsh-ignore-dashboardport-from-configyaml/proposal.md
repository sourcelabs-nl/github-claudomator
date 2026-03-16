## Why

`config.yaml` defines `dashboard.port` but `start.sh` and `stop.sh` both ignore it, hardcoding port 3000. If someone changes the port in config, the scripts silently use the wrong port — the dashboard starts on 3000 regardless, and `stop.sh` fails to kill the actual process.

## What Changes

- Add port-parsing logic to `start.sh` that reads `dashboard.port` from `config.yaml`, defaulting to 3000
- Pass the parsed port to `npx next dev --port` and use it in the startup message
- Add the same port-parsing logic to `stop.sh`
- Use the parsed port in the fallback `lsof` kill and the echo message

## Capabilities

### New Capabilities

(none)

### Modified Capabilities

- `dashboard`: The start/stop scripts will respect the `dashboard.port` value from `config.yaml` instead of hardcoding port 3000

## Impact

- **Files changed**: `start.sh`, `stop.sh`
- **Pattern reuse**: Follows the existing `grep`/`awk` config-parsing pattern from `scripts/common.sh`
- **Backward compatible**: Defaults to port 3000 when config is missing or value is empty, so existing setups are unaffected
