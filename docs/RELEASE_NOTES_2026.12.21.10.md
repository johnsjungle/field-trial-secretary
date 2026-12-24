# HALO v2026.12.21.10

## Patch update

- Quick Count Report now prints a compact landscape matrix with one row per breed/stake and one column per selected day.
- Stabilized macOS packaging by signing nested binaries in one final timestamped bundle-signing pass, avoiding per-library timestamp failures during PyInstaller collection.
- Tagged releases publish the tested Intel macOS package for Apple-Silicon compatibility when native arm64 runners are unavailable.
