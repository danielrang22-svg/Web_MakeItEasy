import { NextRequest, NextResponse } from "next/server";
import { execFile } from "child_process";
import { access } from "fs/promises";
import path from "path";
import { promisify } from "util";
import prisma from "@/lib/prisma";
import { verifyAuthRole } from "@/lib/auth";

const execFileAsync = promisify(execFile);
const SAFE_REPO_REGEX = /^[a-zA-Z0-9_.-]+\/[a-zA-Z0-9_.-]+$/;

/**
 * GET /api/proyectos/[id]/local-init
 * Returns localPath, cloneCommand, and optional ?format=bat download for Windows local folder setup.
 */
export async function GET(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const auth = await verifyAuthRole(request);
  if (!auth) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const { id } = await props.params;
  const proyecto = await prisma.proyecto.findUnique({
    where: { id },
    select: { githubRepo: true, localPath: true, titulo: true },
  });

  if (!proyecto) {
    return NextResponse.json({ error: "Proyecto no encontrado" }, { status: 404 });
  }

  const repo = proyecto.githubRepo || "";
  const repoName = repo.split("/")[1] || proyecto.titulo.toLowerCase().replace(/[^a-z0-9]+/g, "-") || "proyecto";
  const cloneCommand = repo
    ? `git clone https://github.com/${repo}.git && cd ${repoName}`
    : "";

  const format = new URL(request.url).searchParams.get("format");
  if (format === "bat") {
    if (!repo || !SAFE_REPO_REGEX.test(repo)) {
      return NextResponse.json(
        { error: "Vincula primero un repositorio de GitHub válido." },
        { status: 400 }
      );
    }

    const batLines = [
      "@echo off",
      `set "BASE_DIR=C:\\Users\\USUARIO\\OneDrive\\Documentos\\PROYECTOS"`,
      `if not exist "%BASE_DIR%" set "BASE_DIR=%CD%"`,
      `set "TARGET=%BASE_DIR%\\${repoName}"`,
      `if exist "%TARGET%" (`,
      `  echo La carpeta ya existe en: %TARGET%`,
      `) else (`,
      `  echo Clonando https://github.com/${repo}.git en %TARGET%...`,
      `  git clone https://github.com/${repo}.git "%TARGET%"`,
      `)`,
      `echo Listo: %TARGET%`,
      `pause`,
    ].join("\r\n");

    return new NextResponse(batLines, {
      status: 200,
      headers: {
        "Content-Type": "application/bat; charset=utf-8",
        "Content-Disposition": `attachment; filename="iniciar-${repoName}.bat"`,
      },
    });
  }

  return NextResponse.json({
    repoFullName: repo || null,
    localPath: proyecto.localPath || null,
    cloneCommand,
    canCreateLocal: Boolean(process.env.LOCAL_PROJECTS_DIR && repo),
  });
}

/**
 * POST /api/proyectos/[id]/local-init
 * Clones the linked GitHub repo into LOCAL_PROJECTS_DIR/<repoName> when running locally
 * and saves localPath on the project.
 */
export async function POST(
  request: NextRequest,
  props: { params: Promise<{ id: string }> }
) {
  const auth = await verifyAuthRole(request);
  if (!auth) return NextResponse.json({ error: "No autorizado" }, { status: 401 });

  const baseDir = process.env.LOCAL_PROJECTS_DIR;
  if (!baseDir) {
    return NextResponse.json(
      { error: "LOCAL_PROJECTS_DIR no está configurado en este servidor." },
      { status: 400 }
    );
  }

  const { id } = await props.params;
  const proyecto = await prisma.proyecto.findUnique({
    where: { id },
    select: { githubRepo: true },
  });

  if (!proyecto?.githubRepo || !SAFE_REPO_REGEX.test(proyecto.githubRepo)) {
    return NextResponse.json(
      { error: "El proyecto no tiene un repositorio de GitHub válido." },
      { status: 400 }
    );
  }

  const repoName = proyecto.githubRepo.split("/")[1];
  const resolvedBase = path.resolve(baseDir);
  const targetDir = path.join(resolvedBase, repoName);

  let alreadyExists = false;
  try {
    await access(targetDir);
    alreadyExists = true;
  } catch {
    const repoUrl = `https://github.com/${proyecto.githubRepo}.git`;
    await execFileAsync("git", ["clone", repoUrl, targetDir], { timeout: 60_000 });
  }

  await prisma.proyecto.update({
    where: { id },
    data: { localPath: targetDir },
  });

  return NextResponse.json({
    success: true,
    alreadyExists,
    localPath: targetDir,
  });
}
