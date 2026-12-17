import prisma from "@/lib/prisma";

export interface ParsedTask {
  code: string;
  title: string;
  description: string;
  module: string;
  points: number | null;
  priority: number;
  dueDateStr: string;
  status: string;
}

export interface ParsedPhase {
  title: string;
  objective: string;
  tasks: ParsedTask[];
}

export function parseStatus(statusStr: string): string {
  const s = statusStr.toLowerCase();
  if (s.includes("✅") || s.includes("completada") || s.includes("completado") || s.includes("done")) {
    return "COMPLETADO";
  }
  if (s.includes("🟦") || s.includes("en progreso") || s.includes("progreso") || s.includes("progress")) {
    return "EN_PROGRESO";
  }
  if (s.includes("🔁") || s.includes("revisión") || s.includes("revision") || s.includes("review") || s.includes("pr abierto")) {
    return "REVISION";
  }
  if (s.includes("⚠️") || s.includes("bloqueada") || s.includes("bloqueado") || s.includes("blocked")) {
    return "PENDIENTE";
  }
  return "PENDIENTE";
}

export function parsePriority(priorityStr: string): number {
  const p = priorityStr.toLowerCase();
  if (p.includes("alta") || p.includes("high") || p.includes("urgente") || p.includes("urgent")) {
    return 3;
  }
  if (p.includes("media") || p.includes("medium")) {
    return 2;
  }
  if (p.includes("baja") || p.includes("low")) {
    return 1;
  }
  return 0;
}

export function parseModule(moduleStr: string): string {
  const m = moduleStr.toLowerCase();
  if (m.includes("product") || m.includes("producto") || m.includes("design") || m.includes("diseño")) return "product";
  if (m.includes("bug") || m.includes("fix") || m.includes("error")) return "bug";
  return "development";
}

export function parsePlanMarkdown(markdown: string): ParsedPhase[] {
  const phases: ParsedPhase[] = [];
  
  // Split by "## FASE" or "## Fase"
  const blocks = markdown.split(/##\s+FASE/i);
  
  // Skip the first block (executive summary)
  for (let i = 1; i < blocks.length; i++) {
    const block = blocks[i].split(/\n##\s+(?!FASE\b)/i)[0];
    const lines = block.split("\n");
    
    if (lines.length === 0) continue;
    
    const title = "FASE" + lines[0].trim();
    let objective = "";
    
    // Find objective (lines starting with **Objetivo)
    const objLine = lines.find(l => l.toLowerCase().includes("**objetivo"));
    if (objLine) {
      objective = objLine.replace(/\*\*[Oo]bjetivo[^\*]*\*\*[:]?\s*/, "").trim();
    }
    
    const parsedPhase: ParsedPhase = {
      title,
      objective,
      tasks: []
    };
    
    // Parse table rows
    for (const line of lines) {
      const trimmed = line.trim();
      if (trimmed.startsWith("|") && trimmed.endsWith("|")) {
        const cols = trimmed.split("|").map(c => c.trim());
        // A valid row has at least 9 elements from split
        if (cols.length >= 9) {
          const code = cols[2];
          // Ignore header or separator rows
          if (!code || code === "ID Tarea" || code.startsWith("---")) {
            continue;
          }
          
          const titleCell = cols[3];
          const descCell = cols[4];
          const moduleCell = cols[5];
          const pointsCell = cols[6];
          const prioCell = cols[7];
          const dateCell = cols[8];
          const statusCell = cols[9];
          
          parsedPhase.tasks.push({
            code,
            title: titleCell,
            description: descCell,
            module: parseModule(moduleCell),
            points: parseInt(pointsCell) || null,
            priority: parsePriority(prioCell),
            dueDateStr: dateCell,
            status: parseStatus(statusCell)
          });
        }
      }
    }
    
    phases.push(parsedPhase);
  }
  
  return phases;
}

export interface PlanBranchCandidate {
  branch: string;
  dateIso: string;
}

export function pickMostRecentPlanBranch(candidates: PlanBranchCandidate[]): string | undefined {
  let bestBranch: string | undefined;
  let bestTime = -Infinity;

  for (const c of candidates) {
    if (!c.branch || !c.dateIso) continue;
    const t = Date.parse(c.dateIso);
    if (!Number.isNaN(t) && t > bestTime) {
      bestTime = t;
      bestBranch = c.branch;
    }
  }

  return bestBranch;
}

async function resolveLatestPlanBranch(
  repo: string,
  headers: Record<string, string>
): Promise<string | undefined> {
  try {
    const branchesRes = await fetch(
      `https://api.github.com/repos/${repo}/branches?per_page=30`,
      { headers, cache: "no-store" }
    );
    if (!branchesRes.ok) return undefined;
    const branches = (await branchesRes.json()) as Array<{ name?: string }>;
    if (!Array.isArray(branches) || branches.length === 0) return undefined;
    if (branches.length === 1 && branches[0]?.name) return branches[0].name;

    const checkPathOnBranches = async (planPath: string): Promise<PlanBranchCandidate[]> => {
      const results = await Promise.all(
        branches.map(async (b) => {
          const name = b.name;
          if (!name) return null;
          try {
            const cRes = await fetch(
              `https://api.github.com/repos/${repo}/commits?sha=${encodeURIComponent(name)}&path=${encodeURIComponent(planPath)}&per_page=1`,
              { headers, cache: "no-store" }
            );
            if (!cRes.ok) return null;
            const commits = (await cRes.json()) as Array<{
              commit?: { committer?: { date?: string }; author?: { date?: string } };
            }>;
            const dateIso =
              commits?.[0]?.commit?.committer?.date ||
              commits?.[0]?.commit?.author?.date ||
              "";
            return dateIso ? { branch: name, dateIso } : null;
          } catch {
            return null;
          }
        })
      );
      return results.filter((r): r is PlanBranchCandidate => r !== null);
    };

    let candidates = await checkPathOnBranches("_BLUEPRINT/PLAN_DE_TRABAJO.md");
    if (candidates.length === 0) {
      candidates = await checkPathOnBranches("PLAN_DE_TRABAJO.md");
    }
    return pickMostRecentPlanBranch(candidates);
  } catch {
    return undefined;
  }
}

export async function fetchPlanWithBranchFromGithub(
  repo: string,
  ref?: string
): Promise<{ markdown: string; branch?: string }> {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    throw new Error("GITHUB_TOKEN no configurado en el servidor");
  }

  const headers = {
    "Authorization": `Bearer ${token}`,
    "Accept": "application/vnd.github.v3+json",
  };

  const effectiveRef = ref || (await resolveLatestPlanBranch(repo, headers));
  const refQuery = effectiveRef ? `?ref=${encodeURIComponent(effectiveRef)}` : "";

  let res = await fetch(`https://api.github.com/repos/${repo}/contents/_BLUEPRINT/PLAN_DE_TRABAJO.md${refQuery}`, {
    headers,
    cache: "no-store",
  });
  if (!res.ok) {
    res = await fetch(`https://api.github.com/repos/${repo}/contents/PLAN_DE_TRABAJO.md${refQuery}`, {
      headers,
      cache: "no-store",
    });
  }

  if (!res.ok) {
    throw new Error(`No se pudo encontrar el plan de trabajo en el repositorio (Status ${res.status})`);
  }

  const json = await res.json();
  if (!json || !json.content) {
    throw new Error("Formato de respuesta de GitHub inválido o archivo vacío");
  }

  return {
    markdown: Buffer.from(json.content, "base64").toString("utf-8"),
    branch: effectiveRef,
  };
}

export async function fetchPlanFromGithub(repo: string, ref?: string): Promise<string> {
  const { markdown } = await fetchPlanWithBranchFromGithub(repo, ref);
  return markdown;
}

export async function syncPlanToDb(proyectoId: string, parsedPhases: ParsedPhase[]) {
  // Load existing milestones
  const existingMilestones = await prisma.milestone.findMany({
    where: { proyectoId }
  });
  
  // Load existing tasks
  const existingTasks = await prisma.tarea.findMany({
    where: { proyectoId }
  });
  
  let phasesSynced = 0;
  let tasksSynced = 0;
  
  const parsedTaskCodes = new Set<string>();
  const parsedPhaseNames = new Set<string>();
  
  for (const phase of parsedPhases) {
    parsedPhaseNames.add(phase.title);
    
    // Find or create milestone
    let milestone = existingMilestones.find(m => m.nombre === phase.title);
    if (milestone) {
      milestone = await prisma.milestone.update({
        where: { id: milestone.id },
        data: { descripcion: phase.objective }
      });
    } else {
      milestone = await prisma.milestone.create({
        data: {
          proyectoId,
          nombre: phase.title,
          descripcion: phase.objective
        }
      });
      existingMilestones.push(milestone); // Add to array for reference
    }
    phasesSynced++;
    
    // Process tasks
    for (const task of phase.tasks) {
      parsedTaskCodes.add(task.code);
      const taskTag = `Plan: ${task.code}`;
      
      // Find task by tag
      const existingTask = existingTasks.find(t => {
        if (!t.etiquetas) return false;
        try {
          const tags = JSON.parse(t.etiquetas);
          return Array.isArray(tags) && tags.includes(taskTag);
        } catch {
          return false;
        }
      });
      
      if (existingTask) {
        // Update task
        await prisma.tarea.update({
          where: { id: existingTask.id },
          data: {
            titulo: task.title,
            descripcion: task.description,
            tipo: task.module,
            prioridad: task.priority,
            estimado: task.points,
            estado: task.status,
            milestoneId: milestone.id,
            completadaEn: (task.status === "COMPLETADO" && existingTask.estado !== "COMPLETADO") ? new Date() : existingTask.completadaEn
          }
        });
      } else {
        // Create task
        await prisma.tarea.create({
          data: {
            proyectoId,
            milestoneId: milestone.id,
            titulo: task.title,
            descripcion: task.description,
            tipo: task.module,
            prioridad: task.priority,
            estimado: task.points,
            estado: task.status,
            etiquetas: JSON.stringify([taskTag]),
            completadaEn: task.status === "COMPLETADO" ? new Date() : null
          }
        });
      }
      tasksSynced++;
    }
  }
  
  // Cleanup deleted tasks (tasks that have a Plan tag but are no longer in the markdown)
  let tasksDeleted = 0;
  for (const t of existingTasks) {
    if (t.etiquetas) {
      try {
        const tags = JSON.parse(t.etiquetas);
        const planTag = tags.find((tag: string) => tag.startsWith("Plan: "));
        if (planTag) {
          const code = planTag.replace("Plan: ", "");
          if (!parsedTaskCodes.has(code)) {
            // Task is in DB but not in parsed markdown plan -> delete it
            await prisma.tarea.delete({ where: { id: t.id } });
            tasksDeleted++;
          }
        }
      } catch (e) {
        // Ignore invalid json
      }
    }
  }
  
  // Cleanup deleted milestones (milestones that are no longer in the markdown plan)
  for (const m of existingMilestones) {
    if (!parsedPhaseNames.has(m.nombre)) {
      // First delete its tasks to avoid FK errors
      await prisma.tarea.deleteMany({ where: { milestoneId: m.id } });
      await prisma.milestone.delete({ where: { id: m.id } });
    }
  }
  
  return { success: true, phasesSynced, tasksSynced, tasksDeleted };
}

export async function commitPlanToGithub(
  repo: string,
  markdown: string,
  message: string,
  branch?: string
): Promise<{ success: boolean; sha?: string; branch?: string; unchanged?: boolean }> {
  const token = process.env.GITHUB_TOKEN;
  if (!token) {
    throw new Error("GITHUB_TOKEN no configurado en el servidor");
  }

  const headers = {
    "Authorization": `Bearer ${token}`,
    "Accept": "application/vnd.github.v3+json",
    "Content-Type": "application/json",
  };

  // Validate requested branch exists on GitHub; fall back to repo default branch if local branch isn't pushed yet
  let targetBranch: string | undefined;
  const cleanBranch = typeof branch === "string" && branch.trim() && branch.trim() !== "HEAD" ? branch.trim() : undefined;
  if (cleanBranch) {
    try {
      const branchRes = await fetch(
        `https://api.github.com/repos/${repo}/branches/${encodeURIComponent(cleanBranch)}`,
        { headers, cache: "no-store" }
      );
      if (branchRes.ok) {
        targetBranch = cleanBranch;
      }
    } catch {
      targetBranch = undefined;
    }
  }

  // 1. Check existing _BLUEPRINT/PLAN_DE_TRABAJO.md on target branch to get SHA and detect unchanged content
  let sha: string | undefined;
  const targetPath = "_BLUEPRINT/PLAN_DE_TRABAJO.md";
  const refQuery = targetBranch ? `?ref=${encodeURIComponent(targetBranch)}` : "";

  try {
    const res = await fetch(
      `https://api.github.com/repos/${repo}/contents/${targetPath}${refQuery}`,
      { headers, cache: "no-store" }
    );
    if (res.ok) {
      const data = await res.json();
      sha = data.sha;
      if (typeof data.content === "string") {
        const existingContent = Buffer.from(data.content, "base64").toString("utf-8");
        const normExisting = existingContent.replace(/\r\n/g, "\n").trimEnd();
        const normIncoming = markdown.replace(/\r\n/g, "\n").trimEnd();
        if (normExisting === normIncoming) {
          return { success: true, sha, branch: targetBranch, unchanged: true };
        }
      }
    }
  } catch (err) {
    console.warn("[commitPlanToGithub] Error checking existing file: ", err);
  }

  // 2. Base64 encode the markdown content
  const contentBase64 = Buffer.from(markdown, "utf-8").toString("base64");

  // 3. Perform the PUT request to create/update _BLUEPRINT/PLAN_DE_TRABAJO.md
  const putUrl = `https://api.github.com/repos/${repo}/contents/${targetPath}`;
  const body: Record<string, unknown> = {
    message,
    content: contentBase64,
  };
  if (sha) body.sha = sha;
  if (targetBranch) body.branch = targetBranch;

  const putRes = await fetch(putUrl, {
    method: "PUT",
    headers,
    body: JSON.stringify(body),
  });

  if (!putRes.ok) {
    const errorText = await putRes.text();
    throw new Error(`Failed to commit file to GitHub (Status ${putRes.status}): ${errorText}`);
  }

  const putData = await putRes.json();
  return { success: true, sha: putData.content?.sha, branch: targetBranch, unchanged: false };
}

function statusToEmoji(estado: string): string {
  switch (estado) {
    case "COMPLETADO":
      return "✅ Completada";
    case "EN_PROGRESO":
      return "🔄 En progreso";
    case "REVISION":
      return "👀 En revisión";
    default:
      return "⬜ Pendiente";
  }
}

function priorityToLabel(prioridad: number): string {
  if (prioridad >= 3) return "Alta";
  if (prioridad === 1) return "Baja";
  return "Media";
}

function extractPlanCode(etiquetas: string | null): string | null {
  if (!etiquetas) return null;
  try {
    const tags = JSON.parse(etiquetas);
    if (Array.isArray(tags)) {
      const planTag = tags.find((t) => typeof t === "string" && t.startsWith("Plan: "));
      if (planTag) return planTag.replace("Plan: ", "").trim();
    }
  } catch {
    // ignore invalid JSON
  }
  return null;
}

export interface PlanTaskSyncInput {
  titulo: string;
  estado: string;
  etiquetas: string | null;
  descripcion?: string | null;
  tipo?: string | null;
  prioridad?: number;
  estimado?: number | null;
  milestoneNombre?: string | null;
}

/**
 * Updates task statuses in an existing Vibe Forge _BLUEPRINT/PLAN_DE_TRABAJO.md
 * and appends new CRM tasks to their corresponding FASE table while preserving
 * custom headers, IDs (0.1, 1.1...), and ## Bitácora de cambios.
 */
export function updateExistingPlanMarkdown(
  markdown: string,
  tasks: PlanTaskSyncInput[]
): string {
  const byCode = new Map<string, PlanTaskSyncInput>();
  const byTitle = new Map<string, PlanTaskSyncInput>();
  for (const t of tasks) {
    const code = extractPlanCode(t.etiquetas);
    if (code) byCode.set(code, t);
    byTitle.set(t.titulo.trim().toLowerCase(), t);
  }

  const matchedTasks = new Set<PlanTaskSyncInput>();
  const lines = markdown.split("\n");
  let inPhaseSection = false;
  let currentPhaseIdx = -1;
  const phaseSections: Array<{
    title: string;
    phaseNum: string;
    lastTableLineIdx: number;
    rowCount: number;
  }> = [];

  const updatedLines = lines.map((line, lineIdx) => {
    const trimmed = line.trim();
    const faseMatch = trimmed.match(/^##\s+FASE\s*([^:]*):?\s*(.*)$/i);
    if (faseMatch) {
      inPhaseSection = true;
      currentPhaseIdx = phaseSections.length;
      phaseSections.push({
        title: trimmed.replace(/^##\s+/, "").trim(),
        phaseNum: (faseMatch[1] || String(currentPhaseIdx)).trim() || String(currentPhaseIdx),
        lastTableLineIdx: -1,
        rowCount: 0,
      });
      return line;
    }
    if (/^##\s+/i.test(trimmed)) {
      inPhaseSection = false;
      currentPhaseIdx = -1;
      return line;
    }
    if (inPhaseSection && currentPhaseIdx >= 0 && trimmed.startsWith("|") && trimmed.endsWith("|")) {
      phaseSections[currentPhaseIdx].lastTableLineIdx = lineIdx;
      const cols = line.split("|");
      if (cols.length >= 10) {
        const code = cols[2].trim();
        const title = cols[3].trim();
        if (!code || code === "ID Tarea" || code.startsWith("---")) return line;
        phaseSections[currentPhaseIdx].rowCount++;
        const matched = byCode.get(code) ?? byTitle.get(title.toLowerCase());
        if (matched) {
          matchedTasks.add(matched);
          cols[9] = ` ${statusToEmoji(matched.estado)} `;
          return cols.join("|");
        }
      }
    }
    return line;
  });

  const unmatchedTasks = tasks.filter((t) => !matchedTasks.has(t));
  if (unmatchedTasks.length === 0 || phaseSections.length === 0) {
    return updatedLines.join("\n");
  }

  // Group insertions by target phase section index
  const insertionsByIdx = new Map<number, string[]>();
  for (const t of unmatchedTasks) {
    let targetIdx = phaseSections.length - 1;
    if (t.milestoneNombre) {
      const mNorm = t.milestoneNombre.trim().toLowerCase();
      const foundIdx = phaseSections.findIndex(
        (p) =>
          p.title.toLowerCase() === mNorm ||
          p.title.toLowerCase().includes(mNorm) ||
          mNorm.includes(p.title.toLowerCase())
      );
      if (foundIdx >= 0) targetIdx = foundIdx;
    }
    const sec = phaseSections[targetIdx];
    if (sec.lastTableLineIdx < 0) continue;

    sec.rowCount++;
    const rowCode = `${sec.phaseNum}.${sec.rowCount}`;
    const desc = (t.descripcion || "Sin descripción").replace(/[\r\n|]+/g, " ").trim();
    const title = t.titulo.replace(/[\r\n|]+/g, " ").trim();
    const row = `| ${sec.rowCount} | ${rowCode} | ${title} | ${desc} | ${t.tipo || "development"} | ${t.estimado || 3} | ${priorityToLabel(t.prioridad ?? 0)} | - | ${statusToEmoji(t.estado)} |`;
    const list = insertionsByIdx.get(targetIdx) || [];
    list.push(row);
    insertionsByIdx.set(targetIdx, list);
  }

  // Insert from bottom to top so line indices remain valid
  const sortedEntries = Array.from(insertionsByIdx.entries()).sort(
    (a, b) => phaseSections[b[0]].lastTableLineIdx - phaseSections[a[0]].lastTableLineIdx
  );
  for (const [secIdx, newRows] of sortedEntries) {
    const insertAt = phaseSections[secIdx].lastTableLineIdx + 1;
    updatedLines.splice(insertAt, 0, ...newRows);
  }

  return updatedLines.join("\n");
}

/**
 * Rebuilds or updates _BLUEPRINT/PLAN_DE_TRABAJO.md from DB milestones & tasks and commits it to GitHub.
 */
export async function exportProjectPlanToGithub(
  proyectoId: string
): Promise<{ updated: boolean; reason?: string }> {
  if (!process.env.GITHUB_TOKEN) {
    throw new Error("GITHUB_TOKEN no configurado en el servidor");
  }

  const project = await prisma.proyecto.findUnique({
    where: { id: proyectoId },
    include: {
      milestones: { orderBy: { createdAt: "asc" } },
      tareas: { where: { parentId: null }, orderBy: { createdAt: "asc" } },
    },
  });

  if (!project || !project.githubRepo) {
    throw new Error("El proyecto no tiene repositorio de GitHub vinculado");
  }
  if (project.tareas.length === 0) {
    return { updated: false, reason: "El proyecto no tiene tareas para exportar" };
  }

  let existingMd: string | null = null;
  try {
    existingMd = await fetchPlanFromGithub(project.githubRepo);
  } catch (err: unknown) {
    const msg = err instanceof Error ? err.message : "";
    if (!msg.includes("No se pudo encontrar el plan de trabajo")) {
      throw err;
    }
  }

  if (existingMd !== null) {
    const milestoneNameById = new Map(project.milestones.map((m) => [m.id, m.nombre]));
    const updatedMd = updateExistingPlanMarkdown(
      existingMd,
      project.tareas.map((t) => ({
        titulo: t.titulo,
        estado: t.estado,
        etiquetas: t.etiquetas,
        descripcion: t.descripcion,
        tipo: t.tipo,
        prioridad: t.prioridad,
        estimado: t.estimado,
        milestoneNombre: t.milestoneId ? milestoneNameById.get(t.milestoneId) || null : null,
      }))
    );
    if (updatedMd !== existingMd) {
      await commitPlanToGithub(
        project.githubRepo,
        updatedMd,
        "chore(sync): actualiza estados en _BLUEPRINT/PLAN_DE_TRABAJO.md desde CRM"
      );
      return { updated: true };
    }
    return { updated: false, reason: "El plan en GitHub ya está al día con el CRM" };
  }

  const milestones =
    project.milestones.length > 0
      ? project.milestones
      : [{ id: "__default__", nombre: "General", descripcion: "Tareas del proyecto" }];

  let md = `# Plan de Trabajo: ${project.titulo}\n`;
  md += `**Actualizado desde CRM:** ${new Date().toISOString().split("T")[0]}\n\n---\n\n`;

  milestones.forEach((m, phaseIdx) => {
    const phaseNum = phaseIdx + 1;
    const tasks =
      m.id === "__default__"
        ? project.tareas
        : project.tareas.filter((t) => t.milestoneId === m.id);
    if (tasks.length === 0) return;

    const totalPts = tasks.reduce((acc, t) => acc + (t.estimado || 0), 0);
    md += `## FASE ${phaseNum}: ${m.nombre.replace(/^FASE\s+\d+:\s*/i, "")}\n`;
    md += `**Objetivo de la fase:** ${m.descripcion || "Por definir"}\n`;
    md += `**Puntos totales:** ${totalPts}\n\n`;
    md += `| # | ID Tarea | Tarea | Descripción | Módulo | Puntos | Prioridad | Fecha | Estado |\n`;
    md += `|---|----------|-------|-------------|--------|--------|-----------|-------|--------|\n`;

    tasks.forEach((t, idx) => {
      const code = `${phaseNum}.${idx + 1}`;
      const desc = (t.descripcion || "Sin descripción").replace(/[\r\n|]+/g, " ").trim();
      const title = t.titulo.replace(/[\r\n|]+/g, " ").trim();
      md += `| ${code} | T${code} | ${title} | ${desc} | ${t.tipo || "development"} | ${t.estimado || 3} | ${priorityToLabel(t.prioridad)} | - | ${statusToEmoji(t.estado)} |\n`;
    });
    md += `\n---\n\n`;
  });

  await commitPlanToGithub(
    project.githubRepo,
    md,
    "chore(sync): actualiza _BLUEPRINT/PLAN_DE_TRABAJO.md desde CRM"
  );
  return { updated: true };
}

