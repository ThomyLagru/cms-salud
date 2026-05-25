import type { APIRoute } from 'astro';

// ── Tipos Airtable ──────────────────────────────────────────────────────────

interface AirtableAttachment {
  url: string;
  filename?: string;
  width?: number;
  height?: number;
}

interface AirtableFields {
  Nombre?: string;
  Categoria?: string;
  Descripcion?: string;
  Precio?: number;
  // Soportamos dos formas en que Airtable puede guardar la imagen:
  //   1. Campo "Attachment": array de objetos { url, filename, ... }
  //   2. Campo "URL" o "Text": string directa con la URL
  Imagen?: AirtableAttachment[] | string;
  Destacado?: boolean;
  Disponible?: boolean;
}

interface AirtableRecord {
  id: string;
  createdTime: string;
  fields: AirtableFields;
}

interface AirtableResponse {
  records: AirtableRecord[];
  offset?: string;
}

export interface Product {
  id: string;
  nombre: string;
  categoria: string;
  descripcion: string;
  precio: number;
  imagen: string | null;
  destacado: boolean;
  disponible: boolean;
}

// ── Helper: extrae la URL de imagen sin importar el tipo de campo ───────────
//
//  Airtable puede devolver la imagen de tres formas distintas:
//    a) Campo Attachment  → [{ url: "https://...", ... }]
//    b) Campo URL / Text  → "https://..."
//    c) Campo vacío       → undefined / null
//
function extractImageUrl(
  field: AirtableAttachment[] | string | undefined | null,
): string | null {
  if (!field) return null;

  // (a) Array de adjuntos — tomamos el primero
  if (Array.isArray(field)) {
    return field[0]?.url ?? null;
  }

  // (b) String directa — validamos que sea una URL antes de usarla
  if (typeof field === 'string') {
    const trimmed = field.trim();
    if (trimmed.startsWith('http://') || trimmed.startsWith('https://')) {
      return trimmed;
    }
  }

  return null;
}

// ── Endpoint ────────────────────────────────────────────────────────────────

export const GET: APIRoute = async () => {
  const token = import.meta.env.AIRTABLE_TOKEN;
  const base  = import.meta.env.AIRTABLE_BASE;
  const table = import.meta.env.AIRTABLE_TABLE;

  if (!token || !base || !table) {
    return new Response(
      JSON.stringify({ error: 'Variables de entorno de Airtable no configuradas.' }),
      { status: 500, headers: { 'Content-Type': 'application/json' } },
    );
  }

  const url = `https://api.airtable.com/v0/${base}/${table}?sort[0][field]=Nombre&sort[0][direction]=asc`;

  let res: Response;
  try {
    res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
    });
  } catch (err) {
    console.error('[Kalos] Error de red al conectar con Airtable:', err);
    return new Response(
      JSON.stringify({ error: 'No se pudo conectar con Airtable.' }),
      { status: 502, headers: { 'Content-Type': 'application/json' } },
    );
  }

  if (!res.ok) {
    const body = await res.text();
    console.error(`[Kalos] Airtable respondió ${res.status}:`, body);
    return new Response(
      JSON.stringify({ error: `Airtable error ${res.status}` }),
      { status: res.status, headers: { 'Content-Type': 'application/json' } },
    );
  }

  const data: AirtableResponse = await res.json();

  const products: Product[] = data.records
    .map((record) => ({
      id:          record.id,
      nombre:      record.fields.Nombre      ?? '',
      categoria:   record.fields.Categoria   ?? 'Sin categoría',
      descripcion: record.fields.Descripcion ?? '',
      precio:      record.fields.Precio      ?? 0,
      // ← fix: maneja tanto attachment array como string URL
      imagen:      extractImageUrl(record.fields.Imagen),
      destacado:   record.fields.Destacado   ?? false,
      disponible:  record.fields.Disponible  ?? false,
    }))
    .filter((p) => p.disponible === true);

  return new Response(JSON.stringify(products), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
  });
};
