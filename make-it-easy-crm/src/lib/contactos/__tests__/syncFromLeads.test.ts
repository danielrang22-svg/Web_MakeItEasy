import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import {
  parseContactoTags,
  serializeContacto,
  syncAllLeadsToContactos,
  syncContactoFromLead,
} from '../syncFromLeads';

function createMockDb(initial: {
  leads?: Array<{
    nombreContacto: string;
    empresa: string;
    telefono: string;
    email: string;
    notas: string;
    origenLead: string;
    etapa: string;
  }>;
  contactos?: Array<{
    id: string;
    nombre: string;
    email: string;
    telefono: string;
    empresaNombre: string;
  }>;
  empresas?: Array<{ id: string; nombre: string }>;
}) {
  const leads = initial.leads ?? [];
  const contactos = [...(initial.contactos ?? [])];
  const empresas = initial.empresas ?? [];
  let seq = 1;

  return {
    contactos,
    db: {
      lead: {
        findMany: async () => leads,
      },
      empresa: {
        findMany: async () => empresas,
      },
      contacto: {
        findMany: async () => contactos.map((c) => ({ ...c })),
        create: async ({ data }: { data: Record<string, unknown> }) => {
          const row = {
            id: `c-${seq++}`,
            nombre: String(data.nombre ?? ''),
            cargo: String(data.cargo ?? ''),
            empresaId: (data.empresaId as string | null) ?? null,
            empresaNombre: String(data.empresaNombre ?? ''),
            telefono: String(data.telefono ?? ''),
            telefono2: String(data.telefono2 ?? ''),
            email: String(data.email ?? ''),
            email2: String(data.email2 ?? ''),
            notas: String(data.notas ?? ''),
            tags: String(data.tags ?? ''),
            fechaCreacion: new Date(),
            fechaActualizacion: new Date(),
          };
          contactos.push(row);
          return row;
        },
      },
    } as unknown as Parameters<typeof syncContactoFromLead>[0],
  };
}

describe('contactos syncFromLeads', () => {
  it('parseContactoTags convierte string CSV o array a string[] limpio', () => {
    assert.deepEqual(parseContactoTags('VIP, Lead , , Radar'), ['VIP', 'Lead', 'Radar']);
    assert.deepEqual(parseContactoTags([' A ', '', 'B']), ['A', 'B']);
    assert.deepEqual(parseContactoTags(''), []);
    assert.deepEqual(parseContactoTags(null), []);
  });

  it('serializeContacto siempre devuelve tags como string[]', () => {
    const serialized = serializeContacto({
      id: '1',
      nombre: 'Ana',
      cargo: '',
      empresaId: null,
      empresaNombre: 'Acme',
      telefono: '3001234567',
      telefono2: '',
      email: 'ana@acme.com',
      email2: '',
      notas: '',
      tags: 'Manual,GANADO',
      fechaCreacion: '2026-12-17T00:00:00Z',
      fechaActualizacion: '2026-12-17T00:00:00Z',
    });
    assert.deepEqual(serialized.tags, ['Manual', 'GANADO']);
  });

  it('syncAllLeadsToContactos crea contactos faltantes desde leads existentes sin duplicar', async () => {
    const { db, contactos } = createMockDb({
      leads: [
        {
          nombreContacto: 'Elon Musk',
          empresa: 'SpaceX Finance',
          telefono: '+1 555-0199',
          email: 'elon@spacex.com',
          notas: 'Lead existente',
          origenLead: 'Manual',
          etapa: 'GANADO',
        },
        {
          nombreContacto: 'Elon Musk',
          empresa: 'SpaceX Finance',
          telefono: '+1 555-0199',
          email: 'ELON@SPACEX.COM',
          notas: 'Duplicado por email',
          origenLead: 'Web',
          etapa: 'NUEVO',
        },
      ],
      empresas: [{ id: 'emp-1', nombre: 'spacex finance' }],
    });

    const first = await syncAllLeadsToContactos(db);
    assert.equal(first, 1);
    assert.equal(contactos.length, 1);
    assert.equal((contactos[0] as { empresaId?: string | null }).empresaId, 'emp-1');

    const second = await syncAllLeadsToContactos(db);
    assert.equal(second, 0);
    assert.equal(contactos.length, 1);
  });

  it('syncContactoFromLead evita duplicados por nombre y empresa cuando no hay email', async () => {
    const { db, contactos } = createMockDb({
      contactos: [
        {
          id: 'c-existing',
          nombre: 'Dentales Estudio',
          email: '',
          telefono: '+57 310 322 9348',
          empresaNombre: 'Dentales Estudio',
        },
      ],
    });

    const res = await syncContactoFromLead(db, {
      nombreContacto: 'dentales estudio',
      empresa: 'Dentales Estudio',
      telefono: '',
      email: '',
      notas: '',
      origenLead: 'Radar',
      etapa: 'NUEVO',
    });

    assert.equal(res.created, false);
    assert.equal(res.contactoId, 'c-existing');
    assert.equal(contactos.length, 1);
  });
});
