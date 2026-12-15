import { Injectable, Logger, Optional } from '@nestjs/common';
import * as schema from '../database';
import { eq, and, ilike, or, inArray, notInArray } from 'drizzle-orm';
import * as crypto from 'crypto';
import { IntegraSusService } from '../integra-sus/integra-sus.service';
import { getDefaultExecutingCnes } from '../common/constants/executing-unit.constants';

@Injectable()
export class EsusDoctorImporterService {
  private readonly logger = new Logger(EsusDoctorImporterService.name);

  constructor(
    @Optional() private readonly integraSusService?: IntegraSusService,
  ) {}

  async resolveDoctorCnesInfo(
    tx: any,
    doc: {
      name?: string;
      cpf?: string;
      cns?: string;
      crm?: string;
      targetCnes?: string;
      defaultHealthCenterId?: string;
    },
    cnesDoctorCache?: Map<string, { healthCenterId?: string; specialtyIds: string[] }>,
    healthCenterCache?: Map<string, string>,
    specialtyCache?: Map<string, string>,
  ): Promise<{ healthCenterId?: string; specialtyIds: string[] }> {
    const rawName = (doc.name || '').trim();
    const cleanCns = String(doc.cns || '').replace(/\D/g, '');
    const cleanCpf = String(doc.cpf || '').replace(/\D/g, '');

    const cacheKey = (cleanCns || cleanCpf || rawName).toUpperCase();
    if (cnesDoctorCache?.has(cacheKey)) {
      return cnesDoctorCache.get(cacheKey)!;
    }

    let profData: any = null;
    if (this.integraSusService) {
      try {
        profData = await this.integraSusService.findProfessionalInCnes({
          cns: cleanCns,
          cpf: cleanCpf,
          nome: rawName,
          cnes: doc.targetCnes,
        });
      } catch (err: any) {
        this.logger.warn(`Falha na busca CNES para ${rawName}: ${err.message}`);
      }
    }

    let resolvedHcId = doc.defaultHealthCenterId;
    let resolvedSpecialtyIds: string[] = [];

    if (profData && Array.isArray(profData.unidades) && profData.unidades.length > 0) {
      const defaultExecutingCnes = getDefaultExecutingCnes();
      const targetCnes = (doc.targetCnes || defaultExecutingCnes).trim();

      // 1. Procura vínculo na unidade executante prioritária (ex: Policlínica padrão ou a indicada no pedido)
      let matchedUnit = profData.unidades.find(
        (u: any) => String(u.codigo || u.cnes || '').trim() === targetCnes
      );

      // 2. Se não achou na unidade executante indicada, procura na unidade executante padrão configurada
      if (!matchedUnit) {
        matchedUnit = profData.unidades.find(
          (u: any) => String(u.codigo || u.cnes || '').trim() === defaultExecutingCnes
        );
      }

      // 3. Se ainda não achou, procura em qualquer unidade executante do município no banco
      if (!matchedUnit) {
        const [execHc] = await tx
          .select({ id: schema.healthCenters.id, cnes: schema.healthCenters.cnes })
          .from(schema.healthCenters)
          .where(and(
            eq(schema.healthCenters.stExecutante, true),
            inArray(schema.healthCenters.cnes, profData.unidades.map((u: any) => String(u.codigo || u.cnes || '').trim()))
          ))
          .limit(1);
        if (execHc) {
          matchedUnit = profData.unidades.find((u: any) => String(u.codigo || u.cnes || '').trim() === execHc.cnes);
        }
      }

      // 4. Se não tem vínculo em executante, procura qualquer unidade municipal cadastrada
      if (!matchedUnit) {
        for (const u of profData.unidades) {
          const uCnes = String(u.codigo || u.cnes || '').trim();
          if (healthCenterCache?.has(uCnes)) {
            matchedUnit = u;
            break;
          }
        }
      }

      if (matchedUnit) {
        const unitCnes = String(matchedUnit.codigo || matchedUnit.cnes || '').trim();
        // Resolve health center id
        if (healthCenterCache?.has(unitCnes)) {
          resolvedHcId = healthCenterCache.get(unitCnes)!;
        } else {
          const [foundHc] = await tx
            .select({ id: schema.healthCenters.id })
            .from(schema.healthCenters)
            .where(eq(schema.healthCenters.cnes, unitCnes))
            .limit(1);
          if (foundHc) {
            resolvedHcId = foundHc.id;
            healthCenterCache?.set(unitCnes, foundHc.id);
          }
        }

        // Resolve CBO / Especialidade da unidade
        const cboCodigo = matchedUnit.cbo?.codigo ? String(matchedUnit.cbo.codigo).trim() : null;
        const cboNome = matchedUnit.cbo?.nome ? String(matchedUnit.cbo.nome).trim() : null;

        if (cboCodigo) {
          if (specialtyCache?.has(`cbo:${cboCodigo}`)) {
            resolvedSpecialtyIds.push(specialtyCache.get(`cbo:${cboCodigo}`)!);
          } else {
            const [spec] = await tx
              .select({ id: schema.specialties.id })
              .from(schema.specialties)
              .where(eq(schema.specialties.cbo, cboCodigo))
              .limit(1);
            if (spec) {
              resolvedSpecialtyIds.push(spec.id);
              specialtyCache?.set(`cbo:${cboCodigo}`, spec.id);
            }
          }
        } else if (cboNome) {
          const [spec] = await tx
            .select({ id: schema.specialties.id })
            .from(schema.specialties)
            .where(ilike(schema.specialties.name, `%${cboNome}%`))
            .limit(1);
          if (spec) {
            resolvedSpecialtyIds.push(spec.id);
          }
        }
      }
    }

    const result = {
      healthCenterId: resolvedHcId,
      specialtyIds: resolvedSpecialtyIds,
    };
    cnesDoctorCache?.set(cacheKey, result);
    return result;
  }

  /**
   * Resolução precisa da especialidade médica a partir dos dados do e-SUS e das 62 especialidades oficiais
   */
  async resolveSpecialtyId(
    tx: any,
    procName?: string,
    cboCode?: string,
    specialtyCache?: Map<string, string>,
  ): Promise<string | null> {
    const cacheKey = `${cboCode || ''}_${procName || ''}`.trim();
    if (cacheKey && specialtyCache?.has(cacheKey)) {
      return specialtyCache.get(cacheKey)!;
    }

    // 1. Busca por CBO exato (6 dígitos)
    if (cboCode && cboCode.trim().length >= 4) {
      const cleanCbo = cboCode.trim();
      const [found] = await tx
        .select({ id: schema.specialties.id })
        .from(schema.specialties)
        .where(eq(schema.specialties.cbo, cleanCbo))
        .limit(1);
      if (found) {
        if (cacheKey) specialtyCache?.set(cacheKey, found.id);
        return found.id;
      }
    }

    // 2. Mapeamento semântico por radical e termos de especialidades
    const norm = (procName || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toUpperCase();

    let targetCbo: string | null = null;
    if (norm.includes('CARDIOLOG')) targetCbo = '225120';
    else if (norm.includes('ORTOPED') || norm.includes('TRAUMATO')) targetCbo = '225270';
    else if (norm.includes('PEDIAT') || norm.includes('INFANTIL')) targetCbo = '225124';
    else if (norm.includes('PSIQUIAT') || norm.includes('MENTAL')) targetCbo = '225133';
    else if (norm.includes('DERMATO')) targetCbo = '225135';
    else if (norm.includes('GINECO') || norm.includes('OBSTETR')) targetCbo = '225250';
    else if (norm.includes('UROLOG')) targetCbo = '225285';
    else if (norm.includes('OFTALMO')) targetCbo = '225265';
    else if (norm.includes('OTORRINO')) targetCbo = '225275';
    else if (norm.includes('ENDOCRINO') || norm.includes('METABOL')) targetCbo = '225155';
    else if (norm.includes('NEUROCIRURG')) targetCbo = '225260';
    else if (norm.includes('NEUROLOG')) targetCbo = '225112';
    else if (norm.includes('GASTRO')) targetCbo = '225165';
    else if (norm.includes('REUMATO')) targetCbo = '225136';
    else if (norm.includes('ANGIOLOG') || norm.includes('VASCULAR')) targetCbo = '225203';
    else if (norm.includes('INFECTO')) targetCbo = '225103';
    else if (norm.includes('PNEUMO')) targetCbo = '225127';
    else if (norm.includes('NEFROLOG')) targetCbo = '225109';
    else if (norm.includes('GERIAT')) targetCbo = '225180';
    else if (norm.includes('HEMATO')) targetCbo = '225185';
    else if (norm.includes('MASTOLOG')) targetCbo = '225255';
    else if (norm.includes('COLOPROCTO')) targetCbo = '225280';
    else if (norm.includes('ALERG') || norm.includes('IMUNO')) targetCbo = '225110';
    else if (norm.includes('ONCOLOG') || norm.includes('CANCER')) targetCbo = '225121';
    else if (norm.includes('CIRURGIA GERAL')) targetCbo = '225225';
    else if (norm.includes('ENDOSCOP')) targetCbo = '225310';
    else if (norm.includes('ULTRASS') || norm.includes('TOMOGRAF') || norm.includes('RESSON') || norm.includes('RADIOLOG') || norm.includes('MAMOGRAF')) targetCbo = '225320';
    else if (norm.includes('CITOPATOL')) targetCbo = '225305';
    else if (norm.includes('ANATOMOPATOL') || norm.includes('BIOPSIA')) targetCbo = '225148';
    else if (norm.includes('FAMILIA') || norm.includes('ESF')) targetCbo = '225130';
    else if (norm.includes('GENERALISTA')) targetCbo = '225170';
    else if (norm.includes('CLINIC') || norm.includes('CONSULTA')) targetCbo = '225125';

    if (targetCbo) {
      const [found] = await tx
        .select({ id: schema.specialties.id })
        .from(schema.specialties)
        .where(eq(schema.specialties.cbo, targetCbo))
        .limit(1);
      if (found) {
        if (cacheKey) specialtyCache?.set(cacheKey, found.id);
        return found.id;
      }
    }

    // 3. Fallback: busca por termo na tabela de especialidades
    const cleanTerm = norm
      .replace(/^CONSULTA\s+(EM|DE)\s+/i, '')
      .trim()
      .split(' ')[0];
    if (cleanTerm && cleanTerm.length >= 4) {
      const [found] = await tx
        .select({ id: schema.specialties.id })
        .from(schema.specialties)
        .where(ilike(schema.specialties.name, `%${cleanTerm}%`))
        .limit(1);
      if (found) {
        if (cacheKey) specialtyCache?.set(cacheKey, found.id);
        return found.id;
      }
    }

    // 4. Fallback final: Médico clínico geral (225125) ou primeiro do banco
    const [defaultSpec] = await tx
      .select({ id: schema.specialties.id })
      .from(schema.specialties)
      .where(eq(schema.specialties.cbo, '225125'))
      .limit(1);

    if (defaultSpec) {
      if (cacheKey) specialtyCache?.set(cacheKey, defaultSpec.id);
      return defaultSpec.id;
    }

    const [firstSpec] = await tx.select({ id: schema.specialties.id }).from(schema.specialties).limit(1);
    if (firstSpec) {
      if (cacheKey) specialtyCache?.set(cacheKey, firstSpec.id);
      return firstSpec.id;
    }

    return null;
  }

  /**
   * Auto-registro ou atualização de médico durante a importação em lote
   */
  async autoRegisterDoctorInBatch(
    tx: any,
    doctorData: {
      name?: string;
      cpf?: string;
      cns?: string;
      crm?: string;
      healthCenterId: string;
      procedureId?: string | null;
      specialtyId?: string | null;
      specialtyIds?: string[];
      nowTz: string;
      isExecutingDoctor?: boolean;
    },
    medicoProfileId: string,
    doctorCache: Map<string, string>,
  ): Promise<string | null> {
    const rawName = (doctorData.name || '').trim();
    if (!rawName || rawName.toUpperCase().includes('NAO INFORMADO') || rawName.toUpperCase().includes('NÃO INFORMADO')) {
      return null;
    }

    const rawCpf = String(doctorData.cpf || '').replace(/\D/g, '');
    const cleanCpf = rawCpf.length === 11 ? rawCpf : null;
    const formattedCpf = cleanCpf ? cleanCpf.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4') : null;
    const cleanCns = String(doctorData.cns || '').replace(/\D/g, '');
    const validCns = cleanCns.length >= 10 ? cleanCns : null;
    const cleanCrm = doctorData.crm ? String(doctorData.crm).trim() : null;

    if (!cleanCpf && !validCns && !cleanCrm && (!rawName || rawName.length < 3)) {
      return null;
    }

    const targetSpecialtyIds: string[] = doctorData.specialtyIds && doctorData.specialtyIds.length > 0
      ? doctorData.specialtyIds
      : (doctorData.specialtyId ? [doctorData.specialtyId] : []);

    const cacheKey = cleanCpf || validCns || cleanCrm || rawName.toUpperCase();
    if (doctorCache.has(cacheKey)) {
      const existingDocId = doctorCache.get(cacheKey)!;
      await this.ensureDoctorRelations(tx, existingDocId, targetSpecialtyIds, doctorData.isExecutingDoctor ? doctorData.procedureId : undefined, doctorData.nowTz);
      return existingDocId;
    }

    // Busca médico existente por CPF, CNS, CRM ou Nome
    let existingDoctor: typeof schema.doctors.$inferSelect | null = null;
    if (cleanCpf) {
      const [found] = await tx
        .select()
        .from(schema.doctors)
        .where(or(
          eq(schema.doctors.cpf, cleanCpf),
          eq(schema.doctors.cpf, formattedCpf!)
        ))
        .limit(1);
      if (found) existingDoctor = found;
    }
    if (!existingDoctor && validCns) {
      const [found] = await tx
        .select()
        .from(schema.doctors)
        .where(eq(schema.doctors.cns, validCns))
        .limit(1);
      if (found) existingDoctor = found;
    }
    if (!existingDoctor && cleanCrm) {
      const [found] = await tx
        .select()
        .from(schema.doctors)
        .where(eq(schema.doctors.crm, cleanCrm))
        .limit(1);
      if (found) existingDoctor = found;
    }
    if (!existingDoctor && rawName && rawName.length >= 3) {
      const [foundUser] = await tx
        .select({ id: schema.users.id })
        .from(schema.users)
        .where(eq(schema.users.name, rawName.toUpperCase()))
        .limit(1);
      if (foundUser) {
        const [foundDoc] = await tx
          .select()
          .from(schema.doctors)
          .where(eq(schema.doctors.userId, foundUser.id))
          .limit(1);
        if (foundDoc) existingDoctor = foundDoc;
      }
    }

    if (existingDoctor) {
      doctorCache.set(cacheKey, existingDoctor.id);

      // Atualiza campos faltantes no médico
      const docUpdates: any = {};
      if (!existingDoctor.cns && validCns) docUpdates.cns = validCns;
      if (!existingDoctor.cpf && (formattedCpf || cleanCpf)) docUpdates.cpf = formattedCpf || cleanCpf;
      if (!existingDoctor.crm && cleanCrm) docUpdates.crm = cleanCrm;
      if (Object.keys(docUpdates).length > 0) {
        docUpdates.updatedAt = doctorData.nowTz;
        await tx.update(schema.doctors).set(docUpdates).where(eq(schema.doctors.id, existingDoctor.id));
      }

      // Se o médico possui unidade executante identificada, atualiza vínculo principal
      if (doctorData.healthCenterId) {
        await tx.update(schema.users).set({
          healthCenterId: doctorData.healthCenterId,
          updatedAt: doctorData.nowTz,
        }).where(eq(schema.users.id, existingDoctor.userId));

        const [existingUhc] = await tx
          .select({ id: schema.userHealthCenters.id })
          .from(schema.userHealthCenters)
          .where(and(
            eq(schema.userHealthCenters.userId, existingDoctor.userId),
            eq(schema.userHealthCenters.healthCenterId, doctorData.healthCenterId)
          ))
          .limit(1);
        if (!existingUhc) {
          await tx.insert(schema.userHealthCenters).values({
            id: crypto.randomUUID(),
            userId: existingDoctor.userId,
            healthCenterId: doctorData.healthCenterId,
            isDefault: true,
            createdAt: doctorData.nowTz,
            updatedAt: doctorData.nowTz,
          });
        } else {
          await tx.update(schema.userHealthCenters).set({
            isDefault: true,
            updatedAt: doctorData.nowTz,
          }).where(eq(schema.userHealthCenters.id, existingUhc.id));
        }
      }

      await this.ensureDoctorRelations(tx, existingDoctor.id, targetSpecialtyIds, doctorData.isExecutingDoctor ? doctorData.procedureId : undefined, doctorData.nowTz);
      return existingDoctor.id;
    }

    // Médico não cadastrado -> cria usuário e registro de médico
    const newUserId = crypto.randomUUID();
    const newDoctorId = crypto.randomUUID();
    const cleanNormalized = rawName
      .toLowerCase()
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]/g, '.')
      .replace(/\.+/g, '.')
      .replace(/^\.|\.$/g, '');
    const randomSuffix = cleanCpf ? cleanCpf.slice(-4) : Math.floor(Math.random() * 8999 + 1000);
    let generatedEmail = `${cleanNormalized || 'medico'}.${randomSuffix}@saude.gov.br`;
    const [existingEmail] = await tx
      .select({ id: schema.users.id })
      .from(schema.users)
      .where(eq(schema.users.email, generatedEmail))
      .limit(1);
    if (existingEmail) {
      generatedEmail = `${cleanNormalized || 'medico'}.${Date.now().toString().slice(-6)}@saude.gov.br`;
    }

    const defaultPasswordHash = '$2b$10$wT8K.VbEaXN9E5PqD6G9YeB8eY1qX9s2a7d4h3k2j1m0o9p8q7r6s'; // '123456'

    await tx.insert(schema.users).values({
      id: newUserId,
      name: rawName.toUpperCase(),
      email: generatedEmail,
      passwordHash: defaultPasswordHash,
      profileId: medicoProfileId,
      healthCenterId: doctorData.healthCenterId,
      forcePasswordChange: true,
      createdAt: doctorData.nowTz,
      updatedAt: doctorData.nowTz,
    });

    await tx.insert(schema.userProfiles).values({
      id: crypto.randomUUID(),
      userId: newUserId,
      profileId: medicoProfileId,
      isDefault: true,
      createdAt: doctorData.nowTz,
    });

    if (doctorData.healthCenterId) {
      await tx.insert(schema.userHealthCenters).values({
        id: crypto.randomUUID(),
        userId: newUserId,
        healthCenterId: doctorData.healthCenterId,
        isDefault: true,
        createdAt: doctorData.nowTz,
        updatedAt: doctorData.nowTz,
      });
    }

    await tx.insert(schema.doctors).values({
      id: newDoctorId,
      userId: newUserId,
      crm: cleanCrm,
      crmState: 'PB',
      attendanceType: 'AMBOS',
      isActive: true,
      cpf: formattedCpf || cleanCpf,
      cns: validCns,
      createdAt: doctorData.nowTz,
      updatedAt: doctorData.nowTz,
    });

    doctorCache.set(cacheKey, newDoctorId);

    await this.ensureDoctorRelations(tx, newDoctorId, targetSpecialtyIds, doctorData.isExecutingDoctor ? doctorData.procedureId : undefined, doctorData.nowTz);
    return newDoctorId;
  }

  /**
   * Helper: Garante que especialidade e procedimento estejam vinculados ao médico conforme a unidade executante
   */
  private async ensureDoctorRelations(
    tx: any,
    doctorId: string,
    specialtyIds?: string[] | string | null,
    procedureId?: string | null,
    nowTz: string = new Date().toISOString(),
  ) {
    const specIds: string[] = Array.isArray(specialtyIds)
      ? specialtyIds
      : (specialtyIds ? [specialtyIds] : []);

    if (specIds.length > 0) {
      // Remove especialidades que não façam parte da lista vinculada à unidade executante
      await tx
        .delete(schema.doctorSpecialties)
        .where(and(
          eq(schema.doctorSpecialties.doctorId, doctorId),
          notInArray(schema.doctorSpecialties.specialtyId, specIds)
        ));

      // Insere as especialidades válidas da unidade executante
      for (const sId of specIds) {
        const [existingSpec] = await tx
          .select({ doctorId: schema.doctorSpecialties.doctorId })
          .from(schema.doctorSpecialties)
          .where(and(
            eq(schema.doctorSpecialties.doctorId, doctorId),
            eq(schema.doctorSpecialties.specialtyId, sId)
          ))
          .limit(1);
        if (!existingSpec) {
          await tx.insert(schema.doctorSpecialties).values({
            doctorId,
            specialtyId: sId,
            createdAt: nowTz,
          });
        }
      }
    }

    if (procedureId) {
      const [existingProc] = await tx
        .select({ doctorId: schema.doctorProcedures.doctorId })
        .from(schema.doctorProcedures)
        .where(and(
          eq(schema.doctorProcedures.doctorId, doctorId),
          eq(schema.doctorProcedures.procedureId, procedureId)
        ))
        .limit(1);
      if (!existingProc) {
        await tx.insert(schema.doctorProcedures).values({
          doctorId,
          procedureId,
          createdAt: nowTz,
        });
      }
    }
  }
}
