import { Injectable, Inject, NotFoundException, BadRequestException } from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import * as schema from '../database/schema';
import { sql } from 'drizzle-orm';
import { CreateMedicationDto } from './dto/create-medication.dto';
import { UpdateMedicationDto } from './dto/update-medication.dto';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';
import { decodeHtmlEntities, removeAccents } from './medication-text.util';
import { MedicationImportService } from './medication-import.service';
import * as crypto from 'crypto';

export { decodeHtmlEntities };

@Injectable()
export class MedicationsService {
  constructor(
    @Inject('DATABASE_CONNECTION')
    private readonly db: NodePgDatabase<typeof schema>,
    private readonly medicationImportService: MedicationImportService,
  ) {}

  /**
   * Fast autocomplete search used in forms.
   * Deduplica por (nome, dosagem) priorizando medicamentos comercializados no último período
   * e não restritos ao ambiente hospitalar, evitando duplicações de laboratório/embalagem na prescrição.
   */
  async search(query: string, activeOnly = true, limit = 30) {
    if (!query || query.trim().length < 2) {
      const activeCondition = activeOnly ? sql`WHERE m.is_active = true` : sql``;
      const res = await this.db.execute(sql`
        SELECT * FROM (
          SELECT DISTINCT ON (UPPER(TRIM(m.name)), UPPER(TRIM(COALESCE(m.dosage, ''))))
            m.id,
            m.name,
            m.substance_description as "substanceDescription",
            m.dosage,
            m.substance_with_dosage as "substanceWithDosage",
            m.presentation,
            m.category,
            m.stripe,
            m.is_active as "isActive",
            m.is_commercialized as "isCommercialized",
            m.hospital_restriction as "hospitalRestriction",
            m.therapeutic_class as "therapeuticClass",
            m.complement,
            l.corporate_name as "laboratory"
          FROM medications m
          LEFT JOIN medicine_laboratories l ON l.id = m.laboratory_id
          ${activeCondition}
          ORDER BY
            UPPER(TRIM(m.name)),
            UPPER(TRIM(COALESCE(m.dosage, ''))),
            m.is_commercialized DESC,
            m.hospital_restriction ASC,
            m.is_active DESC
        ) dedup
        ORDER BY dedup."isCommercialized" DESC, dedup.name ASC
        LIMIT ${limit};
      `);
      return res.rows.map(row => ({
        ...row,
        name: decodeHtmlEntities(row.name as string),
        substanceDescription: decodeHtmlEntities(row.substanceDescription as string),
        substanceWithDosage: decodeHtmlEntities(row.substanceWithDosage as string),
        complement: decodeHtmlEntities(row.complement as string),
        laboratory: decodeHtmlEntities(row.laboratory as string),
      }));
    }

    const clean = removeAccents(decodeHtmlEntities(query.trim()));
    const words = clean.split(/\s+/).filter(Boolean);

    const wordConditions = words.map(w => sql`m.search_text ILIKE ${'%' + w + '%'}`);
    const combinedWhere = sql.join(wordConditions, sql` AND `);
    const activeCondition = activeOnly ? sql`AND m.is_active = true` : sql``;
    const prefixMatch = words[0] + '%';

    const res = await this.db.execute(sql`
      SELECT * FROM (
        SELECT DISTINCT ON (UPPER(TRIM(m.name)), UPPER(TRIM(COALESCE(m.dosage, ''))))
          m.id,
          m.name,
          m.substance_description as "substanceDescription",
          m.dosage,
          m.substance_with_dosage as "substanceWithDosage",
          m.presentation,
          m.category,
          m.stripe,
          m.is_active as "isActive",
          m.is_commercialized as "isCommercialized",
          m.hospital_restriction as "hospitalRestriction",
          m.therapeutic_class as "therapeuticClass",
          m.complement,
          l.corporate_name as "laboratory"
        FROM medications m
        LEFT JOIN medicine_laboratories l ON l.id = m.laboratory_id
        WHERE (${combinedWhere}) ${activeCondition}
        ORDER BY
          UPPER(TRIM(m.name)),
          UPPER(TRIM(COALESCE(m.dosage, ''))),
          m.is_commercialized DESC,
          m.hospital_restriction ASC,
          m.is_active DESC
      ) dedup
      ORDER BY
        (dedup.name ILIKE ${prefixMatch}) DESC,
        dedup."isCommercialized" DESC,
        dedup."hospitalRestriction" ASC,
        dedup.name ASC
      LIMIT ${limit};
    `);

    return res.rows.map(row => ({
      ...row,
      name: decodeHtmlEntities(row.name as string),
      substanceDescription: decodeHtmlEntities(row.substanceDescription as string),
      substanceWithDosage: decodeHtmlEntities(row.substanceWithDosage as string),
      complement: decodeHtmlEntities(row.complement as string),
      laboratory: decodeHtmlEntities(row.laboratory as string),
    }));
  }

  /**
   * Importação mensal idempotente da Lista CMED completa (JSON) via upload administrativo.
   * Utiliza ggrem_code como chave única natural (0 duplicados), extrai dosagens automaticamente
   * e processa em lotes de 500 registros para alta performance.
   */
  async importCmedJsonFile(filePath: string) {
    return this.medicationImportService.importCmedJsonFile(filePath);
  }

  async syncLocalCmed() {
    return this.medicationImportService.syncLocalCmed();
  }

  /**
   * Paginated listing for administrative management table
   */
  async findAll(query: PaginationQueryDto) {
    const page = Math.max(1, Number(query.page) || 1);
    const limit = Math.min(100, Math.max(1, Number(query.limit) || 20));
    const offset = (page - 1) * limit;

    const conditions: any[] = [];

    // Search filter
    if (query.search && query.search.trim()) {
      const clean = removeAccents(decodeHtmlEntities(query.search.trim()));
      const words = clean.split(/\s+/).filter(Boolean);
      if (words.length > 0) {
        const wordConditions = words.map(w => sql`m.search_text ILIKE ${'%' + w + '%'}`);
        conditions.push(sql`(${sql.join(wordConditions, sql` AND `)})`);
      }
    }

    // Status / includeInactive filter
    if (query.status === 'ativo') {
      conditions.push(sql`m.is_active = true`);
    } else if (query.status === 'inativo') {
      conditions.push(sql`m.is_active = false`);
    } else if (String(query.includeInactive) === 'true') {
      // Include all (active + inactive)
    } else {
      // Default: active only
      conditions.push(sql`m.is_active = true`);
    }

    const whereClause = conditions.length > 0
      ? sql`WHERE ${sql.join(conditions, sql` AND `)}`
      : sql``;

    // Sorting
    const sortField = query.sortBy || 'name';
    const isDesc = query.sortOrder === 'desc';

    let orderByClause = isDesc ? sql`m.name DESC` : sql`m.name ASC`;
    if (sortField === 'category') {
      orderByClause = isDesc ? sql`m.category DESC, m.name ASC` : sql`m.category ASC, m.name ASC`;
    } else if (sortField === 'status' || sortField === 'isActive') {
      orderByClause = isDesc ? sql`m.is_active DESC, m.name ASC` : sql`m.is_active ASC, m.name ASC`;
    } else if (sortField === 'createdAt') {
      orderByClause = isDesc ? sql`m.created_at DESC` : sql`m.created_at ASC`;
    } else if (sortField === 'substance' || sortField === 'substanceDescription') {
      orderByClause = isDesc ? sql`m.substance_description DESC, m.name ASC` : sql`m.substance_description ASC, m.name ASC`;
    } else if (sortField === 'laboratory') {
      orderByClause = isDesc ? sql`l.corporate_name DESC, m.name ASC` : sql`l.corporate_name ASC, m.name ASC`;
    } else if (sortField === 'registrationNumber') {
      orderByClause = isDesc ? sql`m.registration_number DESC, m.name ASC` : sql`m.registration_number ASC, m.name ASC`;
    }

    // Execute count and paginated items in parallel
    const [countResult, dataResult] = await Promise.all([
      this.db.execute(sql`
        SELECT COUNT(*) as total
        FROM medications m
        ${whereClause};
      `),
      this.db.execute(sql`
        SELECT 
          m.id,
          m.name,
          m.process_number as "processNumber",
          m.registration_number as "registrationNumber",
          m.category,
          m.reference_medicine as "referenceMedicine",
          m.stripe,
          m.status,
          m.is_active as "isActive",
          m.substance_description as "substanceDescription",
          m.dosage,
          m.substance_with_dosage as "substanceWithDosage",
          m.complement,
          m.atc_code as "atcCode",
          m.created_at as "createdAt",
          m.updated_at as "updatedAt",
          l.corporate_name as "laboratory",
          l.cnpj as "laboratoryCnpj"
        FROM medications m
        LEFT JOIN medicine_laboratories l ON l.id = m.laboratory_id
        ${whereClause}
        ORDER BY ${orderByClause}
        LIMIT ${limit} OFFSET ${offset};
      `),
    ]);

    const total = parseInt(String(countResult.rows[0]?.total || 0), 10);

    const sanitizedData = dataResult.rows.map(row => ({
      ...row,
      name: decodeHtmlEntities(row.name as string),
      substanceDescription: decodeHtmlEntities(row.substanceDescription as string),
      substanceWithDosage: decodeHtmlEntities(row.substanceWithDosage as string),
      complement: decodeHtmlEntities(row.complement as string),
      laboratory: decodeHtmlEntities(row.laboratory as string),
    }));

    return {
      data: sanitizedData,
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    };
  }

  /**
   * Aggregated dashboard metrics for the administration view
   */
  async getStats() {
    const res = await this.db.execute(sql`
      SELECT 
        COUNT(*) as total,
        COUNT(CASE WHEN is_active = true THEN 1 END) as active,
        COUNT(CASE WHEN is_active = false THEN 1 END) as inactive,
        COUNT(CASE WHEN dosage IS NOT NULL THEN 1 END) as "withDosage",
        (SELECT COUNT(*) FROM medicine_laboratories) as laboratories,
        (SELECT COUNT(*) FROM medicine_substances) as substances
      FROM medications;
    `);

    const row = res.rows[0] as any;
    return {
      total: parseInt(row?.total || '0', 10),
      active: parseInt(row?.active || '0', 10),
      inactive: parseInt(row?.inactive || '0', 10),
      withDosage: parseInt(row?.withDosage || '0', 10),
      laboratories: parseInt(row?.laboratories || '0', 10),
      substances: parseInt(row?.substances || '0', 10),
    };
  }

  async findById(id: string): Promise<any> {
    const res = await this.db.execute(sql`
      SELECT 
        m.id,
        m.name,
        m.process_number as "processNumber",
        m.registration_number as "registrationNumber",
        m.laboratory_id as "laboratoryId",
        m.category,
        m.reference_medicine as "referenceMedicine",
        m.stripe,
        m.status,
        m.is_active as "isActive",
        m.substance_description as "substanceDescription",
        m.dosage,
        m.substance_with_dosage as "substanceWithDosage",
        m.complement,
        m.atc_code as "atcCode",
        m.created_at as "createdAt",
        m.updated_at as "updatedAt",
        l.corporate_name as "laboratory",
        l.cnpj as "laboratoryCnpj"
      FROM medications m
      LEFT JOIN medicine_laboratories l ON l.id = m.laboratory_id
      WHERE m.id = ${id}
      LIMIT 1;
    `);

    const med = res.rows[0] as any;
    if (!med) throw new NotFoundException('Medicamento não encontrado.');
    return {
      ...med,
      name: decodeHtmlEntities(med.name),
      substanceDescription: decodeHtmlEntities(med.substanceDescription),
      substanceWithDosage: decodeHtmlEntities(med.substanceWithDosage),
      complement: decodeHtmlEntities(med.complement),
      laboratory: decodeHtmlEntities(med.laboratory),
    };
  }

  async create(dto: CreateMedicationDto) {
    let labId = dto.laboratoryId || null;

    if (!labId && dto.laboratoryName) {
      // Find or create laboratory
      const cnpj = dto.laboratoryCnpj || '00000000000000';
      const existingLab = await this.db.execute(sql`
        SELECT id FROM medicine_laboratories WHERE cnpj = ${cnpj} LIMIT 1;
      `);

      if (existingLab.rows.length > 0) {
        labId = existingLab.rows[0].id as string;
      } else {
        const newLabId = crypto.randomUUID();
        await this.db.execute(sql`
          INSERT INTO medicine_laboratories (id, cnpj, corporate_name)
          VALUES (${newLabId}, ${cnpj}, ${decodeHtmlEntities(dto.laboratoryName)});
        `);
        labId = newLabId;
      }
    }

    const isActive = dto.isActive !== undefined ? dto.isActive : dto.status?.toLowerCase() !== 'inativo';
    const status = isActive ? 'Ativo' : 'Inativo';

    const decodedName = decodeHtmlEntities(dto.name);
    const decodedSubstance = dto.substanceDescription ? decodeHtmlEntities(dto.substanceDescription) : null;
    const decodedComplement = dto.complement ? decodeHtmlEntities(dto.complement) : null;

    let substanceWithDosage = decodedSubstance || null;
    if (decodedSubstance) {
      if (dto.dosage) {
        substanceWithDosage = `${decodedSubstance} ${dto.dosage}`;
      } else if (decodedComplement) {
        substanceWithDosage = `${decodedSubstance} (${decodedComplement})`;
      }
    }

    const searchParts = [
      decodedName,
      substanceWithDosage,
      dto.dosage,
      decodedComplement,
      dto.referenceMedicine,
      dto.laboratoryName ? decodeHtmlEntities(dto.laboratoryName) : null,
    ].filter(Boolean).join(' ');

    const searchText = removeAccents(searchParts);
    const id = crypto.randomUUID();

    await this.db.execute(sql`
      INSERT INTO medications (
        id, name, process_number, registration_number, laboratory_id,
        category, reference_medicine, stripe, status, is_active,
        substance_description, dosage, substance_with_dosage, complement,
        atc_code, search_text
      ) VALUES (
        ${id}, ${decodedName}, ${dto.processNumber || null}, ${dto.registrationNumber || null}, ${labId},
        ${dto.category ? decodeHtmlEntities(dto.category) : null}, ${dto.referenceMedicine || null}, ${dto.stripe || null}, ${status}, ${isActive},
        ${decodedSubstance}, ${dto.dosage || null}, ${substanceWithDosage}, ${decodedComplement},
        ${dto.atcCode || null}, ${searchText}
      );
    `);

    return this.findById(id);
  }

  async update(id: string, dto: UpdateMedicationDto) {
    const current = await this.findById(id);

    const name = dto.name !== undefined ? decodeHtmlEntities(dto.name) : current.name;
    const processNumber = dto.processNumber !== undefined ? dto.processNumber : current.processNumber;
    const registrationNumber = dto.registrationNumber !== undefined ? dto.registrationNumber : current.registrationNumber;
    const laboratoryId = dto.laboratoryId !== undefined ? dto.laboratoryId : current.laboratoryId;
    const category = dto.category !== undefined ? decodeHtmlEntities(dto.category) : current.category;
    const referenceMedicine = dto.referenceMedicine !== undefined ? dto.referenceMedicine : current.referenceMedicine;
    const stripe = dto.stripe !== undefined ? dto.stripe : current.stripe;
    const isActive = dto.isActive !== undefined ? dto.isActive : current.isActive;
    const status = isActive ? 'Ativo' : 'Inativo';
    const substanceDescription = dto.substanceDescription !== undefined ? (dto.substanceDescription ? decodeHtmlEntities(dto.substanceDescription) : null) : current.substanceDescription;
    const dosage = dto.dosage !== undefined ? dto.dosage : current.dosage;
    const complement = dto.complement !== undefined ? (dto.complement ? decodeHtmlEntities(dto.complement) : null) : current.complement;
    const atcCode = dto.atcCode !== undefined ? dto.atcCode : current.atcCode;

    let substanceWithDosage = substanceDescription;
    if (substanceDescription) {
      if (dosage) {
        substanceWithDosage = `${substanceDescription} ${dosage}`;
      } else if (complement) {
        substanceWithDosage = `${substanceDescription} (${complement})`;
      }
    }

    const searchParts = [
      name,
      substanceWithDosage,
      dosage,
      complement,
      referenceMedicine,
      current.laboratory,
    ].filter(Boolean).join(' ');

    const searchText = removeAccents(searchParts);

    await this.db.execute(sql`
      UPDATE medications
      SET 
        name = ${name},
        process_number = ${processNumber},
        registration_number = ${registrationNumber},
        laboratory_id = ${laboratoryId},
        category = ${category},
        reference_medicine = ${referenceMedicine},
        stripe = ${stripe},
        status = ${status},
        is_active = ${isActive},
        substance_description = ${substanceDescription},
        dosage = ${dosage},
        substance_with_dosage = ${substanceWithDosage},
        complement = ${complement},
        atc_code = ${atcCode},
        search_text = ${searchText},
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ${id};
    `);

    return this.findById(id);
  }

  async toggleActive(id: string) {
    const current = await this.findById(id);
    const newActive = !current.isActive;
    const newStatus = newActive ? 'Ativo' : 'Inativo';

    await this.db.execute(sql`
      UPDATE medications
      SET 
        is_active = ${newActive},
        status = ${newStatus},
        updated_at = CURRENT_TIMESTAMP
      WHERE id = ${id};
    `);

    return { id, isActive: newActive, status: newStatus };
  }

  async delete(id: string) {
    await this.findById(id);
    await this.db.execute(sql`DELETE FROM medications WHERE id = ${id};`);
    return { success: true, id };
  }

  /**
   * Process and import CSV file stream with normalization and chunking
   */
  async importCsvFile(filePath: string) {
    return this.medicationImportService.importCsvFile(filePath);
  }

  async syncLocalCsv() {
    return this.medicationImportService.syncLocalCsv();
  }
}
