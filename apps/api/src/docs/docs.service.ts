import { ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import * as fs from 'fs';
import * as path from 'path';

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
  ];

  private canAccessFlowDoc(user: any, allowedProfileKeywords: string[]): boolean {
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

  listFlowDocs(user: any): FlowDocSummary[] {
    return this.flowDocsCatalog
      .filter((doc) => this.canAccessFlowDoc(user, doc.allowedProfileKeywords))
      .map(({ filename: _f, allowedProfileKeywords: _p, ...publicDoc }) => publicDoc);
  }

  getFlowDocHtml(user: any, slug: string): string {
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
