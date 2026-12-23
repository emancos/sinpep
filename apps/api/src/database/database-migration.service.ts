import { Injectable, OnModuleInit, Inject, Logger } from '@nestjs/common';
import { NodePgDatabase } from 'drizzle-orm/node-postgres';
import { DATABASE_CONNECTION } from './database.constants';
import * as schema from './schema';
import { sql, eq } from 'drizzle-orm';
import * as crypto from 'crypto';
import { MEDICAL_SPECIALTIES_SEED } from './specialties-seed.data';
import { normalizeLegacyEsusAddress } from '../common/utils/esus-patient-normalizer.util';

@Injectable()
export class DatabaseMigrationService implements OnModuleInit {
  private readonly logger = new Logger(DatabaseMigrationService.name);

  constructor(
    @Inject(DATABASE_CONNECTION)
    private readonly db: NodePgDatabase<typeof schema>,
  ) {}

  async onModuleInit() {
    try {
      this.logger.log('Checking and applying procedure & quota database migrations...');

      await this.db.execute(sql`
        ALTER TABLE procedure_groups ADD COLUMN IF NOT EXISTS group_code TEXT;
        ALTER TABLE procedure_groups ADD COLUMN IF NOT EXISTS subgroup_code TEXT;

        ALTER TABLE procedures ADD COLUMN IF NOT EXISTS requires_regulation BOOLEAN NOT NULL DEFAULT true;
        ALTER TABLE procedures ADD COLUMN IF NOT EXISTS max_returns INTEGER NOT NULL DEFAULT 1;
        ALTER TABLE procedures ADD COLUMN IF NOT EXISTS request_interval_days INTEGER NOT NULL DEFAULT 30;
        ALTER TABLE procedures ADD COLUMN IF NOT EXISTS consumption_type TEXT NOT NULL DEFAULT 'POR_PACIENTE';
        ALTER TABLE procedures ADD COLUMN IF NOT EXISTS sigtap_value NUMERIC(10, 2) DEFAULT 0.00;
        ALTER TABLE procedures ADD COLUMN IF NOT EXISTS regulator_respects_quota BOOLEAN NOT NULL DEFAULT true;

        ALTER TABLE procedures ADD COLUMN IF NOT EXISTS view_schedule_first_time_days INTEGER NOT NULL DEFAULT 10;
        ALTER TABLE procedures ADD COLUMN IF NOT EXISTS view_schedule_return_days INTEGER NOT NULL DEFAULT 15;
        ALTER TABLE procedures ADD COLUMN IF NOT EXISTS view_schedule_regulator_days INTEGER NOT NULL DEFAULT 60;
        ALTER TABLE procedures ADD COLUMN IF NOT EXISTS view_schedule_auto_days INTEGER NOT NULL DEFAULT 30;

        ALTER TABLE procedures ADD COLUMN IF NOT EXISTS release_schedule_first_time_days INTEGER NOT NULL DEFAULT 1;
        ALTER TABLE procedures ADD COLUMN IF NOT EXISTS release_schedule_return_days INTEGER NOT NULL DEFAULT 10;
        ALTER TABLE procedures ADD COLUMN IF NOT EXISTS release_schedule_regulator_days INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE procedures ADD COLUMN IF NOT EXISTS release_schedule_auto_days INTEGER NOT NULL DEFAULT 15;

        ALTER TABLE users ADD COLUMN IF NOT EXISTS token_version INTEGER NOT NULL DEFAULT 0;
        ALTER TABLE medical_records ADD COLUMN IF NOT EXISTS return_priority TEXT;
        ALTER TABLE attendance_queue ADD COLUMN IF NOT EXISTS authorization_key TEXT;

        ALTER TABLE medications ADD COLUMN IF NOT EXISTS ggrem_code TEXT;
        ALTER TABLE medications ADD COLUMN IF NOT EXISTS ean TEXT;
        ALTER TABLE medications ADD COLUMN IF NOT EXISTS is_commercialized BOOLEAN NOT NULL DEFAULT true;
        ALTER TABLE medications ADD COLUMN IF NOT EXISTS hospital_restriction BOOLEAN NOT NULL DEFAULT false;
        ALTER TABLE medications ADD COLUMN IF NOT EXISTS presentation TEXT;
        ALTER TABLE medications ADD COLUMN IF NOT EXISTS therapeutic_class TEXT;
        CREATE UNIQUE INDEX IF NOT EXISTS medications_ggrem_code_key ON medications (ggrem_code);
        CREATE INDEX IF NOT EXISTS medications_ean_idx ON medications (ean);
      `);

      await this.db.execute(sql`
        CREATE TABLE IF NOT EXISTS procedure_preparations (
          id UUID PRIMARY KEY NOT NULL,
          procedure_id UUID NOT NULL UNIQUE REFERENCES procedures(id) ON UPDATE CASCADE ON DELETE CASCADE,
          title TEXT NOT NULL,
          content_html TEXT NOT NULL,
          fasting_hours INTEGER DEFAULT 0,
          requires_companion BOOLEAN NOT NULL DEFAULT false,
          medication_instructions TEXT,
          created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP(3) NOT NULL
        );
      `);

      await this.db.execute(sql`
        CREATE TABLE IF NOT EXISTS health_center_procedures (
          id UUID PRIMARY KEY NOT NULL,
          health_center_id UUID NOT NULL REFERENCES health_centers(id) ON UPDATE CASCADE ON DELETE CASCADE,
          procedure_id UUID NOT NULL REFERENCES procedures(id) ON UPDATE CASCADE ON DELETE CASCADE,
          monthly_quantity INTEGER NOT NULL DEFAULT 0,
          is_offered BOOLEAN NOT NULL DEFAULT true,
          created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP(3) NOT NULL,
          CONSTRAINT health_center_procedures_unique UNIQUE (health_center_id, procedure_id)
        );
      `);

      await this.db.execute(sql`
        CREATE TABLE IF NOT EXISTS procedure_solicitor_quotas (
          id UUID PRIMARY KEY NOT NULL,
          executing_health_center_id UUID NOT NULL REFERENCES health_centers(id) ON UPDATE CASCADE ON DELETE CASCADE,
          soliciting_health_center_id UUID NOT NULL REFERENCES health_centers(id) ON UPDATE CASCADE ON DELETE CASCADE,
          procedure_id UUID NOT NULL REFERENCES procedures(id) ON UPDATE CASCADE ON DELETE CASCADE,
          monthly_quota INTEGER NOT NULL DEFAULT 0,
          used_quota INTEGER NOT NULL DEFAULT 0,
          is_manual_adjustment BOOLEAN NOT NULL DEFAULT false,
          created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP(3) NOT NULL,
          CONSTRAINT procedure_solicitor_quotas_unique UNIQUE (executing_health_center_id, soliciting_health_center_id, procedure_id)
        );
      `);

      await this.db.execute(sql`
        CREATE TABLE IF NOT EXISTS health_center_procedure_groups (
          id UUID PRIMARY KEY NOT NULL,
          health_center_id UUID NOT NULL REFERENCES health_centers(id) ON UPDATE CASCADE ON DELETE CASCADE,
          procedure_group_id UUID NOT NULL REFERENCES procedure_groups(id) ON UPDATE CASCADE ON DELETE CASCADE,
          monthly_quantity INTEGER NOT NULL DEFAULT 0,
          is_offered BOOLEAN NOT NULL DEFAULT true,
          created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP(3) NOT NULL,
          CONSTRAINT health_center_procedure_groups_unique UNIQUE (health_center_id, procedure_group_id)
        );
      `);

      await this.db.execute(sql`
        CREATE TABLE IF NOT EXISTS procedure_group_solicitor_quotas (
          id UUID PRIMARY KEY NOT NULL,
          executing_health_center_id UUID NOT NULL REFERENCES health_centers(id) ON UPDATE CASCADE ON DELETE CASCADE,
          soliciting_health_center_id UUID NOT NULL REFERENCES health_centers(id) ON UPDATE CASCADE ON DELETE CASCADE,
          procedure_group_id UUID NOT NULL REFERENCES procedure_groups(id) ON UPDATE CASCADE ON DELETE CASCADE,
          monthly_quota INTEGER NOT NULL DEFAULT 0,
          used_quota INTEGER NOT NULL DEFAULT 0,
          is_manual_adjustment BOOLEAN NOT NULL DEFAULT false,
          created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP(3) NOT NULL,
          CONSTRAINT procedure_group_solicitor_quotas_unique UNIQUE (executing_health_center_id, soliciting_health_center_id, procedure_group_id)
        );
      `);

      await this.db.execute(sql`
        CREATE TABLE IF NOT EXISTS quota_reallocations (
          id UUID PRIMARY KEY NOT NULL,
          executing_health_center_id UUID NOT NULL REFERENCES health_centers(id) ON UPDATE CASCADE ON DELETE CASCADE,
          procedure_id UUID REFERENCES procedures(id) ON UPDATE CASCADE ON DELETE SET NULL,
          procedure_group_id UUID REFERENCES procedure_groups(id) ON UPDATE CASCADE ON DELETE SET NULL,
          reallocated_slots INTEGER NOT NULL DEFAULT 0,
          source_solicitors JSONB NOT NULL DEFAULT '[]'::jsonb,
          target_solicitors JSONB NOT NULL DEFAULT '[]'::jsonb,
          strategy TEXT NOT NULL DEFAULT 'DEMAND_QUEUE',
          triggered_by TEXT NOT NULL DEFAULT 'MANUAL',
          justification TEXT,
          created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
      `);

      await this.db.execute(sql`
        CREATE TABLE IF NOT EXISTS auto_scheduling_rules (
          id UUID PRIMARY KEY NOT NULL,
          procedure_id UUID REFERENCES procedures(id) ON UPDATE CASCADE ON DELETE CASCADE,
          procedure_group_id UUID REFERENCES procedure_groups(id) ON UPDATE CASCADE ON DELETE CASCADE,
          rule_name TEXT NOT NULL,
          is_active BOOLEAN NOT NULL DEFAULT true,
          weight_waiting_days INTEGER NOT NULL DEFAULT 1,
          weight_priority_urgency INTEGER NOT NULL DEFAULT 500,
          weight_priority_priority INTEGER NOT NULL DEFAULT 200,
          weight_elderly_80_plus INTEGER NOT NULL DEFAULT 300,
          weight_elderly_60_plus INTEGER NOT NULL DEFAULT 100,
          weight_pcd INTEGER NOT NULL DEFAULT 150,
          min_lead_time_days INTEGER NOT NULL DEFAULT 3,
          max_schedule_horizon_days INTEGER NOT NULL DEFAULT 60,
          respect_health_center_quotas BOOLEAN NOT NULL DEFAULT true,
          allow_auto_execution BOOLEAN NOT NULL DEFAULT true,
          created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS auto_scheduling_runs (
          id UUID PRIMARY KEY NOT NULL,
          executed_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          mode TEXT NOT NULL,
          triggered_by_user_id UUID REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
          total_requests_evaluated INTEGER NOT NULL DEFAULT 0,
          total_slots_available INTEGER NOT NULL DEFAULT 0,
          total_matches_created INTEGER NOT NULL DEFAULT 0,
          status TEXT NOT NULL DEFAULT 'SUCESSO',
          notes TEXT,
          created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS auto_scheduling_matches (
          id UUID PRIMARY KEY NOT NULL,
          run_id UUID NOT NULL REFERENCES auto_scheduling_runs(id) ON UPDATE CASCADE ON DELETE CASCADE,
          regulation_request_id UUID NOT NULL REFERENCES regulation_requests(id) ON UPDATE CASCADE ON DELETE CASCADE,
          schedule_slot_id UUID NOT NULL REFERENCES schedule_slots(id) ON UPDATE CASCADE ON DELETE CASCADE,
          calculated_score NUMERIC(10, 2) NOT NULL,
          score_breakdown_json TEXT,
          status TEXT NOT NULL DEFAULT 'PENDENTE_APROVACAO',
          confirmed_at TIMESTAMP(3),
          confirmed_by_user_id UUID REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
          created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS esus_import_jobs (
          id UUID PRIMARY KEY NOT NULL,
          started_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          finished_at TIMESTAMP(3),
          status TEXT NOT NULL DEFAULT 'RUNNING',
          date_range_start TEXT,
          date_range_end TEXT,
          total_records_found INTEGER NOT NULL DEFAULT 0,
          total_records_processed INTEGER NOT NULL DEFAULT 0,
          patients_created INTEGER NOT NULL DEFAULT 0,
          patients_updated INTEGER NOT NULL DEFAULT 0,
          patients_deceased_skipped INTEGER NOT NULL DEFAULT 0,
          requests_created INTEGER NOT NULL DEFAULT 0,
          requests_updated INTEGER NOT NULL DEFAULT 0,
          requests_skipped_status INTEGER NOT NULL DEFAULT 0,
          error_message TEXT,
          created_by_user_id UUID REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
          created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        -- Ajustes na tabela patients para importação flexível do e-SUS (CPF nulo e coluna de e-mail)
        ALTER TABLE patients ALTER COLUMN cpf DROP NOT NULL;
        ALTER TABLE patients ADD COLUMN IF NOT EXISTS email TEXT;
        UPDATE patients SET cpf = NULL WHERE cpf LIKE 'SUS%' OR cpf LIKE 'TEMP%';
      `);

      // Garante grupo de Ultrassonografia se não existir e corrige procedimentos vinculados erroneamente a tomografia
      await this.db.execute(sql`
        DO $$
        DECLARE
          v_usg_group_id UUID;
        BEGIN
          SELECT id INTO v_usg_group_id FROM procedure_groups WHERE name ILIKE '%ULTRASS%' LIMIT 1;
          IF v_usg_group_id IS NULL THEN
            v_usg_group_id := gen_random_uuid();
            INSERT INTO procedure_groups (id, name, group_code, subgroup_code, is_active, created_at, updated_at)
            VALUES (v_usg_group_id, 'GRUPO - ULTRASSONOGRAFIA - GERAL', '02', '05', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
          ELSE
            UPDATE procedure_groups 
            SET name = 'GRUPO - ULTRASSONOGRAFIA - GERAL' 
            WHERE id = v_usg_group_id AND (name = '02.05 - GRUPO - ULTRASSONOGRAFIA' OR name ILIKE '%02.05%ULTRASS%');
          END IF;

          -- Corrige procedimentos de ultrassonografia que foram vinculados a tomografia
          UPDATE procedures 
          SET procedure_group_id = v_usg_group_id 
          WHERE name ILIKE '%ULTRASS%' AND procedure_group_id IN (
            SELECT id FROM procedure_groups WHERE name ILIKE '%TOMOGRAFIA%'
          );

          -- Atualiza requisições de regulação de grupo de ultrassonografia
          UPDATE regulation_requests
          SET procedure_group_id = v_usg_group_id
          WHERE procedure_id IN (SELECT id FROM procedures WHERE procedure_group_id = v_usg_group_id)
            AND (protocol_number IN ('20002912349', '20002912444', '20002912497', '20002912543', '20002912558')
                 OR procedure_group_id IS NOT NULL);
        END $$;
      `);

      // Migração para corrigir grupos criados com nomes de exames individuais e desvincular procedure_group_id de requisições individuais
      await this.db.execute(sql`
        -- 1. Renomeia grupos de catálogo em procedure_groups que receberam nomes de exames individuais
        UPDATE procedure_groups 
        SET name = '02.09 - DIAGNÓSTICO POR ENDOSCOPIA' 
        WHERE (group_code = '02' AND subgroup_code = '09' AND name NOT ILIKE '%GRUPO%') OR name ILIKE '%COLONOSCOPIA%';

        UPDATE procedure_groups 
        SET name = '02.04 - DIAGNÓSTICO POR RADIOLOGIA' 
        WHERE (group_code = '02' AND subgroup_code = '04' AND name NOT ILIKE '%GRUPO%' AND name NOT ILIKE '%02.%') OR name = 'MAMOGRAFIA';

        UPDATE procedure_groups 
        SET name = '02.11 - MÉTODOS DIAGNÓSTICOS EM ESPECIALIDADES' 
        WHERE (group_code = '02' AND subgroup_code = '11' AND name NOT ILIKE '%GRUPO%' AND name NOT ILIKE '%02.%') OR name ILIKE '%HOLTER%';

        UPDATE procedure_groups 
        SET name = 'GRUPO - ULTRASSONOGRAFIA - GERAL' 
        WHERE name = '02.05 - GRUPO - ULTRASSONOGRAFIA' OR name ILIKE '%02.05%ULTRASS%';

        -- 2. Corrige catálogo de procedures para Holter e EEG
        UPDATE procedures
        SET procedure_group_id = (SELECT id FROM procedure_groups WHERE name ILIKE '%02.11%' LIMIT 1)
        WHERE (name ILIKE '%HOLTER%' OR name ILIKE '%ELETROENCEFALOGRAMA%')
          AND EXISTS (SELECT 1 FROM procedure_groups WHERE name ILIKE '%02.11%');

        -- 3. Limpa procedure_group_id de requisições de procedimentos individuais (como Endoscopia, Colonoscopia, Mamografia, Holter)
        UPDATE regulation_requests
        SET procedure_group_id = NULL
        WHERE protocol_number IN ('20002916138', '20002914051', '20002913506', '20002912660');

        -- 4. Limpa procedure_group_id de qualquer requisição cujo grupo não seja explicitamente de grupo ou tenha sido vinculado por engano
        UPDATE regulation_requests r
        SET procedure_group_id = NULL
        FROM procedures p, procedure_groups g
        WHERE r.procedure_id = p.id
          AND r.procedure_group_id = g.id
          AND (
            p.name = g.name
            OR g.name NOT ILIKE '%GRUPO%'
            OR (g.name ILIKE '%TOMOGRAFIA%' AND p.name NOT ILIKE '%TOMOGRAFIA%')
            OR (g.name ILIKE '%ULTRASS%' AND p.name NOT ILIKE '%ULTRASS%' AND p.name NOT ILIKE '%ECOCARDIOGRAFIA%')
          );

        -- 5. Coluna de múltiplos procedimentos em grupos de regulação
        ALTER TABLE regulation_requests ADD COLUMN IF NOT EXISTS group_procedures JSONB DEFAULT '[]'::jsonb;

        -- 6. Atualiza procedimentos do grupo da solicitação 20002914007
        UPDATE regulation_requests
        SET group_procedures = '[
          {"code": "20502066", "sigtapCode": "0205020097", "name": "ULTRASSONOGRAFIA DE MAMAS (BILATERAL)"},
          {"code": "20502050", "sigtapCode": "0205020127", "name": "ULTRASSONOGRAFIA DE REGIAO CERVICAL - TIREOIDE"}
        ]'::jsonb
        WHERE protocol_number = '20002914007';

        -- 7. Extensão pg_trgm e Índices de Alta Performance para buscas parciais
        CREATE EXTENSION IF NOT EXISTS pg_trgm;

        CREATE INDEX IF NOT EXISTS idx_patients_name_trgm ON patients USING gin (name gin_trgm_ops);
        CREATE INDEX IF NOT EXISTS idx_patients_cpf_trgm ON patients USING gin (cpf gin_trgm_ops);
        CREATE INDEX IF NOT EXISTS idx_patients_cns_trgm ON patients USING gin (cns gin_trgm_ops);

        CREATE INDEX IF NOT EXISTS idx_reg_requests_protocol_trgm ON regulation_requests USING gin (protocol_number gin_trgm_ops);
        CREATE INDEX IF NOT EXISTS idx_reg_requests_token_trgm ON regulation_requests USING gin (confirmation_token gin_trgm_ops);

        CREATE INDEX IF NOT EXISTS idx_reg_requests_center_status_created 
        ON regulation_requests (requesting_health_center_id, status, created_at DESC);

        CREATE INDEX IF NOT EXISTS idx_reg_requests_status_created 
        ON regulation_requests (status, created_at DESC);

        -- 8. Correção de Consultas Especializadas do e-SUS (desvinculando de Angiologia genérica)
        DO $consultas$
        DECLARE
          v_group_consultas_id UUID;
          v_proc_orto_id UUID;
          v_proc_psiq_id UUID;
        BEGIN
          SELECT id INTO v_group_consultas_id 
          FROM procedure_groups 
          WHERE (group_code = '03' AND subgroup_code = '01') OR name ILIKE '%CONSULTA%' 
          LIMIT 1;

          IF v_group_consultas_id IS NULL THEN
            v_group_consultas_id := gen_random_uuid();
            INSERT INTO procedure_groups (id, name, group_code, subgroup_code, is_active, created_at, updated_at)
            VALUES (v_group_consultas_id, '03.01 - CONSULTAS E ATENDIMENTOS', '03', '01', true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
          END IF;

          -- Provisiona Consulta em Ortopedia e Traumatologia (coProcedimentoInterno: 03527001)
          SELECT id INTO v_proc_orto_id FROM procedures WHERE code = '03527001' OR name = 'CONSULTA EM ORTOPEDIA E TRAUMATOLOGIA' LIMIT 1;
          IF v_proc_orto_id IS NULL THEN
            v_proc_orto_id := gen_random_uuid();
            INSERT INTO procedures (id, code, name, procedure_group_id, requires_regulation, is_active, created_at, updated_at)
            VALUES (v_proc_orto_id, '03527001', 'CONSULTA EM ORTOPEDIA E TRAUMATOLOGIA', v_group_consultas_id, true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
          END IF;

          -- Provisiona Consulta em Psiquiatria (coProcedimentoInterno: 03513301)
          SELECT id INTO v_proc_psiq_id FROM procedures WHERE code = '03513301' OR name = 'CONSULTA EM PSIQUIATRIA' LIMIT 1;
          IF v_proc_psiq_id IS NULL THEN
            v_proc_psiq_id := gen_random_uuid();
            INSERT INTO procedures (id, code, name, procedure_group_id, requires_regulation, is_active, created_at, updated_at)
            VALUES (v_proc_psiq_id, '03513301', 'CONSULTA EM PSIQUIATRIA', v_group_consultas_id, true, true, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP);
          ELSE
            UPDATE procedures SET code = '03513301' WHERE id = v_proc_psiq_id;
          END IF;

          -- Corrige a solicitação 10002968842 para Consulta em Ortopedia e Traumatologia
          UPDATE regulation_requests
          SET procedure_id = v_proc_orto_id,
              procedure_group_id = NULL,
              type = 'CONSULTA'
          WHERE protocol_number = '10002968842';

          -- Corrige a solicitação 10002966232 para Consulta em Psiquiatria
          UPDATE regulation_requests
          SET procedure_id = v_proc_psiq_id,
              procedure_group_id = NULL,
              type = 'CONSULTA'
          WHERE protocol_number = '10002966232';
        END $consultas$;
      `);

      // Migração e Backfill: Score Clínico Persistido no PostgreSQL (Opção A)
      await this.db.execute(sql`
        ALTER TABLE regulation_requests ADD COLUMN IF NOT EXISTS clinical_score INTEGER DEFAULT 0 NOT NULL;
        ALTER TABLE regulation_requests ADD COLUMN IF NOT EXISTS score_breakdown JSONB;
        CREATE INDEX IF NOT EXISTS regulation_requests_status_score_idx ON regulation_requests (status, clinical_score DESC, created_at ASC);

        DO $scores$
        DECLARE
          r RECORD;
          v_age INT;
          v_waiting_days INT;
          v_waiting_pts INT;
          v_priority_pts INT;
          v_elderly_pts INT;
          v_total_score INT;
        BEGIN
          FOR r IN 
            SELECT 
              req.id,
              req.created_at,
              req.priority,
              p.birth_date
            FROM regulation_requests req
            JOIN patients p ON p.id = req.patient_id
            WHERE req.clinical_score = 0
          LOOP
            v_waiting_days := GREATEST(0, (CURRENT_DATE - r.created_at::date));
            v_waiting_pts := v_waiting_days * 1;
            
            IF r.priority::text IN ('URGENCIA', 'URGENTE') THEN
              v_priority_pts := 500;
            ELSIF r.priority::text = 'PRIORITARIO' THEN
              v_priority_pts := 200;
            ELSE
              v_priority_pts := 0;
            END IF;

            v_age := COALESCE(EXTRACT(YEAR FROM age(r.birth_date))::int, 0);
            IF v_age >= 80 THEN
              v_elderly_pts := 300;
            ELSIF v_age >= 60 THEN
              v_elderly_pts := 100;
            ELSE
              v_elderly_pts := 0;
            END IF;

            v_total_score := v_waiting_pts + v_priority_pts + v_elderly_pts;

            UPDATE regulation_requests
            SET clinical_score = v_total_score,
                score_breakdown = jsonb_build_object(
                  'waitingPoints', v_waiting_pts,
                  'priorityPoints', v_priority_pts,
                  'elderlyPoints', v_elderly_pts,
                  'pcdPoints', 0,
                  'totalScore', v_total_score
                )
            WHERE id = r.id;
          END LOOP;
        END $scores$;
      `);

      // Migração de Múltiplos Perfis, Múltiplas Unidades de Saúde e Escopo de Regulação
      await this.db.execute(sql`
        ALTER TABLE users ADD COLUMN IF NOT EXISTS is_municipal_regulator BOOLEAN NOT NULL DEFAULT false;

        CREATE TABLE IF NOT EXISTS user_health_centers (
          id UUID PRIMARY KEY NOT NULL,
          user_id UUID NOT NULL REFERENCES users(id) ON UPDATE CASCADE ON DELETE CASCADE,
          health_center_id UUID NOT NULL REFERENCES health_centers(id) ON UPDATE CASCADE ON DELETE CASCADE,
          is_default BOOLEAN NOT NULL DEFAULT false,
          created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
          updated_at TIMESTAMP(3) NOT NULL,
          CONSTRAINT user_health_centers_user_id_health_center_id_key UNIQUE (user_id, health_center_id)
        );

        CREATE INDEX IF NOT EXISTS user_health_centers_user_idx ON user_health_centers (user_id);
        CREATE INDEX IF NOT EXISTS user_health_centers_health_center_idx ON user_health_centers (health_center_id);

        -- Migra unidades legadas de users.health_center_id para user_health_centers
        INSERT INTO user_health_centers (id, user_id, health_center_id, is_default, created_at, updated_at)
        SELECT gen_random_uuid(), u.id, u.health_center_id, true, NOW(), NOW()
        FROM users u
        WHERE u.health_center_id IS NOT NULL
        ON CONFLICT (user_id, health_center_id) DO NOTHING;

        -- Garante que todo usuário possua registro de perfil em user_profiles com is_default = true
        INSERT INTO user_profiles (id, user_id, profile_id, is_default, created_at)
        SELECT gen_random_uuid(), u.id, u.profile_id, true, NOW()
        FROM users u
        WHERE u.profile_id IS NOT NULL
        ON CONFLICT (user_id, profile_id) DO NOTHING;

        -- Migração: Devolução granular de solicitações de regulação e Histórico de edições de pacientes
        ALTER TABLE regulation_requests
          ADD COLUMN IF NOT EXISTS return_editable_fields JSONB NOT NULL DEFAULT '[]'::jsonb;

        ALTER TABLE regulation_status_history
          ADD COLUMN IF NOT EXISTS editable_fields JSONB;

        CREATE TABLE IF NOT EXISTS patient_edit_history (
          id UUID PRIMARY KEY NOT NULL,
          patient_id UUID NOT NULL REFERENCES patients(id) ON UPDATE CASCADE ON DELETE CASCADE,
          edited_by_user_id UUID REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
          edited_by_name TEXT NOT NULL,
          edited_by_email TEXT NOT NULL,
          edited_by_phone TEXT,
          origin TEXT NOT NULL,
          changes JSONB NOT NULL,
          created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE INDEX IF NOT EXISTS idx_patient_edit_history_patient_created
          ON patient_edit_history (patient_id, created_at DESC);

        CREATE INDEX IF NOT EXISTS idx_reg_requests_status_priority_created
          ON regulation_requests (status, priority, created_at ASC);

        CREATE TABLE IF NOT EXISTS audit_logs (
          id UUID PRIMARY KEY NOT NULL,
          action TEXT NOT NULL,
          resource TEXT NOT NULL,
          resource_id TEXT,
          http_method TEXT NOT NULL,
          path TEXT NOT NULL,
          status_code INTEGER NOT NULL,
          actor_user_id UUID REFERENCES users(id) ON UPDATE CASCADE ON DELETE SET NULL,
          actor_name TEXT,
          actor_email TEXT,
          actor_profile TEXT,
          health_center_id UUID,
          ip_address TEXT,
          user_agent TEXT,
          duration_ms INTEGER,
          metadata JSONB,
          created_at TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE INDEX IF NOT EXISTS idx_audit_logs_created_at
          ON audit_logs (created_at DESC);

        CREATE INDEX IF NOT EXISTS idx_audit_logs_actor_created
          ON audit_logs (actor_user_id, created_at DESC);

        CREATE INDEX IF NOT EXISTS idx_audit_logs_resource_created
          ON audit_logs (resource, resource_id, created_at DESC);

        -- Saneamento idempotente de gênero legado (importações e-SUS anteriores)
        UPDATE patients SET gender = 'MASCULINO' WHERE UPPER(TRIM(gender)) IN ('M', 'MASCULINO', 'MASC') AND gender <> 'MASCULINO';
        UPDATE patients SET gender = 'FEMININO' WHERE UPPER(TRIM(gender)) IN ('F', 'FEMININO', 'FEM') AND gender <> 'FEMININO';
        UPDATE patients SET gender = 'OUTRO' WHERE UPPER(TRIM(gender)) = 'OUTRO' AND gender <> 'OUTRO';
      `);

      // Saneamento idempotente de endereços legados importados via e-SUS
      try {
        const legacyPatients = await this.db
          .select({ id: schema.patients.id, address: schema.patients.address })
          .from(schema.patients)
          .where(
            sql`${schema.patients.address} IS NOT NULL AND (
              (${schema.patients.address} NOT LIKE '% - %' AND (${schema.patients.address} ~* ',\\s*CEP\\s+\\d{5}-?\\d{3}' OR ${schema.patients.address} ~* ',\\s*n[º°]\\s*'))
              OR ${schema.patients.address} LIKE '%undefined%'
              OR ${schema.patients.address} ~* 'CEP:\\s*\\d{8}$'
            )`,
          );

        for (const p of legacyPatients) {
          const normalized = normalizeLegacyEsusAddress(p.address);
          if (normalized && normalized !== p.address) {
            await this.db
              .update(schema.patients)
              .set({ address: normalized, updatedAt: new Date().toISOString() })
              .where(eq(schema.patients.id, p.id));
          }
        }
      } catch (addrErr) {
        this.logger.warn('Aviso ao normalizar endereços legados do e-SUS:', addrErr);
      }

      // Seed das 62 Especialidades Médicas e CBOs Oficiais (idempotente)
      const existingSpecialties = await this.db.select().from(schema.specialties);
      const byCbo = new Map<string, typeof schema.specialties.$inferSelect>();
      const byName = new Map<string, typeof schema.specialties.$inferSelect>();

      for (const spec of existingSpecialties) {
        if (spec.cbo) byCbo.set(spec.cbo.trim(), spec);
        if (spec.name) byName.set(spec.name.trim().toUpperCase(), spec);
      }

      const nowIso = new Date().toISOString();

      for (const item of MEDICAL_SPECIALTIES_SEED) {
        const normCbo = item.cbo.trim();
        const normName = item.name.trim();
        const upperName = normName.toUpperCase();
        const existing = byCbo.get(normCbo) || byName.get(upperName);

        if (existing) {
          if (existing.cbo !== normCbo || existing.name !== normName || !existing.isActive) {
            await this.db
              .update(schema.specialties)
              .set({
                cbo: normCbo,
                name: normName,
                isActive: true,
                updatedAt: nowIso,
              })
              .where(eq(schema.specialties.id, existing.id));

            existing.cbo = normCbo;
            existing.name = normName;
            existing.isActive = true;
            byCbo.set(normCbo, existing);
            byName.set(upperName, existing);
          }
        } else {
          const newId = crypto.randomUUID();
          const [inserted] = await this.db
            .insert(schema.specialties)
            .values({
              id: newId,
              name: normName,
              cbo: normCbo,
              isActive: true,
              createdAt: nowIso,
              updatedAt: nowIso,
            })
            .returning();
          if (inserted) {
            byCbo.set(normCbo, inserted);
            byName.set(upperName, inserted);
          }
        }
      }

      this.logger.log('Database migrations for procedures, quotas, auto-scheduling, user health centers & esus import applied successfully.');
    } catch (error) {
      this.logger.error('Error applying procedure & quota database migrations', error);
    }
  }
}
