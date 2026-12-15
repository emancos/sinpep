import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';
import { AuthenticatedUser } from '../auth/interfaces/authenticated-user.interface';

export interface FlowDocDefinition {
  slug: string;
  title: string;
  category: string;
  summary: string;
  slideCount: number;
  filename: string;
  allowedProfileKeywords: string[];
}

export type FlowDocSummary = Omit<FlowDocDefinition, 'filename' | 'allowedProfileKeywords'>;

@Injectable()
export class DocsService {
  private readonly flowDocsCatalog: FlowDocDefinition[] = [
    {
      slug: 'fluxo-oci',
      title: 'Gestão de Ofertas de Cuidados Integrados (OCIs)',
      category: 'PMAE / Regulação',
      summary:
        'Fluxo operacional completo das OCIs (execução municipal e referência regional), papéis envolvidos, documentos em A4 e indicadores oficiais da SES/PB.',
      slideCount: 14,
      filename: 'apresentacao-oci-sinpep.html',
      allowedProfileKeywords: [
        'administrador',
        'solicitante',
        'regulador',
        'coordenador',
        'medico',
        'recepcionista',
      ],
    },
    {
      slug: 'fluxo-solicitante',
      title: 'Fluxo de Solicitação — Perfil Solicitante (UBS)',
      category: 'Atenção Primária / Regulação',
      summary:
        'Guia operacional para as equipes das UBS sobre cadastro territorial de pacientes, abertura de solicitações em 4 etapas, tratamento de devoluções e acompanhamento de protocolos.',
      slideCount: 10,
      filename: 'apresentacao-solicitante-sinpep.html',
      allowedProfileKeywords: [
        'administrador',
        'solicitante',
        'regulador',
        'coordenador',
        'medico',
        'recepcionista',
      ],
    },
    {
      slug: 'fluxo-regulador',
      title: 'Central de Regulação — Triagem e Avaliação',
      category: 'Regulação Municipal',
      summary:
        'Diretrizes operacionais para triagem técnica de solicitações das UBS, decisão regulatória (autorizar, devolver ou indeferir), fila de espera ponderada e regras de agendamento automático.',
      slideCount: 10,
      filename: 'apresentacao-regulador-sinpep.html',
      allowedProfileKeywords: ['administrador', 'regulador', 'coordenador'],
    },
    {
      slug: 'fluxo-prontuario-medico',
      title: 'Atendimento Médico e Prontuário Eletrônico',
      category: 'Atenção Especializada / Consultório',
      summary:
        'Orientações ao corpo clínico sobre histórico unificado do paciente, atendimento em 3 etapas, prescrição pela base CMED, solicitação de exames, retorno programado e integração com OCIs.',
      slideCount: 10,
      filename: 'apresentacao-prontuario-medico-sinpep.html',
      allowedProfileKeywords: ['administrador', 'medico'],
    },
    {
      slug: 'fluxo-recepcao-tv',
      title: 'Agenda, Recepção e Painel de Chamada (TV)',
      category: 'Unidades Executantes / Recepção',
      summary:
        'Manual operacional para a recepção sobre agenda diária unificada, vinculação de ambulatórios/salas, check-in e validação de chave, gestão da fila presencial e operação do Painel TV.',
      slideCount: 9,
      filename: 'apresentacao-recepcao-tv-sinpep.html',
      allowedProfileKeywords: ['administrador', 'recepcionista', 'coordenador'],
    },
    {
      slug: 'guia-primeiros-passos',
      title: 'Primeiros Passos no SINPEP',
      category: 'Ambientação / Guia Geral',
      summary:
        'Guia introdutório para todos os perfis sobre acesso institucional, navegação, alternância de perfis e unidades, busca global (Ctrl+K), acessibilidade e acesso à documentação.',
      slideCount: 8,
      filename: 'apresentacao-primeiros-passos-sinpep.html',
      allowedProfileKeywords: [
        'administrador',
        'solicitante',
        'regulador',
        'coordenador',
        'medico',
        'recepcionista',
      ],
    },
  ];

  private canAccessFlowDoc(user: AuthenticatedUser, allowedProfileKeywords: string[]): boolean {
    const rawProfile = String(user?.activeProfileName || user?.profileName || '')
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase();
    const permissions: string[] = Array.isArray(user?.permissions) ? user.permissions : [];
    return (
      permissions.includes('admin:access') ||
      allowedProfileKeywords.some((kw) => rawProfile.includes(kw))
    );
  }

  listFlowDocs(user: AuthenticatedUser): FlowDocSummary[] {
    return this.flowDocsCatalog
      .filter((doc) => this.canAccessFlowDoc(user, doc.allowedProfileKeywords))
      .map(({ filename: _f, allowedProfileKeywords: _p, ...publicDoc }) => publicDoc);
  }

  getFlowDocHtml(user: AuthenticatedUser, slug: string): string {
    const doc = this.flowDocsCatalog.find((d) => d.slug === slug);
    if (!doc) {
      throw new NotFoundException('Apresentação de fluxo não encontrada.');
    }

    if (!this.canAccessFlowDoc(user, doc.allowedProfileKeywords)) {
      throw new ForbiddenException(
        'Seu perfil não possui permissão para acessar esta documentação.',
      );
    }

    const candidates = [
      path.resolve(process.cwd(), 'docs', doc.filename),
      path.resolve(process.cwd(), 'apps/api/docs', doc.filename),
      path.resolve(__dirname, '../../docs', doc.filename),
      path.resolve(__dirname, '../../../docs', doc.filename),
    ];

    const filePath = candidates.find((candidate) => fs.existsSync(candidate));
    if (!filePath) {
      throw new NotFoundException('Arquivo da apresentação não encontrado.');
    }

    return fs.readFileSync(filePath, 'utf-8');
  }
}
