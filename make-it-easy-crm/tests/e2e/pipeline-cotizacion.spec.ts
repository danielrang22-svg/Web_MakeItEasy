import { test, expect, type BrowserContext } from "@playwright/test";
import { SignJWT } from "jose";

async function authenticateContext(context: BrowserContext) {
  const secret = process.env.AUTH_SECRET;
  if (!secret) {
    throw new Error("AUTH_SECRET is required to run authenticated E2E tests");
  }
  const token = await new SignJWT({
    email: "e2e-test@makeiteasycol.com",
    role: "admin",
    nombre: "E2E Tester",
  })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(new TextEncoder().encode(secret));

  await context.addInitScript(() => {
    window.localStorage.setItem("mie_bridge_prompt_dismissed_v1", "1");
  });

  await context.addCookies([
    {
      name: "mie-auth",
      value: token,
      domain: "127.0.0.1",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
    {
      name: "mie-role",
      value: "admin",
      domain: "127.0.0.1",
      path: "/",
      sameSite: "Lax",
    },
  ]);
}

test.describe("Botón unificado Crear/Editar Cotización en Pipeline y Cotizaciones", () => {
  test("redirige a /login si no hay sesión", async ({ page }) => {
    await page.goto("/kanban");
    await expect(page).toHaveURL(/\/login/);
  });

  test("en Pipeline (/kanban) muestra un único botón Crear Cotización con flujo IA y Cargar Cotización adentro", async ({
    page,
    context,
  }) => {
    await authenticateContext(context);
    await page.goto("/kanban");

    await page.getByRole("button", { name: /Agregar a Nuevo/i }).click();

    await expect(page.getByRole("button", { name: "Crear Cotización" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Brief \/ IA/i })).toHaveCount(0);
    await expect(page.getByRole("button", { name: /Cargar Cotiz\./i })).toHaveCount(0);

    await page.getByRole("button", { name: "Crear Cotización" }).click();

    await expect(page.getByRole("heading", { name: "Crear Cotización" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Crear con IA/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Cargar Cotización/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Llenar formulario manualmente/i })).toBeVisible();

    await page.getByRole("button", { name: /Crear con IA/i }).click();
    await expect(page.getByText(/Asistente IA de Cotizaciones \(Paso a Paso\)/i)).toBeVisible();
    await expect(page.getByText(/Moneda de Cotización/i)).toBeVisible();

    await page.getByRole("button", { name: /Cambiar método/i }).click();
    await page.getByRole("button", { name: /Cargar Cotización/i }).click();
    await expect(page.getByText(/Importar Cotización \(PDF\/Word\)/i)).toBeVisible();
    await expect(page.getByText(/Arrastra el archivo aquí o haz clic/i)).toBeVisible();
  });

  test("en módulo /cotizaciones muestra un único botón Crear Cotización en cabecera con el mismo selector", async ({
    page,
    context,
  }) => {
    await authenticateContext(context);
    await page.goto("/cotizaciones");

    await expect(page.getByRole("button", { name: "Crear Cotización" })).toBeVisible();
    await expect(page.getByRole("button", { name: /Nueva con IA/i })).toHaveCount(0);

    await page.getByRole("button", { name: "Crear Cotización" }).click();
    await expect(page.getByRole("button", { name: /Crear con IA/i })).toBeVisible();
    await expect(page.getByRole("button", { name: /Cargar Cotización/i })).toBeVisible();
  });
});
