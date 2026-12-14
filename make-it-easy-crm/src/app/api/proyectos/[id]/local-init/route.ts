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
 * Returns the ready-to-run git clone command and whether server-side local folder creation is enabled.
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
    select: { githubRepo: true },
  });

  if (!proyecto) {
    return NextResponse.json({ error: "Proyecto no encontrado" }, { status: 404 });
  }

  const repo = proyecto.githubRepo || "";
  const repoName = repo.split("/")[1] || "proyecto";
  const cloneCommand = repo
    ? `git clone https://github.com/${repo}.git && cd ${repoName}`
    : "";

  return NextResponse.json({
    repoFullName: repo || null,
    cloneCommand,
    canCreateLocal: Boolean(process.env.LOCAL_PROJECTS_DIR && repo),
  });
}

/**
 * POST /api/proyectos/[id]/local-init
 * Clones the linked GitHub repo into LOCAL_PROJECTS_DIR/<repoName> when running locally.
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

  try {
    await access(targetDir);
    return NextResponse.json({
      success: true,
      alreadyExists: true,
      localPath: targetDir,
    });
  } catch {
    // Directory does not exist yet — proceed to clone
  }

  try {
    const repoUrl = `https://github.com/${proyecto.githubRepo}.git`;
    await execFileAsync("git", ["clone", repoUrl, targetDir], { timeout: 60_000 });
    return NextResponse.json({
      success: true,
      alreadyExists: false,
      localPath: targetDir,
    });
  } catch (error) {
    console.error("POST /api/proyectos/[id]/local-init error:", error);
    return NextResponse.json(
      { error: "No se pudo clonar el repositorio en local." },
      { status: 500 }
    );
  }
}
