import type { APIRoute } from 'astro';

// Tipos del mapeo de Airtable → Kalos
interface AirtableAttachment {
  url: string;
  filename?: string;
}

interface AirtableFields {
  Nombre?: string;
  Categoria?: string;
  Descripcion?: string;
  Precio?: number;
  Imagen?: AirtableAttachment[];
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

  // Airtable limita a 100 registros por request.
  // Para catálogos grandes, implementar paginación con el campo "offset".
  const url = `https://api.airtable.com/v0/${base}/${table}?sort[0][field]=Nombre&sort[0][direction]=asc`;

  let res: Response;
  try {
    res = await fetch(url, {
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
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

  // Mapear y filtrar sólo los disponibles
  const products: Product[] = data.records
    .map((record) => ({
      id: record.id,
      nombre:      record.fields.Nombre      ?? '',
      categoria:   record.fields.Categoria   ?? 'Sin categoría',
      descripcion: record.fields.Descripcion ?? '',
      precio:      record.fields.Precio      ?? 0,
      imagen:      record.fields.Imagen?.[0]?.url ?? null,
      destacado:   record.fields.Destacado   ?? false,
      disponible:  record.fields.Disponible  ?? false,
    }))
    .filter((p) => p.disponible === true);

  return new Response(JSON.stringify(products), {
    status: 200,
    headers: {
      'Content-Type': 'application/json',
      // No cachear en CDN — los datos vienen de Airtable en tiempo real
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    },
  });
};
