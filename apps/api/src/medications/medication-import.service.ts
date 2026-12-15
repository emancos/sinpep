import { Injectable, Inject, BadRequestException } from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../database/schema';
import { sql } from 'drizzle-orm';
import { parseCmedRecord, type RawCmedItem, type ParsedCmedRecord } from './cmed-parser.util';
import { decodeHtmlEntities, dosageRegex, parseCSVLine, removeAccents } from './medication-text.util';
import * as fs from 'fs';
import * as path from 'path';
import * as readline from 'readline';
import * as crypto from 'crypto';

@Injectable()
export class MedicationImportService {
  constructor(
    @Inject('DATABASE_CONNECTION')
    private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  /**
   * Importação mensal idempotente da Lista CMED completa (JSON) via upload administrativo.
   * Utiliza ggrem_code como chave única natural (0 duplicados), extrai dosagens automaticamente
   * e processa em lotes de 500 registros para alta performance.
   */
  async importCmedJsonFile(filePath: string) {
    const startTime = Date.now();
    if (!fs.existsSync(filePath)) {
      throw new BadRequestException('Arquivo JSON da CMED não encontrado.');
    }

    let rawData: any;
    try {
      rawData = JSON.parse(fs.readFileSync(filePath, 'utf-8'));
    } catch {
      throw new BadRequestException('O arquivo enviado não é um JSON válido da Lista CMED.');
    }

    const items: RawCmedItem[] = Array.isArray(rawData)
      ? rawData
      : Array.isArray(rawData?.data)
        ? rawData.data
        : Array.isArray(rawData?.content)
          ? rawData.content
          : [];

    if (items.length === 0) {
      throw new BadRequestException('Nenhum registro de medicamento encontrado no JSON enviado.');
    }

    const parsed: ParsedCmedRecord[] = [];
    let totalWithDosage = 0;
    let totalCommercialized = 0;

    for (const item of items) {
      const rec = parseCmedRecord(item);
      if (rec) {
        parsed.push(rec);
        if (rec.dosage) totalWithDosage++;
        if (rec.isCommercialized) totalCommercialized++;
      }
    }

    const labIdByCnpj = new Map<string, string>();
    const existingLabs = await this.db.execute(sql`SELECT id, cnpj FROM medicine_laboratories`);
    for (const row of existingLabs.rows as any[]) {
      if (row.cnpj) labIdByCnpj.set(String(row.cnpj).replace(/\D/g, ''), row.id);
    }

    for (const rec of parsed) {
      if (rec.laboratoryCnpj && rec.laboratoryName && !labIdByCnpj.has(rec.laboratoryCnpj)) {
        const res = await this.db.execute(sql`
          INSERT INTO medicine_laboratories (id, cnpj, corporate_name, created_at, updated_at)
          VALUES (${crypto.randomUUID()}, ${rec.laboratoryCnpj}, ${rec.laboratoryName}, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)
          ON CONFLICT (cnpj) DO UPDATE SET corporate_name = EXCLUDED.corporate_name, updated_at = CURRENT_TIMESTAMP
          RETURNING id
        `);
        labIdByCnpj.set(rec.laboratoryCnpj, (res.rows[0] as any).id);
      }
    }

    const substanceIdByName = new Map<string, string>();
    const existingSubs = await this.db.execute(sql`SELECT id, name FROM medicine_substances`);
    for (const row of existingSubs.rows as any[]) {
      substanceIdByName.set(row.name, row.id);
    }

    for (const rec of parsed) {
      for (const subName of rec.substances) {
        if (!substanceIdByName.has(subName)) {
          const res = await this.db.execute(sql`
            INSERT INTO medicine_substances (id, name, created_at)
            VALUES (${crypto.randomUUID()}, ${subName}, CURRENT_TIMESTAMP)
            ON CONFLICT (name) DO UPDATE SET name = EXCLUDED.name
            RETURNING id
          `);
          substanceIdByName.set(subName, (res.rows[0] as any).id);
        }
      }
    }

    const BATCH_SIZE = 500;
    let upsertedCount = 0;

    for (let i = 0; i < parsed.length; i += BATCH_SIZE) {
      const batch = parsed.slice(i, i + BATCH_SIZE);

      const medRowFragments = batch.map((rec) => {
        const labId = rec.laboratoryCnpj ? labIdByCnpj.get(rec.laboratoryCnpj) || null : null;
        return sql`(
          ${crypto.randomUUID()}, ${rec.name}, ${rec.registrationNumber}, ${rec.ggremCode}, ${rec.ean}, ${labId},
          ${rec.category}, ${rec.stripe}, ${rec.isCommercialized}, ${rec.hospitalRestriction},
          ${rec.substanceDescription}, ${rec.dosage}, ${rec.substanceWithDosage}, ${rec.presentation},
          ${rec.complement}, ${rec.atcCode}, ${rec.therapeuticClass}, ${rec.searchText}, true, 'Ativo', CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
        )`;
      });

      const upsertRes = await this.db.execute(sql`
        INSERT INTO medications (
          id, name, registration_number, ggrem_code, ean, laboratory_id,
          category, stripe, is_commercialized, hospital_restriction,
          substance_description, dosage, substance_with_dosage, presentation,
          complement, atc_code, therapeutic_class, search_text, is_active, status, created_at, updated_at
        ) VALUES ${sql.join(medRowFragments, sql`, `)}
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
          search_text = EXCLUDED.search_text,
          updated_at = CURRENT_TIMESTAMP
        RETURNING id, ggrem_code
      `);

      const medIdByGgrem = new Map<string, string>();
      for (const row of upsertRes.rows as any[]) {
        medIdByGgrem.set(row.ggrem_code, row.id);
      }

      const relFragments: any[] = [];
      for (const rec of batch) {
        const medId = medIdByGgrem.get(rec.ggremCode);
        if (!medId) continue;
        const seenSubs = new Set<string>();
        for (const subName of rec.substances) {
          const subId = substanceIdByName.get(subName);
          if (!subId || seenSubs.has(subId)) continue;
          seenSubs.add(subId);
          relFragments.push(sql`(${medId}::uuid, ${subId}::uuid, ${rec.dosage})`);
        }
      }

      if (relFragments.length > 0) {
        await this.db.execute(sql`
          INSERT INTO medication_substances (medication_id, substance_id, dosage)
          VALUES ${sql.join(relFragments, sql`, `)}
          ON CONFLICT (medication_id, substance_id) DO UPDATE SET dosage = EXCLUDED.dosage
        `);
      }

      upsertedCount += batch.length;
    }

    return {
      success: true,
      totalRead: items.length,
      totalProcessed: upsertedCount,
      totalActive: upsertedCount,
      totalWithDosage,
      totalCommercialized,
      durationMs: Date.now() - startTime,
      laboratoriesCount: labIdByCnpj.size,
      substancesCount: substanceIdByName.size,
    };
  }

  /**
   * Sincroniza a partir do arquivo JSON CMED pré-carregado no servidor
   */
  async syncLocalCmed() {
    const candidates = [
      process.env.CMED_JSON_PATH,
      path.resolve(process.cwd(), 'scripts/lista-cmed-completa.json'),
      path.resolve(process.cwd(), '../../scratch/lista-cmed-completa.json'),
      path.resolve(process.cwd(), 'scratch/lista-cmed-completa.json'),
    ].filter((p): p is string => Boolean(p));

    const foundPath = candidates.find((p) => fs.existsSync(p));
    if (!foundPath) {
      throw new BadRequestException(
        'Arquivo local lista-cmed-completa.json não encontrado no servidor. Envie o arquivo JSON na aba de upload.',
      );
    }

    return this.importCmedJsonFile(foundPath);
  }

  /**
   * Process and import legacy CSV file stream with normalization and chunking
   */
  async importCsvFile(filePath: string) {
    if (!fs.existsSync(filePath)) {
      throw new BadRequestException(`Arquivo não encontrado: ${filePath}`);
    }

    const startTime = Date.now();
    const labMapByCnpj = new Map<string, string>();
    const substanceMapByName = new Map<string, string | null>();

    const stream1 = fs.createReadStream(filePath, { encoding: 'latin1' });
    const rl1 = readline.createInterface({ input: stream1, crlfDelay: Infinity });

    let headers: string[] | null = null;
    let multilineBuffer = '';
    let inQuotes = false;

    for await (const line of rl1) {
      if (!headers) {
        headers = parseCSVLine(line).map((h) => h.trim());
        continue;
      }

      multilineBuffer = inQuotes ? `${multilineBuffer}\n${line}` : line;
      let quoteCount = 0;
      for (let i = 0; i < multilineBuffer.length; i++) {
        if (multilineBuffer[i] === '"') quoteCount++;
      }
      inQuotes = quoteCount % 2 !== 0;

      if (!inQuotes) {
        const f = parseCSVLine(multilineBuffer);
        const cnpj = (f[5] || '').trim();
        const labName = decodeHtmlEntities((f[2] || '').trim());
        const subs = decodeHtmlEntities((f[40] || '').trim());
        const subCode = (f[30] || '').trim();

        if (cnpj && labName && !labMapByCnpj.has(cnpj)) {
          labMapByCnpj.set(cnpj, labName);
        }

        if (subs) {
          const parts = subs.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
          for (const p of parts) {
            if (!substanceMapByName.has(p)) {
              substanceMapByName.set(p, subCode || null);
            }
          }
        }
        multilineBuffer = '';
      }
    }

    const labIdMap = new Map<string, string>();
    const existingLabs = await this.db.execute(sql`SELECT id, cnpj FROM medicine_laboratories;`);
    for (const r of existingLabs.rows) {
      labIdMap.set(String(r.cnpj), String(r.id));
    }

    const newLabs = Array.from(labMapByCnpj.entries()).filter(([cnpj]) => !labIdMap.has(cnpj));
    for (let i = 0; i < newLabs.length; i += 500) {
      for (const [cnpj, name] of newLabs.slice(i, i + 500)) {
        const id = crypto.randomUUID();
        await this.db.execute(sql`
          INSERT INTO medicine_laboratories (id, cnpj, corporate_name)
          VALUES (${id}, ${cnpj}, ${name})
          ON CONFLICT (cnpj) DO UPDATE SET corporate_name = EXCLUDED.corporate_name;
        `);
        labIdMap.set(cnpj, id);
      }
    }

    const substanceIdMap = new Map<string, string>();
    const existingSubs = await this.db.execute(sql`SELECT id, name FROM medicine_substances;`);
    for (const r of existingSubs.rows) {
      substanceIdMap.set(String(r.name), String(r.id));
    }

    const newSubs = Array.from(substanceMapByName.entries()).filter(([name]) => !substanceIdMap.has(name));
    for (let i = 0; i < newSubs.length; i += 500) {
      for (const [name, code] of newSubs.slice(i, i + 500)) {
        const id = crypto.randomUUID();
        await this.db.execute(sql`
          INSERT INTO medicine_substances (id, name, code)
          VALUES (${id}, ${name}, ${code})
          ON CONFLICT (name) DO UPDATE SET code = COALESCE(EXCLUDED.code, medicine_substances.code);
        `);
        substanceIdMap.set(name, id);
      }
    }

    await this.db.execute(sql`TRUNCATE TABLE medication_substances, medications CASCADE;`);

    const stream2 = fs.createReadStream(filePath, { encoding: 'latin1' });
    const rl2 = readline.createInterface({ input: stream2, crlfDelay: Infinity });

    headers = null;
    multilineBuffer = '';
    inQuotes = false;

    let totalProcessed = 0;
    let totalWithDosage = 0;
    let totalActive = 0;

    const BATCH_SIZE = 1000;
    let batchMeds: any[] = [];
    let batchJunctions: any[] = [];

    const flushBatch = async () => {
      if (batchMeds.length === 0) return;

      const medPlaceholders: string[] = [];
      let pIdx = 1;
      for (let i = 0; i < batchMeds.length; i++) {
        medPlaceholders.push(`(
          $${pIdx++}, $${pIdx++}, $${pIdx++}, $${pIdx++}, $${pIdx++},
          $${pIdx++}, $${pIdx++}, $${pIdx++}, $${pIdx++}, $${pIdx++},
          $${pIdx++}, $${pIdx++}, $${pIdx++}, $${pIdx++}, $${pIdx++}, $${pIdx++}
        )`);
      }

      await this.db.execute(sql.raw(`
        INSERT INTO medications (
          id, name, process_number, registration_number, laboratory_id,
          category, reference_medicine, stripe, status, is_active,
          substance_description, dosage, substance_with_dosage, complement,
          atc_code, search_text
        ) VALUES ${medPlaceholders.join(', ')};
      `));

      if (batchJunctions.length > 0) {
        const juncPlaceholders: string[] = [];
        let jIdx = 1;
        for (let i = 0; i < batchJunctions.length; i++) {
          juncPlaceholders.push(`($${jIdx++}, $${jIdx++}, $${jIdx++})`);
        }
        await this.db.execute(sql.raw(`
          INSERT INTO medication_substances (medication_id, substance_id, dosage)
          VALUES ${juncPlaceholders.join(', ')}
          ON CONFLICT DO NOTHING;
        `));
      }

      totalProcessed += batchMeds.length;
      batchMeds = [];
      batchJunctions = [];
    };

    for await (const line of rl2) {
      if (!headers) {
        headers = parseCSVLine(line).map((h) => h.trim());
        continue;
      }

      multilineBuffer = inQuotes ? `${multilineBuffer}\n${line}` : line;
      let quoteCount = 0;
      for (let i = 0; i < multilineBuffer.length; i++) {
        if (multilineBuffer[i] === '"') quoteCount++;
      }
      inQuotes = quoteCount % 2 !== 0;

      if (!inQuotes) {
        const f = parseCSVLine(multilineBuffer);
        const name = decodeHtmlEntities((f[6] || '').trim());
        if (!name) {
          multilineBuffer = '';
          continue;
        }

        const processNumber = (f[0] || '').trim() || null;
        const labName = decodeHtmlEntities((f[2] || '').trim());
        const cnpj = (f[5] || '').trim();
        const registrationNumber = (f[8] || '').trim() || null;
        const category = (f[16] || '').trim() ? decodeHtmlEntities((f[16] || '').trim()) : null;
        const referenceMedicine = (f[17] || '').trim() ? decodeHtmlEntities((f[17] || '').trim()) : null;
        const notifiedProduct = decodeHtmlEntities((f[20] || '').trim());
        const stripe = (f[34] || '').trim() ? decodeHtmlEntities((f[34] || '').trim()) : null;
        const complement = (f[37] || '').trim() ? decodeHtmlEntities((f[37] || '').trim()) : null;
        const substanceDescription = (f[40] || '').trim() ? decodeHtmlEntities((f[40] || '').trim()) : null;
        const status = (f[41] || '').trim() || 'Ativo';
        const atcCode = (f[29] || '').trim() || null;

        const medId = crypto.randomUUID();
        const laboratoryId = cnpj ? labIdMap.get(cnpj) || null : null;
        const isActive = status.toLowerCase() === 'ativo';
        if (isActive) totalActive++;

        const matchComp = complement ? complement.match(dosageRegex) : null;
        const matchProd = name.match(dosageRegex);
        const matchNotif = notifiedProduct ? notifiedProduct.match(dosageRegex) : null;
        const matchRef = referenceMedicine ? referenceMedicine.match(dosageRegex) : null;

        const dosage = matchComp
          ? matchComp[1]
          : matchProd
            ? matchProd[1]
            : matchNotif
              ? matchNotif[1]
              : matchRef
                ? matchRef[1]
                : null;
        if (dosage) totalWithDosage++;

        let substanceWithDosage: string | null = null;
        if (substanceDescription) {
          if (dosage) {
            substanceWithDosage = `${substanceDescription} ${dosage}`;
          } else if (complement && complement.length <= 40) {
            substanceWithDosage = `${substanceDescription} (${complement})`;
          } else {
            substanceWithDosage = substanceDescription;
          }
        }

        const searchParts = [
          name,
          substanceWithDosage || substanceDescription || '',
          dosage || '',
          complement || '',
          referenceMedicine || '',
          labName || '',
        ]
          .filter(Boolean)
          .join(' ');

        batchMeds.push({
          id: medId,
          name,
          processNumber,
          registrationNumber,
          laboratoryId,
          category,
          referenceMedicine,
          stripe,
          status,
          isActive,
          substanceDescription,
          dosage,
          substanceWithDosage,
          complement,
          atcCode,
          searchText: removeAccents(searchParts),
        });

        if (substanceDescription) {
          const parts = substanceDescription.split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
          for (const p of parts) {
            const subId = substanceIdMap.get(p);
            if (subId) {
              batchJunctions.push({ medicationId: medId, substanceId: subId, dosage });
            }
          }
        }

        if (batchMeds.length >= BATCH_SIZE) {
          await flushBatch();
        }
        multilineBuffer = '';
      }
    }

    if (batchMeds.length > 0) {
      await flushBatch();
    }

    return {
      success: true,
      totalProcessed,
      totalActive,
      totalWithDosage,
      durationMs: Date.now() - startTime,
      laboratoriesCount: labIdMap.size,
      substancesCount: substanceIdMap.size,
    };
  }

  async syncLocalCsv() {
    const defaultPath = 'd:\\Projetos\\sinpep\\scratch\\DADOS_ABERTOS_MEDICAMENTOS.csv';
    return this.importCsvFile(defaultPath);
  }
}
