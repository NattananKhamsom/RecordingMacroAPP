#!/bin/bash
# Build MacroHelper Swift binary
set -e

SCRIPT_DIR="$( cd "$( dirname "${BASH_SOURCE[0]}" )" && pwd )"
cd "$SCRIPT_DIR"

echo "🔨 Compiling MacroHelper..."

# Compile for the current architecture
swiftc MacroHelper.swift \
    -o MacroHelper \
    -O \
    -framework CoreGraphics \
    -framework ApplicationServices

chmod +x MacroHelper

echo "✅ MacroHelper compiled successfully!"
echo "   Binary: $SCRIPT_DIR/MacroHelper"

# Quick permission check
echo ""
echo "🔑 Checking accessibility permissions..."
./MacroHelper --check-permissions
