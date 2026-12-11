import { Client } from 'pg';
import * as path from 'path';
import * as fs from 'fs';
import * as dotenv from 'dotenv';
import { randomUUID } from 'crypto';

dotenv.config({ path: path.join(__dirname, '../.env') });

export interface AgentData {
  name: string;
  phoneRaw?: string;
  phoneFormatted?: string | null;
  microArea?: string | null;
  isActive?: boolean;
}

export interface UnitData {
  name: string;
  cnes?: string | null;
  searchKeywords?: string[];
  coUf?: string | null;
  sgUf?: string | null;
  coCep?: string | null;
  nuCnpj?: string | null;
  dsEmail?: string | null;
  noBairro?: string | null;
  neighborhood?: string | null;
  tpGestao?: string | null;
  noFantasia?: string | null;
  nuEndereco?: string | null;
  nuTelefone?: string | null;
  noMunicipio?: string | null;
  noLogradouro?: string | null;
  stCotaTabela?: boolean | null;
  stExecutante?: boolean | null;
  noComplemento?: string | null;
  noRazaoSocial?: string | null;
  stSolicitante?: boolean | null;
  stSolicitaFora?: boolean | null;
  coMunicipioIbge?: string | null;
  coNaturezaJuridica?: string | null;
  coNaturezaOrganizacao?: string | null;
  address?: string | null;
  nurseName?: string | null;
  nurse?: string | null;
  isActive?: boolean;
  agents: AgentData[];
}

export function formatPhone(raw?: string | null): string {
  if (!raw) return '';
  let digits = raw.replace(/\D/g, '');
  if (digits.length === 8) {
    digits = '839' + digits;
  } else if (digits.length === 9) {
    digits = '83' + digits;
  } else if (digits.length === 10) {
    digits = digits.slice(0, 2) + '9' + digits.slice(2);
  }
  if (digits.length === 11) {
    return `(${digits.slice(0, 2)}) ${digits.slice(2, 7)}-${digits.slice(7)}`;
  }
  return raw;
}

/**
 * Carrega a lista de unidades e agentes comunitários de saúde:
 * 1. Prioriza o arquivo local não comitado 'seed-health-agents.local.json' (dados reais mantidos na máquina local).
 * 2. Em sua ausência (CI/homologação/repositório público), utiliza o arquivo modelo 'seed-health-agents.example.json' (dados anônimos).
 */
export function loadHealthUnitsData(): UnitData[] {
  const localFile = path.join(__dirname, 'seed-health-agents.local.json');
  const exampleFile = path.join(__dirname, 'seed-health-agents.example.json');

  let filePath = exampleFile;
  if (fs.existsSync(localFile)) {
    filePath = localFile;
    console.log(`🔒 [LGPD] Carregando dados de Unidades e Agentes locais de: ${path.basename(localFile)}`);
  } else if (fs.existsSync(exampleFile)) {
    filePath = exampleFile;
    console.log(`ℹ️ [LGPD] Carregando dados modelo anônimos de: ${path.basename(exampleFile)}`);
  } else {
    console.warn('⚠️ Nenhum arquivo de dados de agentes de saúde encontrado (.local.json ou .example.json).');
    return [];
  }

  try {
    const rawContent = fs.readFileSync(filePath, 'utf-8');
    const parsed: UnitData[] = JSON.parse(rawContent);

    return parsed.map((unit) => ({
      ...unit,
      agents: (unit.agents || []).map((ag) => ({
        ...ag,
        phoneFormatted: ag.phoneFormatted ?? (ag.phoneRaw ? formatPhone(ag.phoneRaw) : null),
        isActive: ag.isActive ?? true,
      })),
    }));
  } catch (err: any) {
    console.error(`❌ Erro ao ler arquivo de agentes de saúde (${filePath}):`, err.message);
    return [];
  }
}

export const HEALTH_UNITS_DATA: UnitData[] = loadHealthUnitsData();

/**
 * Exporta a estrutura atual de health_centers e health_agents do banco local
 * para 'seed-health-agents.local.json' (arquivo local gitignored - LGPD).
 */
export async function exportFromDatabase() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL não configurada no arquivo .env.');
  }

  const client = new Client({ connectionString });
  await client.connect();

  try {
    const centersRes = await client.query(`
      SELECT
        id, name, cnes, co_uf, sg_uf, co_cep, nu_cnpj, ds_email, no_bairro,
        tp_gestao, no_fantasia, nu_endereco, nu_telefone, no_municipio,
        no_logradouro, st_cota_tabela, st_executante, no_complemento,
        no_razao_social, st_solicitante, st_solicita_fora, co_municipio_ibge,
        co_natureza_juridica, co_natureza_organizacao, address, nurse_name, is_active
      FROM health_centers
      ORDER BY name ASC
    `);

    const agentsRes = await client.query(`
      SELECT id, name, phone, micro_area, health_center_id, is_active
      FROM health_agents
      ORDER BY micro_area ASC NULLS LAST, name ASC
    `);

    const agentsByCenter = new Map<string, AgentData[]>();
    for (const row of agentsRes.rows) {
      const list = agentsByCenter.get(row.health_center_id) || [];
      list.push({
        name: row.name,
        phoneRaw: row.phone ? String(row.phone).replace(/\D/g, '') : '',
        phoneFormatted: row.phone ?? null,
        microArea: row.micro_area ?? null,
        isActive: row.is_active ?? true,
      });
      agentsByCenter.set(row.health_center_id, list);
    }

    const units: UnitData[] = centersRes.rows.map((hc) => ({
      name: hc.name,
      cnes: hc.cnes,
      coUf: hc.co_uf,
      sgUf: hc.sg_uf,
      coCep: hc.co_cep,
      nuCnpj: hc.nu_cnpj,
      dsEmail: hc.ds_email,
      noBairro: hc.no_bairro,
      tpGestao: hc.tp_gestao,
      noFantasia: hc.no_fantasia,
      nuEndereco: hc.nu_endereco,
      nuTelefone: hc.nu_telefone,
      noMunicipio: hc.no_municipio,
      noLogradouro: hc.no_logradouro,
      stCotaTabela: hc.st_cota_tabela,
      stExecutante: hc.st_executante,
      noComplemento: hc.no_complemento,
      noRazaoSocial: hc.no_razao_social,
      stSolicitante: hc.st_solicitante,
      stSolicitaFora: hc.st_solicita_fora,
      coMunicipioIbge: hc.co_municipio_ibge,
      coNaturezaJuridica: hc.co_natureza_juridica,
      coNaturezaOrganizacao: hc.co_natureza_organizacao,
      address: hc.address,
      nurseName: hc.nurse_name,
      isActive: hc.is_active ?? true,
      agents: agentsByCenter.get(hc.id) || [],
    }));

    const outPath = path.join(__dirname, 'seed-health-agents.local.json');
    fs.writeFileSync(outPath, JSON.stringify(units, null, 2) + '\n', 'utf-8');

    const totalAgents = units.reduce((acc, u) => acc + u.agents.length, 0);
    console.log(`✅ Exportação concluída em ${path.basename(outPath)}: ${units.length} unidades e ${totalAgents} agentes.`);
  } finally {
    await client.end();
  }
}

export async function runSeed() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error('DATABASE_URL não configurada no arquivo .env.');
  }

  const client = new Client({ connectionString });
  await client.connect();

  console.log('🚀 Iniciando Seed das Unidades de Saúde e Agentes (ACS)...');

  try {
    const unitsData = loadHealthUnitsData();
    if (unitsData.length === 0) {
      console.warn('Nenhum dado de unidade ou agente para processar.');
      return;
    }

    const existingCentersRes = await client.query('SELECT id, name, cnes FROM health_centers');
    const existingCenters = existingCentersRes.rows;

    let unitsCreated = 0;
    let unitsUpdated = 0;
    let agentsCreated = 0;
    let agentsUpdated = 0;

    for (const unit of unitsData) {
      const normalizedCnes = unit.cnes ? String(unit.cnes).trim() : null;
      const noBairro = unit.noBairro ?? unit.neighborhood ?? null;
      const address = unit.address ?? noBairro ?? null;
      const nurseName = unit.nurseName ?? unit.nurse ?? null;
      const isActive = unit.isActive ?? true;

      // 1. Localizar unidade existente (prioridade: CNES > nome exato > searchKeywords)
      let matchedCenter = normalizedCnes
        ? existingCenters.find((hc) => hc.cnes && String(hc.cnes).trim() === normalizedCnes)
        : undefined;

      if (!matchedCenter) {
        matchedCenter = existingCenters.find(
          (hc) => hc.name.trim().toUpperCase() === unit.name.trim().toUpperCase()
        );
      }

      if (!matchedCenter && unit.searchKeywords && unit.searchKeywords.length > 0) {
        matchedCenter = existingCenters.find((hc) => {
          const hcUpper = hc.name.toUpperCase();
          return unit.searchKeywords!.every((kw) => hcUpper.includes(kw.toUpperCase()));
        });
      }

      let healthCenterId: string;

      if (matchedCenter) {
        healthCenterId = matchedCenter.id;
        await client.query(
          `UPDATE health_centers SET
            name = $1,
            cnes = COALESCE($2, cnes),
            co_uf = COALESCE($3, co_uf),
            sg_uf = COALESCE($4, sg_uf),
            co_cep = COALESCE($5, co_cep),
            nu_cnpj = COALESCE($6, nu_cnpj),
            ds_email = COALESCE($7, ds_email),
            no_bairro = COALESCE($8, no_bairro),
            tp_gestao = COALESCE($9, tp_gestao),
            no_fantasia = COALESCE($10, no_fantasia),
            nu_endereco = COALESCE($11, nu_endereco),
            nu_telefone = COALESCE($12, nu_telefone),
            no_municipio = COALESCE($13, no_municipio),
            no_logradouro = COALESCE($14, no_logradouro),
            st_cota_tabela = COALESCE($15, st_cota_tabela),
            st_executante = COALESCE($16, st_executante),
            no_complemento = COALESCE($17, no_complemento),
            no_razao_social = COALESCE($18, no_razao_social),
            st_solicitante = COALESCE($19, st_solicitante),
            st_solicita_fora = COALESCE($20, st_solicita_fora),
            co_municipio_ibge = COALESCE($21, co_municipio_ibge),
            co_natureza_juridica = COALESCE($22, co_natureza_juridica),
            co_natureza_organizacao = COALESCE($23, co_natureza_organizacao),
            address = COALESCE($24, address),
            nurse_name = COALESCE($25, nurse_name),
            is_active = $26,
            updated_at = CURRENT_TIMESTAMP
          WHERE id = $27`,
          [
            unit.name,
            normalizedCnes,
            unit.coUf ?? null,
            unit.sgUf ?? null,
            unit.coCep ?? null,
            unit.nuCnpj ?? null,
            unit.dsEmail ?? null,
            noBairro,
            unit.tpGestao ?? null,
            unit.noFantasia ?? null,
            unit.nuEndereco ?? null,
            unit.nuTelefone ?? null,
            unit.noMunicipio ?? null,
            unit.noLogradouro ?? null,
            unit.stCotaTabela ?? null,
            unit.stExecutante ?? null,
            unit.noComplemento ?? null,
            unit.noRazaoSocial ?? null,
            unit.stSolicitante ?? null,
            unit.stSolicitaFora ?? null,
            unit.coMunicipioIbge ?? null,
            unit.coNaturezaJuridica ?? null,
            unit.coNaturezaOrganizacao ?? null,
            address,
            nurseName,
            isActive,
            healthCenterId,
          ]
        );
        unitsUpdated++;
      } else {
        healthCenterId = randomUUID();
        const cnesToInsert = normalizedCnes || `99${Math.floor(10000 + Math.random() * 90000)}`;
        await client.query(
          `INSERT INTO health_centers (
            id, name, cnes, co_uf, sg_uf, co_cep, nu_cnpj, ds_email, no_bairro,
            tp_gestao, no_fantasia, nu_endereco, nu_telefone, no_municipio,
            no_logradouro, st_cota_tabela, st_executante, no_complemento,
            no_razao_social, st_solicitante, st_solicita_fora, co_municipio_ibge,
            co_natureza_juridica, co_natureza_organizacao, address, nurse_name,
            is_active, created_at, updated_at
          ) VALUES (
            $1, $2, $3, $4, $5, $6, $7, $8, $9,
            $10, $11, $12, $13, $14,
            $15, $16, $17, $18,
            $19, $20, $21, $22,
            $23, $24, $25, $26,
            $27, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
          )`,
          [
            healthCenterId,
            unit.name,
            cnesToInsert,
            unit.coUf ?? null,
            unit.sgUf ?? null,
            unit.coCep ?? null,
            unit.nuCnpj ?? null,
            unit.dsEmail ?? null,
            noBairro,
            unit.tpGestao ?? null,
            unit.noFantasia ?? null,
            unit.nuEndereco ?? null,
            unit.nuTelefone ?? null,
            unit.noMunicipio ?? null,
            unit.noLogradouro ?? null,
            unit.stCotaTabela ?? null,
            unit.stExecutante ?? false,
            unit.noComplemento ?? null,
            unit.noRazaoSocial ?? null,
            unit.stSolicitante ?? true,
            unit.stSolicitaFora ?? null,
            unit.coMunicipioIbge ?? null,
            unit.coNaturezaJuridica ?? null,
            unit.coNaturezaOrganizacao ?? null,
            address,
            nurseName,
            isActive,
          ]
        );
        existingCenters.push({ id: healthCenterId, name: unit.name, cnes: cnesToInsert });
        unitsCreated++;
      }

      // 2. Inserir ou atualizar os Agentes de Saúde da unidade
      for (const agent of unit.agents || []) {
        const existingAgentRes = await client.query(
          `SELECT id FROM health_agents
           WHERE UPPER(TRIM(name)) = UPPER(TRIM($1)) AND health_center_id = $2`,
          [agent.name, healthCenterId]
        );

        const phoneFormatted = agent.phoneFormatted ?? (agent.phoneRaw ? formatPhone(agent.phoneRaw) : null);
        const agentActive = agent.isActive ?? true;

        if (existingAgentRes.rows.length > 0) {
          await client.query(
            `UPDATE health_agents
             SET phone = $1, micro_area = $2, is_active = $3, updated_at = CURRENT_TIMESTAMP
             WHERE id = $4`,
            [phoneFormatted, agent.microArea ?? null, agentActive, existingAgentRes.rows[0].id]
          );
          agentsUpdated++;
        } else {
          await client.query(
            `INSERT INTO health_agents (
              id, name, phone, micro_area, health_center_id, is_active, created_at, updated_at
            ) VALUES ($1, $2, $3, $4, $5, $6, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP)`,
            [randomUUID(), agent.name, phoneFormatted, agent.microArea ?? null, healthCenterId, agentActive]
          );
          agentsCreated++;
        }
      }
    }

    console.log('\n=========================================');
    console.log('🎉 Seed de Unidades e Agentes finalizado com sucesso!');
    console.log(`🏥 Unidades criadas: ${unitsCreated} | Unidades atualizadas: ${unitsUpdated}`);
    console.log(`👥 Agentes inseridos: ${agentsCreated} | Agentes atualizados: ${agentsUpdated}`);
    console.log('=========================================\n');
  } catch (error) {
    console.error('❌ Erro durante a execução do seed:', error);
    throw error;
  } finally {
    await client.end();
  }
}

if (require.main === module) {
  const isExport = process.argv.includes('--export');
  const action = isExport ? exportFromDatabase : runSeed;
  action().catch((err) => {
    console.error(err);
    process.exit(1);
  });
}
