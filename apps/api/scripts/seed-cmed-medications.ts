import { Client } from 'pg';
import * as fs from 'fs';
import * as path from 'path';
import * as crypto from 'crypto';
import * as dotenv from 'dotenv';
import { parseCmedRecord, type RawCmedItem, type ParsedCmedRecord } from '../src/medications/cmed-parser.util';

dotenv.config({ path: path.join(__dirname, '../.env') });

function resolveCmedJsonPath(): string {
  const candidates = [
    process.env.CMED_JSON_PATH,
    path.join(__dirname, 'lista-cmed-completa.json'),
    path.resolve(__dirname, '../../../scratch/lista-cmed-completa.json'),
  ].filter((p): p is string => Boolean(p));

  const found = candidates.find((p) => fs.existsSync(p));
  if (!found) {
    throw new Error(
      `Arquivo lista-cmed-completa.json não encontrado. Caminhos verificados:\n- ${candidates.join('\n- ')}`,
    );
  }
  return found;
}

async function ensureCmedColumns(client: Client) {
  await client.query(`
    ALTER TABLE medications ADD COLUMN IF NOT EXISTS ggrem_code TEXT;
    ALTER TABLE medications ADD COLUMN IF NOT EXISTS ean TEXT;
    ALTER TABLE medications ADD COLUMN IF NOT EXISTS is_commercialized BOOLEAN NOT NULL DEFAULT true;
    ALTER TABLE medications ADD COLUMN IF NOT EXISTS hospital_restriction BOOLEAN NOT NULL DEFAULT false;
    ALTER TABLE medications ADD COLUMN IF NOT EXISTS presentation TEXT;
    ALTER TABLE medications ADD COLUMN IF NOT EXISTS therapeutic_class TEXT;
    CREATE UNIQUE INDEX IF NOT EXISTS medications_ggrem_code_key ON medications (ggrem_code);
    CREATE INDEX IF NOT EXISTS medications_ean_idx ON medications (ean);
  `);
}

async function main() {
  const jsonPath = resolveCmedJsonPath();
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL não configurada no ambiente.');
  }

  console.log(`🚀 Iniciando carga oficial CMED a partir de: ${jsonPath}`);
  const raw = JSON.parse(fs.readFileSync(jsonPath, 'utf-8'));
  const items: RawCmedItem[] = Array.isArray(raw)
    ? raw
    : Array.isArray(raw?.data)
      ? raw.data
      : Array.isArray(raw?.content)
        ? raw.content
        : [];

  const parsed: ParsedCmedRecord[] = [];
  for (const item of items) {
    const p = parseCmedRecord(item);
    if (p) parsed.push(p);
  }

  console.log(`📋 Registros CMED válidos para carga: ${parsed.length} (de ${items.length} lidos).`);

  const client = new Client({ connectionString });
  await client.connect();

  try {
    await ensureCmedColumns(client);

    // 1. Upsert de Laboratórios (por CNPJ)
    const labsMap = new Map<string, string>();
    for (const r of parsed) {
      if (r.laboratoryCnpj && r.laboratoryName && !labsMap.has(r.laboratoryCnpj)) {
        labsMap.set(r.laboratoryCnpj, r.laboratoryName);
      }
    }

    const labIdByCnpj = new Map<string, string>();
    const existingLabs = await client.query('SELECT id, cnpj FROM medicine_laboratories');
    for (const row of existingLabs.rows) {
      if (row.cnpj) labIdByCnpj.set(String(row.cnpj).replace(/\D/g, ''), row.id);
    }

    let labsCreated = 0;
    for (const [cnpj, corporateName] of labsMap.entries()) {
      if (!labIdByCnpj.has(cnpj)) {
        const id = crypto.randomUUID();
        const res = await client.query(
          `INSERT INTO medicine_laboratories (id, cnpj, corporate_name, created_at, updated_at)
           VALUES ($1, $2, $3, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
           ON CONFLICT (cnpj) DO UPDATE SET corporate_name = EXCLUDED.corporate_name, updated_at = CURRENT_TIMESTAMP
           RETURNING id`,
          [id, cnpj, corporateName],
        );
        labIdByCnpj.set(cnpj, res.rows[0].id);
        labsCreated++;
      }
    }
    console.log(`🏭 Laboratórios prontos: ${labIdByCnpj.size} (${labsCreated} novos).`);

    // 2. Upsert de Substâncias (por nome)
    const uniqueSubstances = new Set<string>();
    for (const r of parsed) {
      for (const s of r.substances) uniqueSubstances.add(s);
    }

    const substanceIdByName = new Map<string, string>();
    const existingSubs = await client.query('SELECT id, name FROM medicine_substances');
    for (const row of existingSubs.rows) {
      substanceIdByName.set(row.name, row.id);
    }

    let subsCreated = 0;
    for (const subName of uniqueSubstances) {
      if (!substanceIdByName.has(subName)) {
        const id = crypto.randomUUID();
        const res = await client.query(
          `INSERT INTO medicine_substances (id, name, created_at)
           VALUES ($1, $2, CURRENT_TIMESTAMP)
           ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
           RETURNING id`,
          [id, subName],
        );
        substanceIdByName.set(subName, res.rows[0].id);
        subsCreated++;
      }
    }
    console.log(`🧪 Substâncias prontas: ${substanceIdByName.size} (${subsCreated} novas).`);

    // 3. Upsert em lotes de Medicamentos (chave natural: ggrem_code)
    const BATCH_SIZE = 500;
    let totalUpserted = 0;
    let totalRelations = 0;

    for (let i = 0; i < parsed.length; i += BATCH_SIZE) {
      const batch = parsed.slice(i, i + BATCH_SIZE);

      const values: any[] = [];
      const placeholders: string[] = [];

      batch.forEach((rec, idx) => {
        const base = idx * 17;
        placeholders.push(
          `($${base + 1}, $${base + 2}, $${base + 3}, $${base + 4}, $${base + 5}, $${base + 6}, $${base + 7}, $${base + 8}, $${base + 9}, $${base + 10}, $${base + 11}, $${base + 12}, $${base + 13}, $${base + 14}, $${base + 15}, $${base + 16}, $${base + 17}, true, 'Ativo', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
        );
        values.push(
          crypto.randomUUID(),
          rec.name,
          rec.registrationNumber,
          rec.ggremCode,
          rec.ean,
          rec.laboratoryCnpj ? labIdByCnpj.get(rec.laboratoryCnpj) || null : null,
          rec.category,
          rec.stripe,
          rec.isCommercialized,
          rec.hospitalRestriction,
          rec.substanceDescription,
          rec.dosage,
          rec.substanceWithDosage,
          rec.presentation,
          rec.complement,
          rec.atcCode,
          rec.therapeuticClass,
        );
      });

      // Insere/atualiza lote e retorna (id, ggrem_code) para vincular substâncias
      const upsertRes = await client.query(
        `INSERT INTO medications (
          id, name, registration_number, ggrem_code, ean, laboratory_id,
          category, stripe, is_commercialized, hospital_restriction,
          substance_description, dosage, substance_with_dosage, presentation,
          complement, atc_code, therapeutic_class, is_active, status, created_at, updated_at
        ) VALUES ${placeholders.join(', ')}
        ON CONFLICT (ggrem_code) DO UPDATE SET
          name = EXCLUDED.name,
          registration_number = EXCLUDED.registration_number,
          ean = EXCLUDED.ean,
          laboratory_id = EXCLUDED.laboratory_id,
          category = EXCLUDED.category,
          stripe = EXCLUDED.stripe,
          is_commercialized = EXCLUDED.is_commercialized,
          hospital_restriction = EXCLUDED.hospital_restriction,
          substance_description = EXCLUDED.substance_description,
          dosage = EXCLUDED.dosage,
          substance_with_dosage = EXCLUDED.substance_with_dosage,
          presentation = EXCLUDED.presentation,
          complement = EXCLUDED.complement,
          atc_code = EXCLUDED.atc_code,
          therapeutic_class = EXCLUDED.therapeutic_class,
          updated_at = CURRENT_TIMESTAMP
        RETURNING id, ggrem_code`,
        values,
      );

      const medIdByGgrem = new Map<string, string>();
      for (const row of upsertRes.rows) {
        medIdByGgrem.set(row.ggrem_code, row.id);
      }

      // Atualiza search_text do lote em 1 query rápida
      const searchCases: string[] = [];
      const searchParams: any[] = [];
      const searchIds: string[] = [];
      let pIdx = 1;
      for (const rec of batch) {
        const medId = medIdByGgrem.get(rec.ggremCode);
        if (!medId) continue;
        searchCases.push(`WHEN $${pIdx}::uuid THEN $${pIdx + 1}`);
        searchParams.push(medId, rec.searchText);
        searchIds.push(medId);
        pIdx += 2;
      }
      if (searchIds.length > 0) {
        searchParams.push(searchIds);
        await client.query(
          `UPDATE medications SET search_text = CASE id ${searchCases.join(' ')} END WHERE id = ANY($${pIdx}::uuid[])`,
          searchParams,
        );
      }

      // Vincula substâncias N:N em lote
      const relPlaceholders: string[] = [];
      const relValues: any[] = [];
      let rIdx = 1;
      for (const rec of batch) {
        const medId = medIdByGgrem.get(rec.ggremCode);
        if (!medId) continue;
        const seenSubs = new Set<string>();
        for (const subName of rec.substances) {
          const subId = substanceIdByName.get(subName);
          if (!subId || seenSubs.has(subId)) continue;
          seenSubs.add(subId);
          relPlaceholders.push(`($${rIdx}::uuid, $${rIdx + 1}::uuid, $${rIdx + 2})`);
          relValues.push(medId, subId, rec.dosage);
          rIdx += 3;
        }
      }
      if (relPlaceholders.length > 0) {
        await client.query(
          `INSERT INTO medication_substances (medication_id, substance_id, dosage)
           VALUES ${relPlaceholders.join(', ')}
           ON CONFLICT (medication_id, substance_id) DO UPDATE SET dosage = EXCLUDED.dosage`,
          relValues,
        );
        totalRelations += relPlaceholders.length;
      }

      totalUpserted += batch.length;
      if (totalUpserted % 5000 === 0 || totalUpserted === parsed.length) {
        console.log(`   ↳ Progresso: ${totalUpserted}/${parsed.length} medicamentos sincronizados...`);
      }
    }

    console.log('\n=========================================');
    console.log('🎉 Carga CMED finalizada com sucesso!');
    console.log(`💊 Medicamentos sincronizados: ${totalUpserted}`);
    console.log(`🏭 Laboratórios: ${labIdByCnpj.size} | 🧪 Substâncias: ${substanceIdByName.size}`);
    console.log(`🔗 Vínculos medicamento-substância: ${totalRelations}`);
    console.log('=========================================\n');
  } finally {
    await client.end();
  }
}

main().catch((err) => {
  console.error('❌ Erro na carga CMED:', err);
  process.exit(1);
});
