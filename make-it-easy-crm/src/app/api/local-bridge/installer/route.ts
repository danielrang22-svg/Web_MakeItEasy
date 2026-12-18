import { NextRequest, NextResponse } from "next/server";
import fs from "node:fs";
import path from "node:path";
import { verifyAuthRole } from "@/lib/auth";

function getBridgeSource(): string {
  // En producción/dev el script vive junto al proyecto o en una ruta conocida; si no, usamos la versión embebida.
  const candidates = [
    path.join(process.cwd(), "scripts", "mie-plan-bridge.mjs"),
    path.join(process.cwd(), "src", "lib", "local", "mie-plan-bridge.mjs"),
  ];
  for (const p of candidates) {
    if (fs.existsSync(p)) {
      return fs.readFileSync(p, "utf-8");
    }
  }
  return "";
}

export async function GET(request: NextRequest) {
  const auth = await verifyAuthRole(request);
  if (!auth) {
    return NextResponse.json({ error: "No autorizado" }, { status: 401 });
  }

  const secret = process.env.DEPLOY_WEBHOOK_SECRET || "";
  if (!secret) {
    return NextResponse.json(
      { error: "DEPLOY_WEBHOOK_SECRET no configurado en el servidor" },
      { status: 500 }
    );
  }

  const crmUrl =
    process.env.NEXT_PUBLIC_APP_URL?.replace(/\/+$/, "") ||
    "https://crm.makeiteasycol.com";

  const bridgeSource = getBridgeSource();
  const bridgeBase64 = Buffer.from(bridgeSource, "utf-8").toString("base64");
  const configBase64 = Buffer.from(
    JSON.stringify({ crmUrl, secret }, null, 2),
    "utf-8"
  ).toString("base64");

  const batContent = [
    "@echo off",
    "setlocal",
    "echo.",
    "echo =====================================================",
    "echo  Make It Easy CRM - Conectar PC Local (Auto-Sync 5m)",
    "echo =====================================================",
    "echo.",
    "where node >nul 2>nul",
    "if errorlevel 1 (",
    "  echo [ERROR] Node.js no esta instalado en este equipo.",
    "  echo Descargalo desde https://nodejs.org e intentalo de nuevo.",
    "  pause",
    "  exit /b 1",
    ")",
    "",
    'set "AGENTS_DIR=%USERPROFILE%\\.agents"',
    'set "BIN_DIR=%AGENTS_DIR%\\bin"',
    'set "BRIDGE_JS=%BIN_DIR%\\mie-plan-bridge.mjs"',
    'set "CFG_JSON=%AGENTS_DIR%\\mie-plan-bridge.json"',
    'set "STARTUP_VBS=%APPDATA%\\Microsoft\\Windows\\Start Menu\\Programs\\Startup\\mie-plan-bridge.vbs"',
    "",
    'if not exist "%BIN_DIR%" mkdir "%BIN_DIR%"',
    "",
    `powershell -NoProfile -ExecutionPolicy Bypass -Command "$b='${bridgeBase64}'; if ($b) { [IO.File]::WriteAllBytes('%BRIDGE_JS%', [Convert]::FromBase64String($b)) }"`,
    `powershell -NoProfile -ExecutionPolicy Bypass -Command "[IO.File]::WriteAllBytes('%CFG_JSON%', [Convert]::FromBase64String('${configBase64}'))"`,
    "",
    'powershell -NoProfile -ExecutionPolicy Bypass -Command "$conns = Get-NetTCPConnection -LocalAddress 127.0.0.1 -LocalPort 43115 -State Listen -ErrorAction SilentlyContinue; foreach ($c in $conns) { if ($c.OwningProcess -gt 4) { Stop-Process -Id $c.OwningProcess -Force -ErrorAction SilentlyContinue } }"',
    "",
    'for /f "delims=" %%i in (\'where node\') do set "NODE_EXE=%%i" & goto :got_node',
    ":got_node",
    "",
    "> \"%STARTUP_VBS%\" echo Set WshShell = CreateObject(\"WScript.Shell\")",
    ">> \"%STARTUP_VBS%\" echo WshShell.Run \"\"\"%NODE_EXE%\"\" \"\"%BRIDGE_JS%\"\"\", 0, False",
    "",
    'start "" wscript.exe "%STARTUP_VBS%"',
    "timeout /t 2 /nobreak >nul",
    'powershell -NoProfile -ExecutionPolicy Bypass -Command "try { $r = Invoke-RestMethod -Uri \'http://127.0.0.1:43115/health\' -TimeoutSec 5; if ($r.ok) { Write-Host \'[OK] Puente local conectado en http://127.0.0.1:43115\' -ForegroundColor Green } else { throw \'error\' } } catch { Write-Host \'[ERROR] No respondio el puente local.\' -ForegroundColor Red; exit 1 }"',
    "",
    "echo.",
    "echo Listo! Ya puedes volver al CRM y usar Examinar carpeta y Actualizar Plan.",
    "pause",
    "",
  ].join("\r\n");

  return new NextResponse(batContent, {
    status: 200,
    headers: {
      "Content-Type": "application/x-msdownload; charset=utf-8",
      "Content-Disposition": 'attachment; filename="conectar-pc-makeiteasy.bat"',
      "Cache-Control": "no-store",
    },
  });
}
