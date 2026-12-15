import { Injectable, Inject, NotFoundException, ForbiddenException } from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { eq, asc, inArray } from 'drizzle-orm';
import * as crypto from 'crypto';
import * as schema from '../database/schema';
import { DATABASE_CONNECTION } from '../database/database.constants';
import { OCI_CATALOG_35, formatSemanticOciProcedureName } from './oci-catalog.data';
import { UpdateOciDefinitionScopeDto } from './dto/oci.dto';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';

@Injectable()
export class OciCatalogService {
  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  /**
   * Garante que o catálogo oficial das 35 OCIs esteja populado mesmo antes do seed manual.
   */
  async ensureCatalogSeeded(): Promise<void> {
    const existing = await this.db
      .select({ id: schema.ociDefinitions.id })
      .from(schema.ociDefinitions)
      .limit(1);

    if (existing.length > 0) return;

    const now = new Date().toISOString();
    for (const item of OCI_CATALOG_35) {
      const defId = crypto.randomUUID();
      await this.db.insert(schema.ociDefinitions).values({
        id: defId,
        sigtapCode: item.sigtapCode,
        formattedCode: item.formattedCode,
        name: item.name,
        specialtyArea: item.specialtyArea,
        defaultExecutionScope: item.defaultExecutionScope,
        slaDays: item.slaDays,
        apacValidityCompetencies: 2,
        minAge: item.minAge,
        maxAge: item.maxAge,
        genderAllowed: item.genderAllowed,
        allowedRequestingCbos: item.allowedRequestingCbos,
        parentOciCodes: item.parentOciCodes,
        sigtapValue: item.sigtapValue,
        clinicalCriteria: item.clinicalCriteria,
        attentionNotes: item.attentionNotes,
        attachNotes: item.attachNotes,
        isActive: true,
        createdAt: now,
        updatedAt: now,
      });

      for (let i = 0; i < item.procedures.length; i++) {
        const p = item.procedures[i];
        await this.db.insert(schema.ociDefinitionProcedures).values({
          id: crypto.randomUUID(),
          ociDefinitionId: defId,
          sigtapCode: p.sigtapCode,
          name: formatSemanticOciProcedureName(p.name, item.specialtyArea, p.category),
          category: p.category,
          isMandatory: p.isMandatory,
          maxQuantity: p.maxQuantity ?? 1,
          sortOrder: i + 1,
          createdAt: now,
        });
      }
    }
  }

  async listDefinitions(filters?: {
    specialtyArea?: string;
    scope?: string;
    search?: string;
    onlyActive?: boolean;
  }) {
    await this.ensureCatalogSeeded();

    const defs = await this.db
      .select()
      .from(schema.ociDefinitions)
      .orderBy(asc(schema.ociDefinitions.sigtapCode));

    const procs = await this.db
      .select()
      .from(schema.ociDefinitionProcedures)
      .orderBy(asc(schema.ociDefinitionProcedures.sortOrder));

    const procsByDef = new Map<string, typeof procs>();
    for (const p of procs) {
      const list = procsByDef.get(p.ociDefinitionId) || [];
      list.push(p);
      procsByDef.set(p.ociDefinitionId, list);
    }

    const searchNorm = (filters?.search || '').trim().toLowerCase();

    return defs
      .filter((d) => {
        if (filters?.onlyActive !== false && !d.isActive) return false;
        if (filters?.specialtyArea && d.specialtyArea !== filters.specialtyArea) return false;
        if (filters?.scope && d.defaultExecutionScope !== filters.scope) return false;
        if (
          searchNorm &&
          !d.name.toLowerCase().includes(searchNorm) &&
          !d.sigtapCode.includes(searchNorm) &&
          !d.formattedCode.toLowerCase().includes(searchNorm)
        ) {
          return false;
        }
        return true;
      })
      .map((d) => ({
        ...d,
        procedures: (procsByDef.get(d.id) || []).map((p) => ({
          ...p,
          name: formatSemanticOciProcedureName(p.name, d.specialtyArea, p.category),
        })),
      }));
  }

  async updateDefinitionScope(user: AuthenticatedUser, id: string, dto: UpdateOciDefinitionScopeDto) {
    const profileName = user?.activeProfileName || '';
    const isAdmin = Boolean(user?.permissions?.includes('admin:access') || profileName === 'Administrador');
    if (!isAdmin) {
      throw new ForbiddenException('Apenas Administradores podem alterar o escopo de execução das OCIs.');
    }

    const [existing] = await this.db
      .select()
      .from(schema.ociDefinitions)
      .where(eq(schema.ociDefinitions.id, id))
      .limit(1);

    if (!existing) {
      throw new NotFoundException('Definição de OCI não encontrada.');
    }

    const [updated] = await this.db
      .update(schema.ociDefinitions)
      .set({
        defaultExecutionScope: dto.defaultExecutionScope,
        ...(typeof dto.isActive === 'boolean' ? { isActive: dto.isActive } : {}),
        updatedAt: new Date().toISOString(),
      })
      .where(eq(schema.ociDefinitions.id, id))
      .returning();

    return updated;
  }

}
